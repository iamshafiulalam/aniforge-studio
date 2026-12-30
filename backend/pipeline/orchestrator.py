"""AniForge End-to-End 16-Stage Automatic Animation Production Orchestrator.

Runs asynchronously in background worker threads, updates real SQLite progress,
stores job logs, performs QC & repair, invokes the 2D Headless Chrome CDP + FFmpeg
renderer, and verifies the final MP4 with ffprobe.
"""
import json
import re
import subprocess
import time
from pathlib import Path
from typing import Any
from .. import config, db
from . import audio_engine, character_engine, llm_planner, quality_control, scene_planner, sfx_mixer, story_analyzer, video_verifier


def _update_job(job_id: str, stage: str, progress: int, message: str, status: str = "RUNNING") -> None:
    db.execute(
        "UPDATE jobs SET status = ?, stage = ?, progress = ?, message = ?, updated_at = ? WHERE id = ?",
        (status, stage, max(0, min(100, progress)), message, time.time(), job_id),
    )
    db.log_job(job_id, stage, message)


def run_production_pipeline(job_id: str) -> dict[str, Any]:
    """Execute the full story -> MP4 pipeline synchronously (invoked inside a worker thread)."""
    job = db.query_one("SELECT * FROM jobs WHERE id = ?", (job_id,))
    if not job:
        raise RuntimeError(f"Job {job_id} not found")
    project = db.query_one("SELECT * FROM projects WHERE id = ?", (job["project_id"],))
    if not project:
        raise RuntimeError(f"Project {job['project_id']} not found")

    job_dir = config.JOBS_DIR / job_id
    job_dir.mkdir(parents=True, exist_ok=True)
    out_dir = config.RENDERS_DIR / f"user_{project['user_id']}"
    out_dir.mkdir(parents=True, exist_ok=True)
    out_mp4 = out_dir / f"aniforge_p{project['id']}_{job_id}.mp4"
    out_board = out_dir / f"aniforge_p{project['id']}_{job_id}_board.jpg"

    try:
        script_text = (project.get("script_text") or "").strip()
        if not script_text:
            raise RuntimeError("Story script is empty. Please enter a story before generating animation.")

        # 1. Story Understanding (optional LLM director when ANIFORGE_LLM_API_KEY is configured, else local engine)
        _update_job(job_id, "Story Understanding", 6, "Reading complete story and extracting cast, locations, props & actions...")
        llm_plan = llm_planner.plan_story_with_llm(script_text, language=project.get("language") or "auto", style=project.get("style") or "CARTOON_2D")
        if llm_plan and llm_plan.get("rawCast") and llm_plan.get("segments"):
            analysis = story_analyzer.analyze_story(script_text, language_hint=project.get("language") or "auto", style=llm_plan.get("inferredStyle") or project.get("style") or "CARTOON_2D")
            analysis["storyTitle"] = llm_plan.get("storyTitle") or analysis.get("storyTitle")
            analysis["inferredStyle"] = llm_plan.get("inferredStyle") or analysis["inferredStyle"]
            analysis["rawCast"] = llm_plan["rawCast"]
            # Apply LLM-directed per-scene locations, world themes, actions & cast presence
            merged_segs = []
            for idx, lseg in enumerate(llm_plan["segments"]):
                wt = lseg.get("worldTheme")
                loc = "procedural" if (wt and wt != "none") else (lseg.get("location") or analysis["primaryLocation"])
                merged_segs.append({
                    "index": idx,
                    "text": lseg.get("text") or "",
                    "location": loc,
                    "worldSpec": {"theme": wt, "signText": ""} if (wt and wt != "none") else None,
                    "timeOfDay": lseg.get("timeOfDay") or analysis["primaryTime"],
                    "weather": "fog" if analysis["inferredStyle"] == "DARK_HORROR" else "clear",
                    "props": [],
                    "action": lseg.get("action") or "idle",
                    "emotion": lseg.get("emotion") or "neutral",
                    "presentNames": lseg.get("presentNames") or [c["name"] for c in llm_plan["rawCast"][:2]],
                    "lightsOut": bool(lseg.get("lightsOut")),
                    "holdingPhoto": bool(lseg.get("holdingPhoto")),
                    "readingLetter": bool(lseg.get("readingLetter")),
                    "phoneRinging": bool(lseg.get("phoneRinging")),
                    "unconscious": lseg.get("action") == "unconscious",
                    "busMoving": loc == "bus_interior",
                })
            if merged_segs:
                analysis["segments"] = merged_segs
            db.log_job(job_id, "Story Understanding", "Enhanced scene plan generated via configured external AI LLM.")
        else:
            analysis = story_analyzer.analyze_story(
                script_text,
                language_hint=project.get("language") or "auto",
                style=project.get("style") or "CARTOON_2D",
            )
        (job_dir / "story_analysis.json").write_text(json.dumps(analysis, ensure_ascii=False, indent=2), encoding="utf-8")

        # 2. Multi-Character Creation
        _update_job(job_id, "Character Creation", 14, f"Creating {len(analysis['rawCast'])} distinct consistent character rigs...")
        characters = character_engine.build_character_bible(analysis["rawCast"], style=analysis["inferredStyle"])
        (job_dir / "character_bible.json").write_text(json.dumps(characters, ensure_ascii=False, indent=2), encoding="utf-8")

        # Save reusable character identities in SQLite
        db.execute("DELETE FROM characters WHERE project_id = ?", (project["id"],))
        now = time.time()
        for c in characters:
            db.execute(
                "INSERT INTO characters (project_id, user_id, char_key, name, role, identity_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (project["id"], project["user_id"], c["id"], c["name"], c["role"], json.dumps(c, ensure_ascii=False), now),
            )

        # 3. Voice Analysis & Alignment
        _update_job(job_id, "Voice Analysis", 22, "Analyzing voice recording & extracting lip-sync timing...")
        decoded_wav = job_dir / "voice_16k.wav"
        voice_path = project.get("voice_path")
        has_real_voice = bool(voice_path and Path(voice_path).exists())
        if has_real_voice:
            audio_engine.decode_audio_to_wav(voice_path, decoded_wav, sr=16000)
        else:
            # Honest fallback only when user didn't upload a recording (estimate reading duration ~2.4 words/sec)
            words = max(8, len(script_text.split()))
            est_dur = max(6.0, words / 2.3)
            audio_engine.synthesize_silent_wav(decoded_wav, est_dur, sr=16000)
            db.log_job(job_id, "Voice Analysis", f"No voice uploaded — using silent {est_dur:.1f}s preview track.", level="WARN")

        fps = int(project.get("fps") or 24)
        audio_info = audio_engine.analyze_audio_wav(decoded_wav, fps=fps)

        srt_cues = None
        if project.get("srt_path") and Path(project["srt_path"]).exists():
            srt_cues = audio_engine.parse_srt_file(project["srt_path"])
            db.log_job(job_id, "Voice Alignment", f"Loaded {len(srt_cues)} exact subtitle cues from uploaded SRT.")

        aligned = audio_engine.align_segments_to_audio(analysis["segments"], audio_info, srt_cues=srt_cues)

        # 4. Scene Planning & Camera Direction
        _update_job(job_id, "Scene Planning", 32, f"Planning chronological scenes, backgrounds, props & camera direction ({len(aligned)} beats)...")
        scene_pkg = scene_planner.build_scene_package(
            title=project["title"],
            story_analysis=analysis,
            characters=characters,
            aligned_segments=aligned,
            audio_info=audio_info,
            aspect_ratio=project.get("aspect_ratio") or "16:9",
            quality=project.get("quality") or "720p",
            fps=fps,
            style=analysis["inferredStyle"],
            show_subtitles=bool(project.get("show_subtitles", 1)),
        )

        # 5. Quality Control & Repair
        _update_job(job_id, "Quality Control", 40, "Validating characters, scenes, continuity, props & audio sync...")
        qc = quality_control.validate_and_repair(scene_pkg)
        if not qc["passed"]:
            raise RuntimeError(f"Scene validation failed: {qc['issues']}")

        scene_json_path = job_dir / "scene_package.json"
        scene_json_path.write_text(json.dumps(scene_pkg, ensure_ascii=False), encoding="utf-8")
        (job_dir / "scene_data.js").write_text(f"window.SCENE_PACKAGE = {json.dumps(scene_pkg, ensure_ascii=False)};\n", encoding="utf-8")

        # 6. Original Voice + Story SFX Mixing (decode real audio at 44.1kHz 16-bit PCM for full fidelity)
        _update_job(job_id, "Audio Mixing", 46, "Mixing subtle original ambient SFX underneath preserved voice...")
        mix_wav = job_dir / "mix_final.wav"
        voice_for_mix = decoded_wav
        if has_real_voice:
            hq_wav = job_dir / "voice_hq.wav"
            audio_engine.decode_audio_to_wav(voice_path, hq_wav, sr=44100)
            voice_for_mix = hq_wav
        mix_info = sfx_mixer.mix_audio_track(
            voice_for_mix,
            scene_pkg,
            mix_wav,
            enable_sfx=bool(project.get("enable_sfx", 1)),
        )
        db.log_job(job_id, "Audio Mixing", f"Audio ready ({mix_info['duration']}s, SFX={mix_info['sfxUsed']}).")

        # 7. Headless Chrome CDP 2D Animation Rendering + FFmpeg H.264/AAC Export
        _update_job(job_id, "Scene Rendering", 50, f"Rendering {scene_pkg['width']}x{scene_pkg['height']} @{fps}fps 2D animation...")
        if not (config.NODE_BIN and config.CHROME_BIN and config.FFMPEG_BIN):
            raise RuntimeError("Renderer tools missing (node/chrome/ffmpeg). Check runtime status.")

        render_script = config.ENGINE_DIR / "render_cdp.mjs"
        cmd = [
            config.NODE_BIN,
            str(render_script),
            "--job", str(job_dir),
            "--out", str(out_mp4),
            "--audio", str(mix_wav),
            "--board", str(out_board),
            "--chrome", config.CHROME_BIN,
            "--ffmpeg", config.FFMPEG_BIN,
            "--chunkSec", "25",
        ]
        proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding="utf-8", errors="replace")
        assert proc.stdout is not None
        for line in proc.stdout:
            ln = line.strip()
            m = re.match(r"PROGRESS:(\d+):(.+)", ln)
            if m:
                rpct = int(m.group(1))
                overall = 50 + int(rpct * 0.44)
                _update_job(job_id, "Scene Rendering", overall, m.group(2))
        stderr_tail = proc.stderr.read()[-800:] if proc.stderr else ""
        rc = proc.wait()
        if rc != 0:
            raise RuntimeError(f"2D Renderer exited with code {rc}: {stderr_tail}")

        # 8. Final MP4 Verification with ffprobe
        _update_job(job_id, "MP4 Verification", 96, "Verifying MP4 container, H.264/AAC streams, dimensions & A/V sync...")
        ver = video_verifier.verify_mp4(out_mp4, scene_pkg["width"], scene_pkg["height"], scene_pkg["duration"])
        if not ver.get("valid"):
            raise RuntimeError(f"MP4 verification failed: {ver}")

        now = time.time()
        db.execute(
            """
            UPDATE jobs SET status='COMPLETED', stage='Completed', progress=100,
              message='MP4 rendered and verified successfully.', output_mp4_path=?, output_board_path=?,
              qc_report_json=?, verification_json=?, updated_at=?, completed_at=?
            WHERE id=?
            """,
            (str(out_mp4), str(out_board), json.dumps(qc), json.dumps(ver), now, now, job_id),
        )
        db.execute(
            """
            UPDATE projects SET status='EXPORTED', character_count=?, scene_count=?, voice_duration=?,
              output_mp4_path=?, output_board_path=?, scene_package_path=?, validation_json=?, updated_at=?
            WHERE id=?
            """,
            (len(characters), len(scene_pkg["scenes"]), audio_info["duration"], str(out_mp4), str(out_board), str(scene_json_path), json.dumps(qc), now, project["id"]),
        )
        db.log_job(job_id, "Completed", f"Verified MP4 ready: {out_mp4.name} ({ver['fileSizeBytes']} bytes, {ver['duration']}s)")
        return {"ok": True, "jobId": job_id, "mp4": str(out_mp4), "board": str(out_board), "qc": qc, "verification": ver}

    except Exception as exc:
        err = str(exc)
        db.execute(
            "UPDATE jobs SET status='FAILED', stage='Failed', error_text=?, message=?, updated_at=? WHERE id=?",
            (err, f"Failed: {err[:180]}", time.time(), job_id),
        )
        db.log_job(job_id, "Failed", err, level="ERROR")
        db.execute("UPDATE projects SET status='FAILED', updated_at=? WHERE id=?", (time.time(), project["id"]))
        raise
