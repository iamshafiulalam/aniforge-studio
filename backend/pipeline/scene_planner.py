"""Automatic Scene Planning, Staging, Prop Placement & Camera Direction Engine.

Uses per-scene `presentNames`, true location-aware blocking (bus stop, moving bus
interior seats, graveyard, classroom desks, park bench, living room), dramatic story
overlays (`lightsOut` blackout, `old_photo` close-up, `phone_ringing`, `unconscious`),
and exact speaker-mapped lip sync.
"""
from typing import Any
from .story_analyzer import parse_dialogue_line

RESOLUTIONS = {
    ("16:9", "720p"): (1280, 720),
    ("16:9", "1080p"): (1920, 1080),
    ("9:16", "720p"): (720, 1280),
    ("9:16", "1080p"): (1080, 1920),
}

SHOT_CYCLE = ["establishing", "medium", "wide", "reaction", "close_up", "medium"]
MOTION_CYCLE = ["slow_push_in", "pan_right", "slow_pull_back", "track", "handheld", "pan_left"]


def _build_props_for_scene(prop_names: list[str], background: str, cast_count: int, sref: dict[str, Any]) -> list[dict[str, Any]]:
    props: list[dict[str, Any]] = []
    if background == "classroom":
        student_slots = max(1, min(cast_count - 1, 6))
        slots = [
            (0.45, 0.78, 0), (0.64, 0.78, 0), (0.83, 0.78, 0),
            (0.54, 0.87, 1), (0.74, 0.87, 1), (0.91, 0.87, 1),
        ]
        for i in range(student_slots):
            dx, dy, row = slots[i]
            props.append({"name": "chair", "x": round(dx - 0.025, 3), "y": dy, "scale": 0.90 if row == 0 else 0.96, "layer": "bg"})
            props.append({"name": "student_desk", "x": round(dx + 0.025, 3), "y": round(dy + 0.01, 3), "scale": 0.94 if row == 0 else 1.0, "layer": "fg" if row > 0 else "bg"})
        return props

    if background == "bus_interior":
        # Bus seats & moving night windows are built directly into the background!
        return []

    if background in ("bus_exterior", "graveyard_night") or (background == "bus_stop_night" and "bus" in prop_names):
        if background == "bus_stop_night":
            props.append({"name": "bus", "x": 0.72, "y": 0.81, "scale": 0.95, "layer": "bg"})
        elif background == "graveyard_night" and "bus" in prop_names:
            props.append({"name": "bus", "x": 0.56, "y": 0.81, "scale": 0.92, "layer": "bg"})
        elif background == "bus_exterior":
            props.append({"name": "bus", "x": 0.48, "y": 0.81, "scale": 1.05, "layer": "bg"})
        return props

    if background == "horror_house_ext":
        props.append({"name": "lantern", "x": 0.78, "y": 0.81, "scale": 0.9, "layer": "bg"})
    if background == "living_room":
        if "cup" in prop_names or "table" in prop_names:
            props.append({"name": "table", "x": 0.50, "y": 0.83, "scale": 0.72, "layer": "bg"})
        if "cup" in prop_names:
            props.append({"name": "cup", "x": 0.50, "y": 0.75, "scale": 0.95, "layer": "bg"})

    x_cursor = 0.16
    skip = {"desk", "chair", "blackboard", "sofa", "bed", "computer", "lantern", "bag", "cup", "table", "umbrella", "phone", "bench", "bus", "old_photo"}
    if background == "procedural" and (sref.get("worldSpec") or {}).get("theme") == "castle":
        skip.add("door")
    for pname in prop_names:
        if pname in skip or len(props) >= 6:
            continue
        props.append({"name": pname, "x": round(x_cursor, 2), "y": 0.82, "scale": 1.0, "layer": "bg"})
        x_cursor = 0.84 if x_cursor < 0.5 else min(0.88, x_cursor + 0.14)
    return props


