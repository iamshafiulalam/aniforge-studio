"""AniForge Public Web + Android Backend REST API Server.

Zero external runtime dependencies beyond Python stdlib + numpy (already installed).
Provides:
- PBKDF2-SHA256 Authentication & server-side Owner RBAC (role == 'owner')
- Per-user isolated projects, characters, voice/SRT uploads, jobs & downloads
- Real background worker pool executing the 16-stage 2D animation pipeline
- HTTP Range MP4 streaming for smooth playback in web browsers & Android clients
- Responsive static hosting for the AniForge Web Studio
"""
import json
import mimetypes
import os
import queue
import re
import secrets
import shutil
import sys
import threading
import time
from email.parser import BytesParser
from email.policy import default as email_default_policy
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse

# Ensure package imports work when executed directly (`python backend/server.py`)
ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend import auth, config, db
from backend.pipeline import audio_engine, character_engine, orchestrator, quality_control, scene_planner, story_analyzer

# Background job queue
_JOB_QUEUE: queue.Queue[str] = queue.Queue()
_WORKERS_STARTED = False


def _worker_loop() -> None:
    while True:
        job_id = _JOB_QUEUE.get()
        try:
            orchestrator.run_production_pipeline(job_id)
        except Exception:
            pass
        finally:
            _JOB_QUEUE.task_done()


def start_workers(n: int = 2) -> None:
    global _WORKERS_STARTED
    if _WORKERS_STARTED:
        return
    _WORKERS_STARTED = True
    for i in range(n):
        t = threading.Thread(target=_worker_loop, name=f"aniforge-worker-{i+1}", daemon=True)
        t.start()


def _recover_interrupted_jobs() -> None:
    rows = db.query_all("SELECT id FROM jobs WHERE status IN ('QUEUED', 'RUNNING')")
    for r in rows:
        db.execute(
            "UPDATE jobs SET status='FAILED', stage='Interrupted', error_text='Server restarted during processing. Please retry generation.', updated_at=? WHERE id=?",
            (time.time(), r["id"]),
        )


def _safe_filename(name: str) -> str:
    base = Path(name or "file").name
    clean = re.sub(r"[^A-Za-z0-9._-]+", "_", base).strip("._")
    return clean or f"upload_{int(time.time())}"


def _parse_multipart(content_type: str, body: bytes) -> tuple[dict[str, str], dict[str, tuple[str, bytes]]]:
    """Parse multipart/form-data cleanly using Python's built-in email parser."""
    msg = BytesParser(policy=email_default_policy).parsebytes(
        f"Content-Type: {content_type}\r\nMIME-Version: 1.0\r\n\r\n".encode("latin1") + body
    )
    fields: dict[str, str] = {}
    files: dict[str, tuple[str, bytes]] = {}
    for part in msg.iter_parts():
        name = part.get_param("name", header="content-disposition")
        filename = part.get_filename()
        payload = part.get_payload(decode=True) or b""
        if not name:
            continue
        if filename:
            files[name] = (filename, payload)
        else:
            fields[name] = payload.decode("utf-8", errors="replace")
    return fields, files


def _public_project(p: dict[str, Any]) -> dict[str, Any]:
    val = None
    if p.get("validation_json"):
        try:
            val = json.loads(p["validation_json"])
        except Exception:
            pass
    return {
        "id": p["id"],
        "userId": p["user_id"],
        "title": p["title"],
        "scriptText": p["script_text"],
        "language": p["language"],
        "aspectRatio": p["aspect_ratio"],
        "style": p["style"],
        "quality": p["quality"],
        "fps": p["fps"],
        "showSubtitles": bool(p["show_subtitles"]),
        "enableSfx": bool(p["enable_sfx"]),
        "voiceFilename": p.get("voice_filename"),
        "voiceDuration": p.get("voice_duration") or 0,
        "srtFilename": p.get("srt_filename"),
        "status": p["status"],
        "characterCount": p["character_count"],
        "sceneCount": p["scene_count"],
        "latestJobId": p.get("latest_job_id"),
        "hasVideo": bool(p.get("output_mp4_path") and Path(p["output_mp4_path"]).exists()),
        "hasBoard": bool(p.get("output_board_path") and Path(p["output_board_path"]).exists()),
        "validation": val,
        "createdAt": p["created_at"],
        "updatedAt": p["updated_at"],
    }


