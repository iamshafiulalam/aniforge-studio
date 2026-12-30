"""Original Royalty-Free Procedural Ambient Bed & Spot SFX Audio Mixer.

Preserves the user's ORIGINAL voice completely untouched at full clarity while
blending subtle synthesized ambience & footsteps/wind/rain underneath (-24 dB to -18 dB).
"""
import wave
from pathlib import Path
from typing import Any
import numpy as np


def _read_wav_mono(path: Path, target_sr: int = 44100) -> np.ndarray:
    with wave.open(str(path), "rb") as w:
        sr = w.getframerate()
        ch = w.getnchannels()
        raw = w.readframes(w.getnframes())
    data = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    if ch > 1:
        data = data.reshape(-1, ch).mean(axis=1)
    if sr != target_sr and len(data) > 0:
        idx = np.linspace(0, len(data) - 1, int(len(data) * target_sr / sr))
        data = np.interp(idx, np.arange(len(data)), data).astype(np.float32)
    return data


def _synth_rain(n: int, sr: int, rng: np.random.Generator) -> np.ndarray:
    noise = rng.standard_normal(n).astype(np.float32)
    # Soft low-pass smoothing
    kernel = np.ones(9, dtype=np.float32) / 9.0
    rain = np.convolve(noise, kernel, mode="same")
    return rain * 0.055


def _synth_wind_eerie(n: int, sr: int, rng: np.random.Generator) -> np.ndarray:
    t = np.arange(n, dtype=np.float32) / sr
    noise = rng.standard_normal(n).astype(np.float32)
    kernel = np.ones(80, dtype=np.float32) / 80.0
    whoosh = np.convolve(noise, kernel, mode="same")
    mod = 0.5 + 0.5 * np.sin(2.0 * np.pi * 0.17 * t)
    # Subtle low suspense drone
    drone = 0.018 * np.sin(2.0 * np.pi * 55.0 * t) + 0.012 * np.sin(2.0 * np.pi * 82.4 * t)
    return whoosh * 0.14 * mod + drone


def _synth_footsteps(n: int, sr: int, rng: np.random.Generator, rate_hz: float = 1.9) -> np.ndarray:
    out = np.zeros(n, dtype=np.float32)
    step_gap = max(1, int(sr / rate_hz))
    thump_len = int(sr * 0.065)
    t_thump = np.arange(thump_len, dtype=np.float32) / sr
    env = np.exp(-t_thump * 52.0)
    thump = (np.sin(2.0 * np.pi * 92.0 * t_thump) * 0.65 + rng.standard_normal(thump_len).astype(np.float32) * 0.25) * env * 0.065
    for pos in range(int(sr * 0.3), n - thump_len, step_gap):
        out[pos : pos + thump_len] += thump
    return out


def _synth_soft_warm_pad(n: int, sr: int) -> np.ndarray:
    t = np.arange(n, dtype=np.float32) / sr
    env = 0.6 + 0.4 * np.sin(2.0 * np.pi * 0.12 * t)
    pad = (
        np.sin(2.0 * np.pi * 196.0 * t) * 0.45
        + np.sin(2.0 * np.pi * 246.94 * t) * 0.32
        + np.sin(2.0 * np.pi * 293.66 * t) * 0.28
    ) * env * 0.016
    return pad.astype(np.float32)


def mix_audio_track(
    voice_wav_path: str | Path,
    scene_package: dict[str, Any],
    out_mix_wav: str | Path,
    enable_sfx: bool = True,
) -> dict[str, Any]:
    """Mix original voice with subtle synthesized story-matched SFX & ducking."""
    sr = 44100
    voice = _read_wav_mono(Path(voice_wav_path), sr)
    n = len(voice)
    if n == 0:
        n = sr * 5
        voice = np.zeros(n, dtype=np.float32)

    if not enable_sfx:
        peak = max(float(np.max(np.abs(voice))), 1e-4)
        norm = voice * (0.92 / peak) if peak > 0.92 else voice
        pcm = np.clip(norm * 32767.0, -32768, 32767).astype(np.int16)
        stereo = np.column_stack([pcm, pcm])
        with wave.open(str(out_mix_wav), "wb") as w:
            w.setnchannels(2)
            w.setsampwidth(2)
            w.setframerate(sr)
            w.writeframes(stereo.tobytes())
        return {"mixed": False, "duration": round(n / sr, 3), "sfxUsed": []}

    rng = np.random.default_rng(42)
    bed = np.zeros(n, dtype=np.float32)
    sfx_used: set[str] = set()

    for sc in scene_package.get("scenes", []):
        s_i = max(0, int(sc["startTime"] * sr))
        e_i = min(n, int(sc["endTime"] * sr))
        seg_n = e_i - s_i
        if seg_n < sr // 10:
            continue
        hints = sc.get("sfxHint", [])
        seg_sfx = np.zeros(seg_n, dtype=np.float32)
        if "rain" in hints:
            seg_sfx += _synth_rain(seg_n, sr, rng)
            sfx_used.add("rain")
        if "wind_eerie" in hints or "drone_dark" in hints:
            seg_sfx += _synth_wind_eerie(seg_n, sr, rng)
            sfx_used.add("wind_eerie")
        if "footsteps" in hints:
            seg_sfx += _synth_footsteps(seg_n, sr, rng)
            sfx_used.add("footsteps")
        if not hints or "breeze_birds" in hints or "room_tone" in hints:
            seg_sfx += _synth_soft_warm_pad(seg_n, sr)
            sfx_used.add("ambient_pad")

        # Gentle fade in/out per scene to prevent clicks
        fade = min(int(sr * 0.25), seg_n // 4)
        if fade > 0:
            seg_sfx[:fade] *= np.linspace(0, 1, fade, dtype=np.float32)
            seg_sfx[-fade:] *= np.linspace(1, 0, fade, dtype=np.float32)
        bed[s_i:e_i] += seg_sfx

    # Duck ambience gently whenever voice is active
    win = int(sr * 0.05)
    v_abs = np.abs(voice)
    if n > win:
        env = np.convolve(v_abs, np.ones(win, dtype=np.float32) / win, mode="same")
        duck = np.where(env > 0.03, 0.45, 1.0).astype(np.float32)
        bed *= duck

    # Preserve original voice clearly on top
    mixed = voice + bed
    peak = float(np.max(np.abs(mixed)))
    if peak > 0.96:
        mixed = mixed * (0.96 / peak)

    pcm = np.clip(mixed * 32767.0, -32768, 32767).astype(np.int16)
    stereo = np.column_stack([pcm, pcm])
    with wave.open(str(out_mix_wav), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(stereo.tobytes())

    return {"mixed": True, "duration": round(n / sr, 3), "sfxUsed": sorted(sfx_used)}