def _stage_characters(
    present_chars: list[dict[str, Any]],
    all_chars: list[dict[str, Any]],
    background: str,
    action: str,
    emotion: str,
    scene_idx: int,
    style: str,
    active_speaker_id: str | None,
    prop_names: list[str],
    sref: dict[str, Any],
) -> list[dict[str, Any]]:
    placements: list[dict[str, Any]] = []
    n = len(present_chars)
    if n == 0:
        return placements

    # 1. Special Classroom Blocking: teacher by blackboard, students staggered at desks
    if background == "classroom" and any(c["role"] == "teacher" for c in present_chars):
        teachers = [c for c in present_chars if c["role"] == "teacher"]
        students = [c for c in present_chars if c["role"] != "teacher"]
        for i, tc in enumerate(teachers):
            t_act = "write_board" if (action == "write_board" or scene_idx % 3 == 1) else "teach"
            placements.append({
                "charId": tc["id"],
                "startX": 0.20 + i * 0.08,
                "endX": 0.22 + i * 0.08,
                "yOffset": -0.02,
                "scale": 1.04,
                "facing": 1,
                "action": t_act,
                "expression": "happy" if emotion == "neutral" else emotion,
                "handProp": "pointer" if t_act == "teach" else None,
            })
        slots = [
            (0.45, -0.02, 0.90), (0.64, -0.02, 0.90), (0.83, -0.02, 0.90),
            (0.54, 0.07, 0.96), (0.74, 0.07, 0.96), (0.91, 0.07, 0.96),
        ]
        for i, sc in enumerate(students):
            sx, y_off, scl = slots[i % len(slots)]
            placements.append({
                "charId": sc["id"],
                "startX": sx,
                "endX": sx,
                "yOffset": y_off,
                "scale": scl,
                "facing": -1,
                "action": "sit_talk" if active_speaker_id == sc["id"] else "sit",
                "expression": "curious" if i % 2 == 0 else "happy",
                "handProp": "book" if i == 0 else None,
            })
        return placements

    # 2. Special Bus Interior Blocking: seated on the bus vinyl seats!
    if background == "bus_interior":
        seat_xs = [0.34, 0.54, 0.74]
        for i, c in enumerate(present_chars[:3]):
            sx = seat_xs[i]
            is_sp = (active_speaker_id == c["id"])
            c_act = "sit_talk" if is_sp else "sit"
            placements.append({
                "charId": c["id"],
                "startX": sx,
                "endX": sx,
                "yOffset": -0.03,
                "scale": 1.02,
                "facing": 1 if i == 0 else -1,
                "action": c_act,
                "expression": "scared" if sref.get("lightsOut") or sref.get("emptySeat") else emotion,
                "handProp": "phone_ringing" if (sref.get("phoneRinging") and i == 0) else None,
            })
        return placements

    # 3. Unconscious morning village road scene
    if sref.get("unconscious"):
        c = present_chars[0]
        placements.append({
            "charId": c["id"],
            "startX": 0.48,
            "endX": 0.48,
            "yOffset": 0.02,
            "scale": 1.02,
            "facing": 1,
            "action": "unconscious",
            "expression": "worried",
            "handProp": "old_photo" if sref.get("holdingPhoto") else None,
        })
        return placements

    # 4. General 1..N blocking
    for i, c in enumerate(present_chars):
        if n == 1:
            if action in ("walk", "walk_slow", "run"):
                sx = 0.18 if background != "bus_exterior" else 0.78
                ex = 0.74 if background != "bus_exterior" else 0.18
                facing = 1 if ex >= sx else -1
            elif background == "bus_stop_night":
                sx, ex, facing = 0.24, 0.26, 1
            else:
                sx, ex, facing = 0.46, 0.46, 1
        elif n == 2:
            if action in ("sit", "sit_talk") and background == "park":
                sx = 0.44 if i == 0 else 0.56
                ex = sx
                facing = 1 if i == 0 else -1
            elif action in ("walk", "walk_slow", "run"):
                sx = 0.14 + i * 0.16
                ex = 0.58 + i * 0.16
                facing = 1
            else:
                sx = 0.34 if i == 0 else 0.66
                ex = sx + (0.04 if i == 0 else -0.04)
                facing = 1 if i == 0 else -1
        else:
            span_start, span_end = 0.22, 0.78
            sx = span_start + (span_end - span_start) * (i / max(1, n - 1))
            ex = sx + (0.03 if action in ("walk", "walk_slow") else 0.0)
            facing = 1 if i < n / 2 else -1

        char_act = action
        if sref.get("phoneRinging") and i == 0:
            char_act = "phone_call"
        elif sref.get("holdingPhoto") and i == 0:
            char_act = "hold_photo"
        elif active_speaker_id and c["id"] == active_speaker_id and char_act == "idle":
            char_act = "talk"
        elif n >= 2 and action == "talk" and active_speaker_id and c["id"] != active_speaker_id:
            char_act = "nod" if i % 2 == 0 else "idle"
        elif style == "DARK_HORROR" and char_act == "idle":
            char_act = "hold_lantern" if "lantern" in (c.get("accessories") or []) else "look_around"

        hand_prop = None
        if sref.get("phoneRinging") and i == 0:
            hand_prop = "phone_ringing"
        elif sref.get("holdingPhoto") and i == 0:
            hand_prop = "old_photo"
        elif "lantern" in (c.get("accessories") or []):
            hand_prop = "lantern"
        elif i == 0 and "umbrella" in prop_names:
            hand_prop = "umbrella"
        elif i == 0 and "phone" in prop_names:
            hand_prop = "phone"
        elif i == 0 and "rose" in prop_names:
            hand_prop = "rose"
        elif action == "hold_object":
            hand_prop = "book"

        placements.append({
            "charId": c["id"],
            "startX": round(sx, 3),
            "endX": round(ex, 3),
            "yOffset": round((i % 2) * 0.015, 3),
            "scale": 1.0,
            "facing": facing,
            "action": char_act,
            "expression": emotion,
            "handProp": hand_prop,
            "silhouette": bool(c.get("silhouette")),
        })
    return placements


