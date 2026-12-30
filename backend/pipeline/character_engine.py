"""Automatic Multi-Character Creation & Consistency System.

Follows the 6-pillar original character design rules from Skill.md:
- Unique silhouette, hairstyle, body proportions & clothing per character
- Honors story-specified age & clothing (e.g., elder in white panjabi/kurta!)
- Strict 60-30-10 color lock with distinct 10% accent hues across the cast
- Unicode-safe deterministic character IDs (fixes Bengali names colliding as char_N_actor)
"""
import hashlib
import re
from typing import Any

SKIN_TONES = ["#d9a47e", "#c98f69", "#e2b898", "#b97f5c", "#dca883", "#c48d67"]
HAIR_COLORS = ["#1b1726", "#2a1f1d", "#181d29", "#362721", "#201a24", "#473f47"]

MALE_HAIR = ["short_part", "spiky", "tousled", "curly", "cap"]
FEMALE_HAIR = ["ponytail", "bun", "long_wavy", "braid", "bob"]
ELDER_HAIR = ["balding", "short_part", "bun"]

OUTFIT_PALETTES = [
    {"outfit": "#3b6ea5", "pants": "#252c3d", "accent": "#f2b84b", "bag": "#e06d53"},
    {"outfit": "#c8553d", "pants": "#262936", "accent": "#38bdf8", "bag": "#2b7a78"},
    {"outfit": "#2b7a69", "pants": "#2a2b38", "accent": "#f48c72", "bag": "#f2b84b"},
    {"outfit": "#74549c", "pants": "#222436", "accent": "#34d399", "bag": "#e8a838"},
    {"outfit": "#d18f38", "pants": "#2c2f3f", "accent": "#60a5fa", "bag": "#8c4a3e"},
    {"outfit": "#496989", "pants": "#1f2533", "accent": "#fb7185", "bag": "#d97706"},
    {"outfit": "#5c7a4e", "pants": "#2c2827", "accent": "#fbbf24", "bag": "#4b6b94"},
    {"outfit": "#9e4b6c", "pants": "#232333", "accent": "#6ee7b7", "bag": "#3b6ea5"},
]


def _slug_id(name: str, index: int) -> str:
    ascii_part = re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_")
    if ascii_part:
        return f"char_{index + 1}_{ascii_part}"
    h = hashlib.sha1(name.encode("utf-8")).hexdigest()[:6]
    return f"char_{index + 1}_{h}"


def build_character_bible(raw_cast: list[dict[str, Any]], style: str = "CARTOON_2D") -> list[dict[str, Any]]:
    """Build locked, consistent character identity records for the entire story."""
    bible: list[dict[str, Any]] = []
    for idx, rc in enumerate(raw_cast):
        role = rc.get("role", "character")
        gender = rc.get("gender", "male")
        body_type = rc.get("bodyType", "adult_male")
        name = rc.get("name", f"Character {idx + 1}")
        pal = OUTFIT_PALETTES[idx % len(OUTFIT_PALETTES)]

        outfit_style = rc.get("outfitHint") or "casual_tee"
        outfit_color = rc.get("outfitColorHint") or pal["outfit"]
        pants_color = pal["pants"]
        if role == "student" and outfit_style == "school_uniform":
            outfit_color = "#edf2f7"
            pants_color = "#1e3a5f"
        elif role == "teacher":
            outfit_color = "#4a5d73"
            pants_color = "#1e2433"
            outfit_style = "shirt_tie"
        elif body_type == "elder" and outfit_style == "kurta" and rc.get("outfitColorHint"):
            # White panjabi paired with classic soft dark pajama/pants
            pants_color = "#d6d1c6" if outfit_color.lower().startswith("#f") else "#2a2b36"

        if body_type == "elder":
            hair_style = ELDER_HAIR[idx % len(ELDER_HAIR)]
            hair_color = "#9aa0ab"
        elif gender == "female":
            hair_style = FEMALE_HAIR[idx % len(FEMALE_HAIR)]
            hair_color = HAIR_COLORS[idx % len(HAIR_COLORS)]
        else:
            hair_style = MALE_HAIR[idx % len(MALE_HAIR)]
            hair_color = HAIR_COLORS[idx % len(HAIR_COLORS)]

        accessories = list(rc.get("accessories", []))
        if role == "teacher" and "glasses" not in accessories:
            accessories.append("glasses")
        if body_type == "elder" and gender == "male" and "mustache" not in accessories:
            accessories.append("mustache")
        if style == "DARK_HORROR" and role != "elder" and idx == 1 and "scarf" not in accessories:
            accessories.append("scarf")

        bible.append({
            "id": _slug_id(name, idx),
            "name": name,
            "aliases": list(rc.get("aliases") or []),
            "role": role,
            "gender": gender,
            "bodyType": body_type,
            "skinColor": SKIN_TONES[idx % len(SKIN_TONES)],
            "hairColor": hair_color,
            "hairStyle": hair_style,
            "outfitStyle": outfit_style,
            "outfitColor": outfit_color,
            "pantsColor": pants_color,
            "shoeColor": "#201c24" if idx % 2 == 0 else "#423026",
            "accentColor": pal["accent"],
            "bagColor": pal["bag"],
            "accessories": accessories,
            "silhouette": role == "ghost",
            "ghostEyes": role == "ghost",
            "rigVersion": "aniforge-rig-v1",
            "locked": True,
        })
    return bible
