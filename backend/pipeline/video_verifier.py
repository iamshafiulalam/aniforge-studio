"""Real FFprobe MP4 Verification Utility."""
import json
import subprocess
from pathlib import Path
from .. import config


def verify_mp4(mp4_path: str | Path, expected_width: int, expected_height: int, expected_duration: float | None = None) -> dict:
    p = Path(mp4_path)
    if not p.exists() or p.stat().st_size == 0:
        return {"valid": False, "error": "Output MP4 file does not exist or is empty."}
    if not config.FFPROBE_BIN:
        return {"valid": False, "error": "ffprobe binary not available."}

    cmd = [
        config.FFPROBE_BIN,
        "-v", "error",
        "-print_format", "json",
        "-show_format",
        "-show_streams",
        str(p),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        return {"valid": False, "error": f"ffprobe failed: {res.stderr.strip()}"}

    info = json.loads(res.stdout)
    streams = info.get("streams", [])
    fmt = info.get("format", {})
    v_stream = next((s for s in streams if s.get("codec_type") == "video"), None)
    a_stream = next((s for s in streams if s.get("codec_type") == "audio"), None)

    if not v_stream:
        return {"valid": False, "error": "No video stream found in MP4."}

    actual_w = int(v_stream.get("width", 0))
    actual_h = int(v_stream.get("height", 0))
    actual_dur = float(fmt.get("duration", 0.0))
    v_codec = v_stream.get("codec_name", "")
    a_codec = a_stream.get("codec_name", "") if a_stream else None
    fps_str = v_stream.get("r_frame_rate", "0/1")

    sync_delta = 0.0
    if v_stream.get("duration") and a_stream and a_stream.get("duration"):
        sync_delta = abs(float(v_stream["duration"]) - float(a_stream["duration"]))

    checks = {
        "fileExists": p.exists(),
        "nonEmpty": p.stat().st_size > 1024,
        "videoCodecH264": v_codec == "h264",
        "dimensionsMatch": actual_w == expected_width and actual_h == expected_height,
        "audioStreamPresent": a_stream is not None,
        "audioCodecAac": a_codec == "aac",
        "avSyncOk": sync_delta <= 0.6,
        "durationMatches": True if expected_duration is None else abs(actual_dur - expected_duration) <= 1.2,
    }
    return {
        "valid": all(checks.values()),
        "fileSizeBytes": p.stat().st_size,
        "width": actual_w,
        "height": actual_h,
        "videoCodec": v_codec,
        "audioCodec": a_codec,
        "fps": fps_str,
        "duration": round(actual_dur, 3),
        "avSyncDeltaSec": round(sync_delta, 3),
        "checks": checks,
    }