def build_scene_package(
    title: str,
    story_analysis: dict[str, Any],
    characters: list[dict[str, Any]],
    aligned_segments: list[dict[str, Any]],
    audio_info: dict[str, Any],
    aspect_ratio: str = "16:9",
    quality: str = "720p",
    fps: int = 24,
    style: str | None = None,
    show_subtitles: bool = True,
) -> dict[str, Any]:
    width, height = RESOLUTIONS.get((aspect_ratio, quality), (1280, 720))
    effective_style = style or story_analysis.get("inferredStyle", "CARTOON_2D")
    duration = float(audio_info.get("duration", 6.0))
    # Prefer extracted story title if user kept a generic placeholder like "prothom video"
    display_title = story_analysis.get("storyTitle") or title

    # Break very long aligned segments (> 7.5s) into varied camera shots
    expanded_beats: list[dict[str, Any]] = []
    for seg in aligned_segments:
        st, et = float(seg["startTime"]), float(seg["endTime"])
        seg_dur = et - st
        sref = seg.get("segmentRef", {})
        if seg_dur > 7.5:
            n_sub = max(2, int(round(seg_dur / 5.5)))
            step = seg_dur / n_sub
            for k in range(n_sub):
                expanded_beats.append({
                    "startTime": round(st + k * step, 3),
                    "endTime": round(et if k == n_sub - 1 else st + (k + 1) * step, 3),
                    "text": seg["text"],
                    "segmentRef": sref,
                    "subBeat": k,
                    "timingSource": seg.get("timingSource", "auto"),
                })
        else:
            expanded_beats.append({
                "startTime": round(st, 3),
                "endTime": round(et, 3),
                "text": seg["text"],
                "segmentRef": sref,
                "subBeat": 0,
                "timingSource": seg.get("timingSource", "auto"),
            })

    scenes: list[dict[str, Any]] = []
    char_by_name = {c["name"]: c for c in characters}
    for idx, beat in enumerate(expanded_beats):
        sref = beat["segmentRef"]
        loc = sref.get("location") or story_analysis.get("primaryLocation", "park")
        tod = sref.get("timeOfDay") or story_analysis.get("primaryTime", "day")
        weather = sref.get("weather") or story_analysis.get("primaryWeather", "clear")
        action = sref.get("action") or "idle"
        emotion = sref.get("emotion") or "neutral"
        prop_names = list(sref.get("props") or [])

        # STRICTLY filter characters to ONLY those present in this story beat!
        p_names = sref.get("presentNames") or []
        present_chars = [char_by_name[nm] for nm in p_names if nm in char_by_name]
        if not present_chars and characters:
            present_chars = [characters[0]]

        parsed_line = parse_dialogue_line(beat["text"], characters)
        active_sp = None if parsed_line["isNarration"] else parsed_line["speakerId"]

        placements = _stage_characters(present_chars, characters, loc, action, emotion, idx, effective_style, active_sp, prop_names, sref)
        props = _build_props_for_scene(prop_names, loc, len(present_chars), sref)

        # Camera direction tailored to scene beat + sub-shot variation!
        shot = SHOT_CYCLE[(idx + beat["subBeat"]) % len(SHOT_CYCLE)]
        if loc == "classroom" and idx == 0:
            shot = "establishing"
        elif sref.get("holdingPhoto"):
            shot = "close_up"
        elif action in ("walk", "run"):
            shot = "wide"
        elif action in ("scared", "surprise") and idx > 0:
            shot = "reaction"
        motion = "track" if action in ("walk", "run") else ("handheld" if effective_style == "DARK_HORROR" else MOTION_CYCLE[idx % len(MOTION_CYCLE)])
        focus_id = active_sp or (present_chars[0]["id"] if present_chars else None)

        # Cinematic overlays (clock insert, old photo note close-up) & time chips!
        overlay = None
        overlay_caption = ""
        time_chip = ""
        if sref.get("holdingPhoto"):
            overlay = "old_photo"
            overlay_caption = "কাল রাতে বাসে নিতে এসেছিলাম..." if "কাল রাতে" in beat["text"] else "পুরোনো ছবি"
        elif sref.get("readingLetter") and parsed_line["isNarration"]:
            overlay = "letter_note"
            overlay_caption = parsed_line["text"][:80]
        elif idx == 0 and any(k in beat["text"] for k in ["বারোটা", "midnight", "রাত ১১"]):
            overlay = "clock_midnight"
            overlay_caption = "রাত ১২:০০" if ("বারোটা" in beat["text"] or "midnight" in beat["text"]) else "রাত ১১:৪৫"
            time_chip = overlay_caption
        elif tod == "morning" and idx > 0 and expanded_beats[idx - 1]["segmentRef"].get("timeOfDay") == "night":
            time_chip = "পরদিন সকাল"

        scenes.append({
            "id": f"scene_{idx + 1:03d}",
            "index": idx,
            "startTime": beat["startTime"],
            "endTime": beat["endTime"],
            "duration": round(beat["endTime"] - beat["startTime"], 3),
            "storySegment": beat["text"],
            "background": loc,
            "timeOfDay": tod,
            "weather": weather,
            "lighting": "horror" if (effective_style == "DARK_HORROR" and tod == "night") else tod,
            "style": effective_style,
            "worldSpec": sref.get("worldSpec"),
            "lightsOut": bool(sref.get("lightsOut")),
            "busMoving": bool(sref.get("busMoving", loc == "bus_interior")),
            "overlay": overlay,
            "overlayCaption": overlay_caption,
            "timeChip": time_chip,
            "props": props,
            "characters": placements,
            "dialogue": [{
                "startTime": beat["startTime"],
                "endTime": beat["endTime"],
                "speakerId": parsed_line["speakerId"],
                "speakerName": parsed_line["speakerName"],
                "isNarration": parsed_line["isNarration"],
                "text": parsed_line["text"],
            }],
            "camera": {
                "shot": shot,
                "motion": motion,
                "focusCharId": focus_id,
            },
            "transition": "fade" if idx == 0 or (idx > 0 and expanded_beats[idx - 1]["segmentRef"].get("location") != loc) else "cut",
            "sfxHint": _pick_sfx_hint(loc, weather, action, effective_style, tod),
            "signText": "SCHOOL" if loc in ("school_road", "school_gate") else "",
            "timingSource": beat["timingSource"],
        })

    return {
        "schemaVersion": "aniforge-scene-v1",
        "title": display_title,
        "creatorCredit": "Created by Shafiul Alam",
        "language": story_analysis.get("language", "en"),
        "style": effective_style,
        "aspectRatio": aspect_ratio,
        "quality": quality,
        "width": width,
        "height": height,
        "fps": fps,
        "duration": round(duration, 3),
        "showTitleCard": duration >= 4.0,
        "showSubtitles": show_subtitles,
        "characters": characters,
        "scenes": scenes,
        "lipSync": audio_info.get("lipSync", {"fps": fps, "frames": []}),
    }


def _pick_sfx_hint(loc: str, weather: str, action: str, style: str, tod: str) -> list[str]:
    hints: list[str] = []
    if weather in ("rain", "storm"):
        hints.append("rain")
    if (style == "DARK_HORROR" and tod == "night") or loc in ("horror_house_ext", "horror_house_int", "forest_night", "graveyard_night", "bus_stop_night"):
        hints.append("wind_eerie")
        hints.append("drone_dark")
    elif loc == "classroom":
        hints.append("room_tone")
    elif loc in ("school_road", "park", "village_road"):
        hints.append("breeze_birds")
    if action in ("walk", "walk_slow", "run"):
        hints.append("footsteps")
    return hints