def _public_job(j: dict[str, Any]) -> dict[str, Any]:
    qc = json.loads(j["qc_report_json"]) if j.get("qc_report_json") else None
    ver = json.loads(j["verification_json"]) if j.get("verification_json") else None
    return {
        "id": j["id"],
        "projectId": j["project_id"],
        "userId": j["user_id"],
        "status": j["status"],
        "stage": j["stage"],
        "progress": j["progress"],
        "message": j["message"],
        "error": j.get("error_text"),
        "qc": qc,
        "verification": ver,
        "createdAt": j["created_at"],
        "updatedAt": j["updated_at"],
        "completedAt": j.get("completed_at"),
    }


class AniForgeHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format: str, *args: Any) -> None:
        # Clean concise console log
        sys.stdout.write(f"[API] {self.command} {self.path} -> {args[1] if len(args) > 1 else ''}\n")

    def _send_json(self, status: int, data: Any) -> None:
        raw = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS")
        self.end_headers()
        self.wfile.write(raw)

    def _send_error_json(self, status: int, msg: str) -> None:
        self._send_json(status, {"error": msg})

    def _read_body(self) -> bytes:
        length = int(self.headers.get("Content-Length") or "0")
        if length > config.MAX_UPLOAD_BYTES:
            raise ValueError(f"Upload exceeds {config.MAX_UPLOAD_BYTES // (1024*1024)} MB limit.")
        return self.rfile.read(length) if length > 0 else b""

    def _read_json(self) -> dict[str, Any]:
        body = self._read_body()
        if not body:
            return {}
        return json.loads(body.decode("utf-8"))

    def _get_token(self, query: dict[str, list[str]] | None = None) -> str | None:
        hdr = self.headers.get("Authorization") or ""
        if hdr.lower().startswith("bearer "):
            return hdr[7:].strip()
        if query and "token" in query and query["token"]:
            return query["token"][0].strip()
        return None

    def _require_user(self, query: dict[str, list[str]] | None = None) -> dict | None:
        user = auth.get_user_by_token(self._get_token(query))
        if not user:
            self._send_error_json(401, "Authentication required.")
            return None
        return user

    def _require_owner(self, query: dict[str, list[str]] | None = None) -> dict | None:
        user = self._require_user(query)
        if not user:
            return None
        if user.get("role") != "owner":
            self._send_error_json(403, "Owner access required (Shafiul Alam).")
            return None
        return user

    def _serve_file(self, path: Path, content_type: str | None = None, as_download: bool = False) -> None:
        if not path.exists() or not path.is_file():
            self._send_error_json(404, "File not found.")
            return
        size = path.stat().st_size
        ctype = content_type or mimetypes.guess_type(str(path))[0] or "application/octet-stream"
        rng = self.headers.get("Range")
        if rng and rng.startswith("bytes="):
            parts = rng[6:].split("-", 1)
            start = int(parts[0]) if parts[0] else 0
            end = int(parts[1]) if parts[1] else size - 1
            start = max(0, min(start, size - 1))
            end = max(start, min(end, size - 1))
            length = end - start + 1
            self.send_response(206)
            self.send_header("Content-Type", ctype)
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
            self.send_header("Content-Length", str(length))
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            with open(path, "rb") as f:
                f.seek(start)
                remaining = length
                while remaining > 0:
                    chunk = f.read(min(65536, remaining))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    remaining -= len(chunk)
            return

        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(size))
        self.send_header("Access-Control-Allow-Origin", "*")
        if as_download:
            self.send_header("Content-Disposition", f'attachment; filename="{path.name}"')
        self.end_headers()
        with open(path, "rb") as f:
            while True:
                chunk = f.read(65536)
                if not chunk:
                    break
                self.wfile.write(chunk)

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS")
        self.end_headers()

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        p = parsed.path
        qs = parse_qs(parsed.query)

        if p == "/api/health":
            return self._send_json(200, {"status": "ok", "app": config.APP_NAME, "version": config.APP_VERSION})

        if p == "/api/runtime":
            return self._send_json(200, config.check_runtime_tools())

        if p == "/api/app-info":
            rows = db.query_all("SELECT key, value_json FROM app_settings")
            settings = {r["key"]: json.loads(r["value_json"]) for r in rows}
            apk_files = list(config.APK_DIR.glob("*.apk"))
            return self._send_json(200, {
                "app": config.APP_NAME,
                "tagline": config.APP_TAGLINE,
                "creatorCredit": config.CREATOR_CREDIT,
                "owner": config.OWNER_NAME,
                "version": config.APP_VERSION,
                "branding": settings.get("branding", {}),
                "features": settings.get("features", {}),
                "appVersion": settings.get("appVersion", {}),
                "apkAvailable": bool(apk_files),
                "apkFilename": apk_files[0].name if apk_files else None,
                "processingDisclosure": "Stories and uploaded audio are processed securely by the AniForge backend server (no third-party cloud uploads unless explicitly configured by the owner).",
            })

        if p == "/api/auth/me":
            user = self._require_user(qs)
            if not user:
                return
            return self._send_json(200, {"user": user})

        # Projects
        if p == "/api/projects":
            user = self._require_user(qs)
            if not user:
                return
            rows = db.query_all("SELECT * FROM projects WHERE user_id = ? ORDER BY updated_at DESC", (user["id"],))
            return self._send_json(200, {"projects": [_public_project(r) for r in rows]})

        m = re.match(r"^/api/projects/(\d+)$", p)
        if m:
            user = self._require_user(qs)
            if not user:
                return
            proj = db.query_one("SELECT * FROM projects WHERE id = ?", (int(m.group(1)),))
            if not proj or (proj["user_id"] != user["id"] and user["role"] != "owner"):
                return self._send_error_json(404, "Project not found.")
            chars = db.query_all("SELECT identity_json FROM characters WHERE project_id = ?", (proj["id"],))
            return self._send_json(200, {
                "project": _public_project(proj),
                "characters": [json.loads(c["identity_json"]) for c in chars],
            })

        m = re.match(r"^/api/projects/(\d+)/(video|board|scene-package)$", p)
        if m:
            user = self._require_user(qs)
            if not user:
                return
            pid, kind = int(m.group(1)), m.group(2)
            proj = db.query_one("SELECT * FROM projects WHERE id = ?", (pid,))
            if not proj or (proj["user_id"] != user["id"] and user["role"] != "owner"):
                return self._send_error_json(404, "Project not found.")
            dl = qs.get("download", ["0"])[0] == "1"
            if kind == "video" and proj.get("output_mp4_path"):
                return self._serve_file(Path(proj["output_mp4_path"]), "video/mp4", as_download=dl)
            if kind == "board" and proj.get("output_board_path"):
                return self._serve_file(Path(proj["output_board_path"]), "image/jpeg", as_download=dl)
            if kind == "scene-package" and proj.get("scene_package_path"):
                return self._serve_file(Path(proj["scene_package_path"]), "application/json", as_download=dl)
            return self._send_error_json(404, f"No {kind} available yet.")

        # Jobs
        if p == "/api/jobs":
            user = self._require_user(qs)
            if not user:
                return
            rows = db.query_all("SELECT * FROM jobs WHERE user_id = ? ORDER BY created_at DESC LIMIT 50", (user["id"],))
            return self._send_json(200, {"jobs": [_public_job(r) for r in rows]})

        m = re.match(r"^/api/jobs/([A-Za-z0-9_-]+)$", p)
        if m:
            user = self._require_user(qs)
            if not user:
                return
            job = db.query_one("SELECT * FROM jobs WHERE id = ?", (m.group(1),))
            if not job or (job["user_id"] != user["id"] and user["role"] != "owner"):
                return self._send_error_json(404, "Job not found.")
            logs = db.query_all("SELECT level, stage, message, created_at FROM job_logs WHERE job_id = ? ORDER BY id ASC LIMIT 200", (job["id"],))
            return self._send_json(200, {"job": _public_job(job), "logs": logs})

        # Owner Admin APIs (Strict server-side role == 'owner')
        if p == "/api/admin/overview":
            if not self._require_owner(qs):
                return
            users_cnt = db.query_one("SELECT COUNT(*) AS c FROM users")["c"]
            proj_cnt = db.query_one("SELECT COUNT(*) AS c FROM projects")["c"]
            jobs_all = db.query_all("SELECT status, COUNT(*) AS c FROM jobs GROUP BY status")
            return self._send_json(200, {
                "usersCount": users_cnt,
                "projectsCount": proj_cnt,
                "jobsByStatus": {r["status"]: r["c"] for r in jobs_all},
                "runtime": config.check_runtime_tools(),
                "queueSize": _JOB_QUEUE.qsize(),
            })

        if p == "/api/admin/users":
            if not self._require_owner(qs):
                return
            rows = db.query_all("SELECT id, email, name, role, is_active, max_jobs_per_day, created_at FROM users ORDER BY created_at DESC")
            return self._send_json(200, {"users": rows})

        if p == "/api/admin/jobs":
            if not self._require_owner(qs):
                return
            rows = db.query_all("SELECT * FROM jobs ORDER BY created_at DESC LIMIT 100")
            return self._send_json(200, {"jobs": [_public_job(r) for r in rows]})

        if p == "/api/admin/settings":
            if not self._require_owner(qs):
                return
            rows = db.query_all("SELECT key, value_json, updated_at FROM app_settings")
            settings = {r["key"]: json.loads(r["value_json"]) for r in rows}
            # Mask secret API key before returning to browser UI
            if "aiServices" in settings and settings["aiServices"].get("apiKey"):
                k = settings["aiServices"]["apiKey"]
                settings["aiServices"]["apiKeyConfigured"] = True
                settings["aiServices"]["apiKeyMasked"] = "••••" + k[-4:] if len(k) > 4 else "••••"
                settings["aiServices"].pop("apiKey", None)
            return self._send_json(200, {"settings": settings})

        if p == "/api/admin/logs":
            if not self._require_owner(qs):
                return
            audits = db.query_all("SELECT id, user_id, action, details_json, created_at FROM audit_logs ORDER BY id DESC LIMIT 80")
            jlogs = db.query_all("SELECT job_id, level, stage, message, created_at FROM job_logs ORDER BY id DESC LIMIT 100")
            return self._send_json(200, {"auditLogs": audits, "jobLogs": jlogs})

        # Static Web App
        if not p.startswith("/api/"):
            rel = "index.html" if p in ("/", "") else p.lstrip("/")
            candidate = (config.WEB_DIR / rel).resolve()
            if str(candidate).startswith(str(config.WEB_DIR.resolve())) and candidate.is_file():
                return self._serve_file(candidate)
            return self._serve_file(config.WEB_DIR / "index.html", "text/html; charset=utf-8")

        return self._send_error_json(404, "API endpoint not found.")

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        p = parsed.path

        if p == "/api/auth/register":
            try:
                data = self._read_json()
            except Exception:
                return self._send_error_json(400, "Invalid JSON payload.")
            feat_row = db.query_one("SELECT value_json FROM app_settings WHERE key = 'features'")
            feats = json.loads(feat_row["value_json"]) if feat_row else {}
            if not feats.get("allowRegistration", True):
                return self._send_error_json(403, "Public registration is currently disabled by the owner.")
            email = str(data.get("email") or "").strip().lower()
            name = str(data.get("name") or "").strip()
            password = str(data.get("password") or "")
            if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
                return self._send_error_json(400, "Please enter a valid email address.")
            if len(name) < 2:
                return self._send_error_json(400, "Please enter your name (at least 2 characters).")
            if len(password) < 8:
                return self._send_error_json(400, "Password must be at least 8 characters.")
            if db.query_one("SELECT id FROM users WHERE email = ?", (email,)):
                return self._send_error_json(409, "An account with this email already exists.")
            uid = db.execute(
                "INSERT INTO users (email, name, password_hash, role, is_active, max_jobs_per_day, created_at) VALUES (?, ?, ?, 'user', 1, 25, ?)",
                (email, name, auth.hash_password(password), time.time()),
            )
            token = auth.create_session(uid)
            db.log_audit(uid, "user_register", {"email": email})
            return self._send_json(201, {"token": token, "user": {"id": uid, "email": email, "name": name, "role": "user"}})

        if p == "/api/auth/login":
            try:
                data = self._read_json()
            except Exception:
                return self._send_error_json(400, "Invalid JSON payload.")
            email = str(data.get("email") or "").strip().lower()
            password = str(data.get("password") or "")
            user = db.query_one("SELECT * FROM users WHERE email = ?", (email,))
            if not user or not user["is_active"] or not auth.verify_password(password, user["password_hash"]):
                return self._send_error_json(401, "Invalid email or password.")
            token = auth.create_session(user["id"])
            db.log_audit(user["id"], "user_login", {"email": email})
            return self._send_json(200, {
                "token": token,
                "user": {"id": user["id"], "email": user["email"], "name": user["name"], "role": user["role"]},
            })

        if p == "/api/auth/logout":
            tok = self._get_token()
            if tok:
                auth.revoke_session(tok)
            return self._send_json(200, {"ok": True})

        if p == "/api/projects":
            user = self._require_user()
            if not user:
                return
            data = self._read_json()
            title = str(data.get("title") or "").strip()[:120]
            if len(title) < 2:
                return self._send_error_json(400, "Project title must be at least 2 characters.")
            script = str(data.get("scriptText") or "").strip()
            lang = str(data.get("language") or "auto")
            ratio = str(data.get("aspectRatio") or "16:9")
            if ratio not in ("16:9", "9:16"):
                ratio = "16:9"
            style = str(data.get("style") or "CARTOON_2D")
            quality = str(data.get("quality") or "720p")
            if quality not in ("720p", "1080p"):
                quality = "720p"
            fps = 30 if int(data.get("fps") or 24) >= 30 else 24
            now = time.time()
            pid = db.execute(
                """
                INSERT INTO projects (user_id, title, script_text, language, aspect_ratio, style, quality, fps, show_subtitles, enable_sfx, status, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    user["id"], title, script, lang, ratio, style, quality, fps,
                    1 if data.get("showSubtitles", True) else 0,
                    1 if data.get("enableSfx", True) else 0,
                    "SCRIPT_SAVED" if script else "DRAFT",
                    now, now,
                ),
            )
            proj = db.query_one("SELECT * FROM projects WHERE id = ?", (pid,))
            return self._send_json(201, {"project": _public_project(proj)})

        m = re.match(r"^/api/projects/(\d+)/upload-(voice|srt)$", p)
        if m:
            user = self._require_user()
            if not user:
                return
            pid, kind = int(m.group(1)), m.group(2)
            proj = db.query_one("SELECT * FROM projects WHERE id = ?", (pid,))
            if not proj or (proj["user_id"] != user["id"] and user["role"] != "owner"):
                return self._send_error_json(404, "Project not found.")
            ct = self.headers.get("Content-Type") or ""
            if "multipart/form-data" not in ct:
                return self._send_error_json(400, "Expected multipart/form-data upload.")
            try:
                body = self._read_body()
                _, files = _parse_multipart(ct, body)
            except ValueError as e:
                return self._send_error_json(413, str(e))
            file_entry = files.get("file") or next(iter(files.values()), None)
            if not file_entry:
                return self._send_error_json(400, "No file uploaded.")
            raw_name, content = file_entry
            safe_name = _safe_filename(raw_name)
            ext = Path(safe_name).suffix.lower()
            allowed = config.ALLOWED_AUDIO_EXTS if kind == "voice" else config.ALLOWED_SRT_EXTS
            if ext not in allowed:
                return self._send_error_json(400, f"Unsupported file extension '{ext}'. Allowed: {sorted(allowed)}")

            udir = config.UPLOADS_DIR / f"user_{proj['user_id']}" / f"proj_{pid}"
            udir.mkdir(parents=True, exist_ok=True)
            dest = udir / f"{kind}_{int(time.time())}_{safe_name}"
            dest.write_bytes(content)

            if kind == "voice":
                dur = 0.0
                if config.FFPROBE_BIN:
                    import subprocess
                    r = subprocess.run([config.FFPROBE_BIN, "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", str(dest)], capture_output=True, text=True)
                    if r.returncode == 0 and r.stdout.strip():
                        try:
                            dur = round(float(r.stdout.strip()), 3)
                        except ValueError:
                            pass
                db.execute("UPDATE projects SET voice_filename=?, voice_path=?, voice_duration=?, updated_at=? WHERE id=?", (safe_name, str(dest), dur, time.time(), pid))
                return self._send_json(200, {"ok": True, "filename": safe_name, "duration": dur})
            else:
                db.execute("UPDATE projects SET srt_filename=?, srt_path=?, updated_at=? WHERE id=?", (safe_name, str(dest), time.time(), pid))
                cues = audio_engine.parse_srt_file(dest)
                return self._send_json(200, {"ok": True, "filename": safe_name, "cueCount": len(cues)})

        m = re.match(r"^/api/projects/(\d+)/analyze$", p)
        if m:
            user = self._require_user()
            if not user:
                return
            pid = int(m.group(1))
            proj = db.query_one("SELECT * FROM projects WHERE id = ?", (pid,))
            if not proj or (proj["user_id"] != user["id"] and user["role"] != "owner"):
                return self._send_error_json(404, "Project not found.")
            if not (proj.get("script_text") or "").strip():
                return self._send_error_json(400, "Please enter a story script first.")
            analysis = story_analyzer.analyze_story(proj["script_text"], proj["language"], proj["style"])
            chars = character_engine.build_character_bible(analysis["rawCast"], analysis["inferredStyle"])
            est_dur = proj["voice_duration"] or max(6.0, len(proj["script_text"].split()) / 2.3)
            fake_audio = {"duration": est_dur, "chunks": [], "lipSync": {"fps": 24, "frames": []}}
            aligned = audio_engine.align_segments_to_audio(analysis["segments"], fake_audio)
            pkg = scene_planner.build_scene_package(proj["title"], analysis, chars, aligned, fake_audio, proj["aspect_ratio"], proj["quality"], proj["fps"], analysis["inferredStyle"])
            qc = quality_control.validate_and_repair(pkg)
            db.execute("UPDATE projects SET status='ANALYZED', character_count=?, scene_count=?, validation_json=?, updated_at=? WHERE id=?", (len(chars), len(pkg["scenes"]), json.dumps(qc), time.time(), pid))
            return self._send_json(200, {"analysis": analysis, "characters": chars, "sceneCount": len(pkg["scenes"]), "scenes": pkg["scenes"], "qc": qc})

        m = re.match(r"^/api/projects/(\d+)/generate$", p)
        if m:
            user = self._require_user()
            if not user:
                return
            pid = int(m.group(1))
            proj = db.query_one("SELECT * FROM projects WHERE id = ?", (pid,))
            if not proj or (proj["user_id"] != user["id"] and user["role"] != "owner"):
                return self._send_error_json(404, "Project not found.")
            if not (proj.get("script_text") or "").strip():
                return self._send_error_json(400, "Story script is required before generating animation.")
            # Enforce per-user daily quota for public shared links (owner is unlimited)
            if user.get("role") != "owner":
                day_ago = time.time() - 86400
                recent_cnt = db.query_one(
                    "SELECT COUNT(*) AS c FROM jobs WHERE user_id = ? AND created_at >= ?",
                    (user["id"], day_ago),
                )["c"]
                limit = int(user.get("max_jobs_per_day") or 25)
                if recent_cnt >= limit:
                    return self._send_error_json(429, f"Daily generation limit reached ({limit}/24h). Please try again tomorrow or contact the owner.")
            job_id = f"job_{int(time.time())}_{secrets.token_hex(4)}"
            now = time.time()
            db.execute(
                "INSERT INTO jobs (id, project_id, user_id, status, stage, progress, message, created_at, updated_at) VALUES (?, ?, ?, 'QUEUED', 'Queued', 1, 'Job queued for automatic 2D animation...', ?, ?)",
                (job_id, pid, proj["user_id"], now, now),
            )
            db.execute("UPDATE projects SET status='QUEUED', latest_job_id=?, updated_at=? WHERE id=?", (job_id, now, pid))
            db.log_audit(user["id"], "job_created", {"jobId": job_id, "projectId": pid})
            _JOB_QUEUE.put(job_id)
            return self._send_json(202, {"jobId": job_id, "status": "QUEUED"})

        return self._send_error_json(404, "API endpoint not found.")

    def do_PATCH(self) -> None:
        parsed = urlparse(self.path)
        p = parsed.path

        m = re.match(r"^/api/projects/(\d+)$", p)
        if m:
            user = self._require_user()
            if not user:
                return
            pid = int(m.group(1))
            proj = db.query_one("SELECT * FROM projects WHERE id = ?", (pid,))
            if not proj or (proj["user_id"] != user["id"] and user["role"] != "owner"):
                return self._send_error_json(404, "Project not found.")
            data = self._read_json()
            title = str(data.get("title", proj["title"])).strip()[:120]
            script = str(data.get("scriptText", proj["script_text"])).strip()
            lang = str(data.get("language", proj["language"]))
            ratio = str(data.get("aspectRatio", proj["aspect_ratio"]))
            style = str(data.get("style", proj["style"]))
            quality = str(data.get("quality", proj["quality"]))
            fps = 30 if int(data.get("fps", proj["fps"])) >= 30 else 24
            subs = 1 if data.get("showSubtitles", bool(proj["show_subtitles"])) else 0
            sfx = 1 if data.get("enableSfx", bool(proj["enable_sfx"])) else 0
            db.execute(
                "UPDATE projects SET title=?, script_text=?, language=?, aspect_ratio=?, style=?, quality=?, fps=?, show_subtitles=?, enable_sfx=?, updated_at=? WHERE id=?",
                (title, script, lang, ratio, style, quality, fps, subs, sfx, time.time(), pid),
            )
            updated = db.query_one("SELECT * FROM projects WHERE id = ?", (pid,))
            return self._send_json(200, {"project": _public_project(updated)})

        m = re.match(r"^/api/admin/settings/([A-Za-z0-9_]+)$", p)
        if m:
            owner = self._require_owner()
            if not owner:
                return
            key = m.group(1)
            data = self._read_json()
            if key == "aiServices":
                prev_row = db.query_one("SELECT value_json FROM app_settings WHERE key = 'aiServices'")
                prev = json.loads(prev_row["value_json"]) if prev_row else {}
                if not data.get("apiKey") and prev.get("apiKey"):
                    data["apiKey"] = prev["apiKey"]
            db.execute(
                "INSERT INTO app_settings (key, value_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json, updated_at=excluded.updated_at",
                (key, json.dumps(data), time.time()),
            )
            db.log_audit(owner["id"], "admin_update_settings", {"key": key})
            return self._send_json(200, {"ok": True, "key": key})

        m = re.match(r"^/api/admin/users/(\d+)$", p)
        if m:
            owner = self._require_owner()
            if not owner:
                return
            uid = int(m.group(1))
            data = self._read_json()
            target = db.query_one("SELECT * FROM users WHERE id = ?", (uid,))
            if not target:
                return self._send_error_json(404, "User not found.")
            if target["role"] == "owner" and data.get("isActive") is False:
                return self._send_error_json(400, "Cannot disable the owner account.")
            is_act = 1 if data.get("isActive", bool(target["is_active"])) else 0
            max_j = int(data.get("maxJobsPerDay", target["max_jobs_per_day"]))
            db.execute("UPDATE users SET is_active=?, max_jobs_per_day=? WHERE id=?", (is_act, max_j, uid))
            db.log_audit(owner["id"], "admin_update_user", {"targetUserId": uid, "isActive": bool(is_act)})
            return self._send_json(200, {"ok": True})

        return self._send_error_json(404, "API endpoint not found.")

    def do_DELETE(self) -> None:
        parsed = urlparse(self.path)
        m = re.match(r"^/api/projects/(\d+)$", parsed.path)
        if m:
            user = self._require_user()
            if not user:
                return
            pid = int(m.group(1))
            proj = db.query_one("SELECT * FROM projects WHERE id = ?", (pid,))
            if not proj or (proj["user_id"] != user["id"] and user["role"] != "owner"):
                return self._send_error_json(404, "Project not found.")
            for fp in (proj.get("output_mp4_path"), proj.get("output_board_path")):
                if fp and Path(fp).exists():
                    try:
                        Path(fp).unlink()
                    except Exception:
                        pass
            udir = config.UPLOADS_DIR / f"user_{proj['user_id']}" / f"proj_{pid}"
            if udir.exists():
                shutil.rmtree(udir, ignore_errors=True)
            db.execute("DELETE FROM projects WHERE id = ?", (pid,))
            return self._send_json(200, {"ok": True})
        return self._send_error_json(404, "API endpoint not found.")


def main() -> None:
    db.init_db()
    owner = auth.ensure_owner_account()
    _recover_interrupted_jobs()
    start_workers(n=2)
    server = ThreadingHTTPServer((config.SERVER_HOST, config.SERVER_PORT), AniForgeHandler)
    print(f"AniForge backend running at http://{config.SERVER_HOST}:{config.SERVER_PORT}")
    print(f"Owner account: {owner['email']} (role={owner['role']})")
    print(f"Runtime tools: {json.dumps(config.check_runtime_tools())}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down AniForge server...")
        server.server_close()


if __name__ == "__main__":
    main()
