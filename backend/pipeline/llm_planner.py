"""Optional AI LLM Story Planner Hook (OpenAI / Gemini / Groq / OpenRouter compatible).

Reads configuration from EITHER:
  1. Owner Admin Panel settings stored in SQLite (`app_settings.key == 'aiServices'`), OR
  2. Environment variables (`ANIFORGE_LLM_API_KEY`, `ANIFORGE_LLM_BASE_URL`, `ANIFORGE_LLM_MODEL`).

Default mode (no key): returns None cleanly so AniForge runs 100% locally & free using
the universal 35+ environment Bangla/English story engine + procedural world generator.
API keys are NEVER exposed to regular users, web frontend, or Android APK.
"""
import json
import os
import urllib.request
from typing import Any
from .. import db


def get_config() -> dict[str, Any]:
    row = db.query_one("SELECT value_json FROM app_settings WHERE key = 'aiServices'")
    cfg = json.loads(row["value_json"]) if row else {}
    api_key = cfg.get("apiKey") or os.environ.get("ANIFORGE_LLM_API_KEY") or ""
    base_url = (cfg.get("baseUrl") or os.environ.get("ANIFORGE_LLM_BASE_URL") or "https://generativelanguage.googleapis.com/v1beta/openai").rstrip("/")
    model = cfg.get("model") or os.environ.get("ANIFORGE_LLM_MODEL") or "gemini-2.0-flash"
    enabled = bool(cfg.get("externalLlmEnabled", bool(api_key)) and api_key)
    return {"enabled": enabled, "apiKey": api_key, "baseUrl": base_url, "model": model}


def is_configured() -> bool:
    return get_config()["enabled"]


def plan_story_with_llm(script_text: str, language: str = "auto", style: str = "CARTOON_2D") -> dict[str, Any] | None:
    cfg = get_config()
    if not cfg["enabled"]:
        return None

    system_prompt = (
        "You are AniForge's universal 2D story director. Read the entire story and return STRICT JSON ONLY: "
        '{"storyTitle": str, "inferredStyle": "CARTOON_2D|DARK_HORROR|VILLAGE_DRAMA|STORYBOOK|COMIC_SKETCH", '
        '"rawCast": [{"name": str, "role": "protagonist|friend|elder|child|teacher|student|doctor|police|ghost", '
        '"bodyType": "child|teen|adult_male|adult_female|elder|slim|stocky", '
        '"gender": "male|female", "outfitHint": "casual_tee|jacket|kurta|saree|salwar|school_uniform|shirt_tie|hoodie|dress", '
        '"outfitColorHint": "#hex", "accessories": [str]}], '
        '"segments": [{"text": str, "location": str, "worldTheme": "space|snow|desert|ocean|beach|castle|cave|wedding|airplane|stadium|courtroom|police_station|market|fire|jungle|none", '
        '"timeOfDay": "morning|day|evening|night", "action": str, "emotion": str, "presentNames": [str], '
        '"lightsOut": bool, "holdingPhoto": bool, "readingLetter": bool, "phoneRinging": bool}]}.'
    )
    body = json.dumps({
        "model": cfg["model"],
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": f"Language: {language}\nStyle hint: {style}\n\nStory:\n{script_text}"},
        ],
    }).encode("utf-8")

    req = urllib.request.Request(
        f"{cfg['baseUrl']}/chat/completions",
        data=body,
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {cfg['apiKey']}"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=45) as resp:
            raw = json.loads(resp.read().decode("utf-8"))
        content = raw["choices"][0]["message"]["content"]
        return json.loads(content)
    except Exception:
        return None
