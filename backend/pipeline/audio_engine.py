"""Real Voice Analysis, SRT Parser, DP Script Alignment & Viseme Lip-Sync Generator.

Preserves the user's ORIGINAL voice recording completely untouched.
Supports WAV, MP3, M4A, OGG, AAC via FFmpeg decode -> mono 16kHz PCM.
"""
import re
import subprocess
import wave
from pathlib import Path
from typing import Any
import numpy as np
from .. import config


def parse_srt_timestamp(ts: str) -> float:
    ts = ts.strip().replace(",", ".")
    parts = ts.split(":")
    if len(parts) == 3:
        return float(parts[0]) * 3600 + float(parts[1]) * 60 + float(parts[2])
    if len(parts) == 2:
        return float(parts[0]) * 60 + float(parts[1])
    return 0.0


def parse_srt_file(srt_path: str | Path) -> list[dict[str, Any]]:
    """Parse SRT/VTT subtitle cues into exact timed entries."""
    p = Path(srt_path)
    if not p.exists():
        return []
    raw = p.read_text(encoding="utf-8-sig", errors="replace").replace("\r\n", "\n")
    blocks = re.split(r"\n{2,}", raw.strip())
    cues: list[dict[str, Any]] = []
    for blk in blocks:
        lines = [ln.strip() for ln in blk.split("\n") if ln.strip()]
        if not lines:
            continue
        ts_idx = next((i for i, ln in enumerate(lines) if "-->" in ln), -1)
        if ts_idx < 0:
            continue
        left, right = lines[ts_idx].split("-->", 1)
        st = parse_srt_timestamp(left)
        et = parse_srt_timestamp(right.split()[0])
        txt = " ".join(lines[ts_idx + 1 :]).strip()
        txt = re.sub(r"<[^>]+>", "", txt)
        if txt and et > st:
            cues.append({"start": round(st, 3), "end": round(et, 3), "text": txt})
    return cues


def decode_audio_to_wav(input_path: str | Path, out_wav: str | Path, sr: int = 16000) -> float:
    """Convert any supported recording (WAV/MP3/M4A/OGG/AAC) to clean mono PCM WAV."""
    if not config.FFMPEG_BIN:
        raise RuntimeError("FFmpeg binary not found on server; cannot decode audio.")
    cmd = [
        config.FFMPEG_BIN, "-y",
        "-i", str(input_path),
        "-vn",
        "-ac", "1",
        "-ar", str(sr),
        "-sample_fmt", "s16",
        str(out_wav),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"Audio decode failed: {res.stderr[-400:]}")
    with wave.open(str(out_wav), "rb") as w:
        return w.getnframes() / float(w.getframerate())


def synthesize_silent_wav(out_wav: str | Path, duration_sec: float, sr: int = 44100) -> float:
    """Fallback ONLY when no voice file was uploaded (e.g., preview draft / silent test)."""
    n_samples = int(max(1.0, duration_sec) * sr)
    pcm = np.zeros(n_samples, dtype=np.int16)
    with wave.open(str(out_wav), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm.tobytes())
    return duration_sec


