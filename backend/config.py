"""AniForge backend configuration & runtime tool discovery."""
import os
import shutil
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT_DIR / "backend"
ENGINE_DIR = ROOT_DIR / "engine"
WEB_DIR = ROOT_DIR / "web"
DATA_DIR = Path(os.environ.get("ANIFORGE_DATA_DIR", str(ROOT_DIR / "data")))
UPLOADS_DIR = DATA_DIR / "uploads"
RENDERS_DIR = DATA_DIR / "renders"
JOBS_DIR = DATA_DIR / "jobs"
APK_DIR = DATA_DIR / "releases"
DB_PATH = DATA_DIR / "aniforge.db"

for _d in (DATA_DIR, UPLOADS_DIR, RENDERS_DIR, JOBS_DIR, APK_DIR):
    _d.mkdir(parents=True, exist_ok=True)


def _find_bin(name: str, candidates: list[str]) -> str | None:
    found = shutil.which(name)
    if found:
        return found
    for c in candidates:
        if os.path.isfile(c):
            return c
    return None


FFMPEG_BIN = os.environ.get("FFMPEG_BIN") or _find_bin(
    "ffmpeg",
    [
        r"C:\Users\HP\.gemini\antigravity\scratch\tools\ffmpeg\bin\ffmpeg.exe",
        "/usr/bin/ffmpeg",
    ],
)
FFPROBE_BIN = os.environ.get("FFPROBE_BIN") or _find_bin(
    "ffprobe",
    [
        r"C:\Users\HP\.gemini\antigravity\scratch\tools\ffmpeg\bin\ffprobe.exe",
        "/usr/bin/ffprobe",
    ],
)
NODE_BIN = os.environ.get("NODE_BIN") or _find_bin(
    "node",
    [
        r"C:\Users\HP\.gemini\antigravity\scratch\tools\node\node.exe",
        "/usr/bin/node",
    ],
)
CHROME_BIN = os.environ.get("CHROME_BIN") or _find_bin(
    "chromium",
    [
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        "/usr/bin/google-chrome",
        "/usr/bin/chromium-browser",
    ],
)

SERVER_HOST = os.environ.get("ANIFORGE_HOST", "127.0.0.1")
SERVER_PORT = int(os.environ.get("ANIFORGE_PORT", "8090"))
MAX_UPLOAD_BYTES = int(os.environ.get("ANIFORGE_MAX_UPLOAD_MB", "250")) * 1024 * 1024

OWNER_EMAIL = os.environ.get("ANIFORGE_OWNER_EMAIL", "owner@aniforge.local")
OWNER_PASSWORD = os.environ.get("ANIFORGE_OWNER_PASSWORD", "AniForgeOwner!2026")
OWNER_NAME = "Shafiul Alam"
APP_NAME = "AniForge"
APP_TAGLINE = "Turn Stories Into Animation."
CREATOR_CREDIT = "Created by Shafiul Alam"
APP_VERSION = "1.0.0"

ALLOWED_AUDIO_EXTS = {".wav", ".mp3", ".m4a", ".ogg", ".aac"}
ALLOWED_SRT_EXTS = {".srt", ".vtt"}


def check_runtime_tools() -> dict:
    return {
        "ffmpeg": {"available": bool(FFMPEG_BIN), "path": FFMPEG_BIN},
        "ffprobe": {"available": bool(FFPROBE_BIN), "path": FFPROBE_BIN},
        "node": {"available": bool(NODE_BIN), "path": NODE_BIN},
        "chrome": {"available": bool(CHROME_BIN), "path": CHROME_BIN},
        "bengaliFonts": {
            "kalpurush": os.path.isfile(r"C:\Windows\Fonts\kalpurush.ttf"),
            "nirmala": os.path.isfile(r"C:\Windows\Fonts\Nirmala.ttc"),
        },
        "engineReady": all([FFMPEG_BIN, FFPROBE_BIN, NODE_BIN, CHROME_BIN]),
    }
