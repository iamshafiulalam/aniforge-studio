"""AniForge SQLite persistence layer with per-user isolation, jobs, settings & logs."""
import json
import sqlite3
import threading
import time
from typing import Any
from .config import DB_PATH

_LOCK = threading.RLock()


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


def init_db() -> None:
    with _LOCK:
        conn = get_conn()
        try:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    email TEXT UNIQUE NOT NULL,
                    name TEXT NOT NULL,
                    password_hash TEXT NOT NULL,
                    role TEXT NOT NULL DEFAULT 'user',
                    is_active INTEGER NOT NULL DEFAULT 1,
                    max_jobs_per_day INTEGER NOT NULL DEFAULT 25,
                    created_at REAL NOT NULL
                );

                CREATE TABLE IF NOT EXISTS sessions (
                    token TEXT PRIMARY KEY,
                    user_id INTEGER NOT NULL,
                    created_at REAL NOT NULL,
                    expires_at REAL NOT NULL,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS projects (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER NOT NULL,
                    title TEXT NOT NULL,
                    script_text TEXT NOT NULL DEFAULT '',
                    language TEXT NOT NULL DEFAULT 'en',
                    aspect_ratio TEXT NOT NULL DEFAULT '16:9',
                    style TEXT NOT NULL DEFAULT 'CARTOON_2D',
                    quality TEXT NOT NULL DEFAULT '720p',
                    fps INTEGER NOT NULL DEFAULT 24,
                    show_subtitles INTEGER NOT NULL DEFAULT 1,
                    enable_sfx INTEGER NOT NULL DEFAULT 1,
                    voice_filename TEXT,
                    voice_path TEXT,
                    voice_duration REAL DEFAULT 0,
                    srt_filename TEXT,
                    srt_path TEXT,
                    status TEXT NOT NULL DEFAULT 'DRAFT',
                    character_count INTEGER NOT NULL DEFAULT 0,
                    scene_count INTEGER NOT NULL DEFAULT 0,
                    latest_job_id TEXT,
                    output_mp4_path TEXT,
                    output_board_path TEXT,
                    scene_package_path TEXT,
                    validation_json TEXT,
                    created_at REAL NOT NULL,
                    updated_at REAL NOT NULL,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS characters (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    project_id INTEGER NOT NULL,
                    user_id INTEGER NOT NULL,
                    char_key TEXT NOT NULL,
                    name TEXT NOT NULL,
                    role TEXT NOT NULL,
                    identity_json TEXT NOT NULL,
                    created_at REAL NOT NULL,
                    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS jobs (
                    id TEXT PRIMARY KEY,
                    project_id INTEGER NOT NULL,
                    user_id INTEGER NOT NULL,
                    status TEXT NOT NULL DEFAULT 'QUEUED',
                    stage TEXT NOT NULL DEFAULT 'Queued',
                    progress INTEGER NOT NULL DEFAULT 0,
                    message TEXT NOT NULL DEFAULT '',
                    error_text TEXT,
                    output_mp4_path TEXT,
                    output_board_path TEXT,
                    qc_report_json TEXT,
                    verification_json TEXT,
                    created_at REAL NOT NULL,
                    updated_at REAL NOT NULL,
                    completed_at REAL,
                    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS job_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    job_id TEXT NOT NULL,
                    level TEXT NOT NULL DEFAULT 'INFO',
                    stage TEXT NOT NULL DEFAULT '',
                    message TEXT NOT NULL,
                    created_at REAL NOT NULL
                );

                CREATE TABLE IF NOT EXISTS app_settings (
                    key TEXT PRIMARY KEY,
                    value_json TEXT NOT NULL,
                    updated_at REAL NOT NULL
                );

                CREATE TABLE IF NOT EXISTS audit_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER,
                    action TEXT NOT NULL,
                    details_json TEXT,
                    created_at REAL NOT NULL
                );
                """
            )
            now = time.time()
            defaults = {
                "branding": {"appName": "AniForge", "tagline": "Turn Stories Into Animation.", "creatorCredit": "Created by Shafiul Alam"},
                "features": {"allowRegistration": True, "enableBanglaHorrorMode": True, "enableAutoSfx": True, "enable1080p": True},
                "limits": {"maxUploadMb": 250, "defaultFps": 24, "maxConcurrentJobs": 2},
                "appVersion": {"versionName": "1.0.0", "versionCode": 2, "releaseNotes": "Full automatic 2D story animation engine, web studio & Android integration.", "apkAvailable": False},
                "aiServices": {"storyEngine": "local-deterministic-v1", "externalLlmEnabled": False, "externalLlmProvider": "none"},
            }
            for k, v in defaults.items():
                conn.execute(
                    "INSERT OR IGNORE INTO app_settings (key, value_json, updated_at) VALUES (?, ?, ?)",
                    (k, json.dumps(v), now),
                )
            conn.commit()
        finally:
            conn.close()


def execute(sql: str, params: tuple = ()) -> int:
    with _LOCK:
        conn = get_conn()
        try:
            cur = conn.execute(sql, params)
            conn.commit()
            return cur.lastrowid
        finally:
            conn.close()


def query_one(sql: str, params: tuple = ()) -> dict[str, Any] | None:
    with _LOCK:
        conn = get_conn()
        try:
            row = conn.execute(sql, params).fetchone()
            return dict(row) if row else None
        finally:
            conn.close()


def query_all(sql: str, params: tuple = ()) -> list[dict[str, Any]]:
    with _LOCK:
        conn = get_conn()
        try:
            rows = conn.execute(sql, params).fetchall()
            return [dict(r) for r in rows]
        finally:
            conn.close()


def log_job(job_id: str, stage: str, message: str, level: str = "INFO") -> None:
    execute(
        "INSERT INTO job_logs (job_id, level, stage, message, created_at) VALUES (?, ?, ?, ?, ?)",
        (job_id, level, stage, message, time.time()),
    )


def log_audit(user_id: int | None, action: str, details: dict | None = None) -> None:
    execute(
        "INSERT INTO audit_logs (user_id, action, details_json, created_at) VALUES (?, ?, ?, ?)",
        (user_id, action, json.dumps(details or {}), time.time()),
    )