def analyze_audio_wav(wav_path: str | Path, fps: int = 30) -> dict[str, Any]:
    """Perform RMS energy speech/silence detection + 30fps viseme lip-flap envelope."""
    with wave.open(str(wav_path), "rb") as w:
        sr = w.getframerate()
        n = w.getnframes()
        ch = w.getnchannels()
        raw = w.readframes(n)
    samples = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    if ch > 1:
        samples = samples.reshape(-1, ch).mean(axis=1)
    dur = len(samples) / float(sr) if sr else 1.0

    # 20ms analysis window for speech/silence segmentation
    hop = max(1, int(sr * 0.02))
    n_frames = max(1, len(samples) // hop)
    frames = samples[: n_frames * hop].reshape(n_frames, hop)
    rms = np.sqrt(np.mean(frames * frames, axis=1) + 1e-12)
    db = 20.0 * np.log10(rms + 1e-12)

    noise_floor = float(np.percentile(db, 10))
    speech_level = float(np.percentile(db, 85))
    thresh = max(min(noise_floor + 12.0, speech_level - 20.0), -46.0)
    is_silent_recording = (speech_level < -50.0)
    is_speech = np.zeros(n_frames, dtype=bool) if is_silent_recording else (db > thresh)

    # Extract silences >= 0.22s
    silences: list[dict[str, float]] = []
    i = 0
    while i < n_frames:
        if not is_speech[i]:
            j = i
            while j < n_frames and not is_speech[j]:
                j += 1
            s_t = i * 0.02
            e_t = j * 0.02
            if e_t - s_t >= 0.22:
                silences.append({"s": round(s_t, 3), "e": round(e_t, 3), "d": round(e_t - s_t, 3)})
            i = j
        else:
            i += 1

    # Extract speech chunks
    chunks: list[dict[str, float]] = []
    active_idx = np.where(is_speech)[0]
    if len(active_idx) > 0:
        t_start = float(active_idx[0] * 0.02)
        t_end = float((active_idx[-1] + 1) * 0.02)
        cur_s = t_start
        for sil in silences:
            if sil["s"] > cur_s + 0.08:
                chunks.append({"s": round(cur_s, 3), "e": round(sil["s"], 3), "d": round(sil["s"] - cur_s, 3), "gap_after": sil["d"]})
            cur_s = max(cur_s, sil["e"])
        if t_end > cur_s + 0.08:
            chunks.append({"s": round(cur_s, 3), "e": round(t_end, 3), "d": round(t_end - cur_s, 3), "gap_after": 0.0})

    # Generate FPS-aligned lip-flap & heuristic spectral viseme frames
    vid_hop = max(1, int(sr / fps))
    n_vid = max(1, int(np.ceil(dur * fps)))
    lip_frames: list[dict[str, Any]] = []
    peak_rms = max(float(np.percentile(rms, 95)), 1e-4)

    for fi in range(n_vid):
        s_idx = min(len(samples) - 1, fi * vid_hop)
        e_idx = min(len(samples), s_idx + vid_hop)
        seg = samples[s_idx:e_idx]
        if len(seg) < 16 or is_silent_recording:
            lip_frames.append({"e": 0.0, "v": "rest", "s": False})
            continue
        r = float(np.sqrt(np.mean(seg * seg) + 1e-12))
        norm_e = float(np.clip((r - peak_rms * 0.08) / (peak_rms * 0.82), 0.0, 1.0))
        speaking = norm_e > 0.14
        if not speaking:
            viseme = "rest"
        else:
            # Zero-crossing rate heuristic distinguishes open vowels vs sibilants/wide sounds
            zcr = float(np.mean(np.abs(np.diff(np.signbit(seg)))))
            if norm_e > 0.72:
                viseme = "open_lg"
            elif zcr > 0.18:
                viseme = "wide"
            elif zcr < 0.06 and norm_e > 0.35:
                viseme = "round"
            elif norm_e > 0.38:
                viseme = "open_md"
            else:
                viseme = "open_sm"
        lip_frames.append({"e": round(norm_e, 3), "v": viseme, "s": speaking})

    return {
        "duration": round(dur, 3),
        "sampleRate": sr,
        "noiseFloorDb": round(noise_floor, 1),
        "speechLevelDb": round(speech_level, 1),
        "thresholdDb": round(thresh, 1),
        "isSilent": is_silent_recording,
        "silences": silences,
        "chunks": chunks,
        "lipSync": {"fps": fps, "frames": lip_frames},
    }


def align_segments_to_audio(
    segments: list[dict[str, Any]],
    audio_info: dict[str, Any],
    srt_cues: list[dict[str, Any]] | None = None,
) -> list[dict[str, Any]]:
    """Align story segments to exact voice timing (SRT first, DP pause alignment fallback)."""
    dur = float(audio_info.get("duration", 6.0))
    m = len(segments)
    if m == 0:
        return []

    # 1. Preferred: Exact SRT subtitle timing when supplied!
    if srt_cues:
        aligned = []
        for idx, cue in enumerate(srt_cues):
            seg_ref = segments[min(idx, m - 1)]
            aligned.append({
                "index": idx,
                "startTime": cue["start"],
                "endTime": cue["end"],
                "text": cue["text"],
                "timingSource": "srt",
                "segmentRef": seg_ref,
            })
        # Guarantee full coverage up to audio duration
        if aligned and aligned[0]["startTime"] > 0.05:
            aligned[0]["startTime"] = 0.0
        if aligned and aligned[-1]["endTime"] < dur:
            aligned[-1]["endTime"] = round(dur, 3)
        return aligned

    # 2. DP alignment against detected speech chunks (same proven method from project scripts)
    chunks = audio_info.get("chunks") or []
    n = len(chunks)
    char_lens = [max(1, len(re.sub(r"[\s.,!?।…\"'“”]", "", s["text"]))) for s in segments]
    total_chars = sum(char_lens)

    if n >= m and n <= 400 and m <= 200:
        c_dur = np.array([c["d"] for c in chunks], dtype=np.float64)
        c_gap = np.array([c["gap_after"] for c in chunks], dtype=np.float64)
        pref = np.zeros(n + 1)
        pref[1:] = np.cumsum(c_dur)
        avg_cps = total_chars / max(pref[n], 0.5)

        INF = 1e18
        dp = np.full((m + 1, n + 1), INF)
        prev = np.full((m + 1, n + 1), -1, dtype=int)
        dp[0, 0] = 0.0

        for i in range(1, m + 1):
            exp_d = char_lens[i - 1] / avg_cps
            max_j = n - (m - i)
            for j in range(i, max_j + 1):
                k_min = max(i - 1, j - 8)
                gap = c_gap[j - 1] if i < m else 0.0
                gap_cost = (-0.5 * min(gap, 0.9)) if i < m else 0.0
                for k in range(k_min, j):
                    if dp[i - 1, k] >= INF:
                        continue
                    act_d = pref[j] - pref[k]
                    err_rel = (act_d - exp_d) / max(exp_d, 0.4)
                    cost = dp[i - 1, k] + err_rel * err_rel * 6.0 + (act_d - exp_d) ** 2 * 1.2 + gap_cost
                    if cost < dp[i, j]:
                        dp[i, j] = cost
                        prev[i, j] = k

        if dp[m, n] < INF:
            bounds = []
            j = n
            for i in range(m, 0, -1):
                k = int(prev[i, j])
                bounds.append((k, j))
                j = k
            bounds.reverse()
            aligned = []
            for idx, (s, (k, j)) in enumerate(zip(segments, bounds)):
                st = 0.0 if idx == 0 else round((chunks[k - 1]["e"] + chunks[k]["s"]) / 2.0, 3)
                et = round(dur, 3) if idx == m - 1 else round((chunks[j - 1]["e"] + chunks[j]["s"]) / 2.0, 3)
                aligned.append({
                    "index": idx,
                    "startTime": st,
                    "endTime": max(st + 0.5, et),
                    "text": s["text"],
                    "timingSource": "speech_dp",
                    "segmentRef": s,
                })
            return aligned

    # 3. Voice-activity envelope proportional fallback across active speech span
    # (ensures scenes shift inside real speech bounds even when continuous narration has few pauses!)
    v_start = chunks[0]["s"] if chunks else 0.0
    v_end = chunks[-1]["e"] if chunks else dur
    active_span = max(0.5, v_end - v_start)
    cursor = 0.0
    aligned = []
    for idx, (s, cl) in enumerate(zip(segments, char_lens)):
        seg_d = active_span * (cl / total_chars)
        st_t = 0.0 if idx == 0 else (v_start + cursor)
        end_t = dur if idx == m - 1 else (v_start + cursor + seg_d)
        aligned.append({
            "index": idx,
            "startTime": round(st_t, 3),
            "endTime": round(max(st_t + 0.4, end_t), 3),
            "text": s["text"],
            "timingSource": "voice_proportional",
            "segmentRef": s,
        })
        cursor += seg_d
    return aligned
