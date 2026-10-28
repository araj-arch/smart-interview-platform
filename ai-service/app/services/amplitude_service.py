"""Amplitude-based lip-sync analysis.

Analyzes audio amplitude over time to drive mouth open/close on the avatar.
No API keys required — uses numpy + edge-tts audio.
"""

import io
import struct
import base64
import numpy as np


def analyze_amplitude(audio_b64: str, sample_rate: int = 24000, window_ms: int = 50) -> list[dict]:
    """Analyze audio amplitude for lip-sync.

    Args:
        audio_b64: Base64-encoded MP3 audio.
        sample_rate: Expected sample rate.
        window_ms: Analysis window size in milliseconds.

    Returns:
        List of {"time": float_ms, "amplitude": float_0_to_1}
    """
    try:
        import subprocess
        mp3_bytes = base64.b64decode(audio_b64)

        # Decode MP3 to raw PCM using ffmpeg if available, else approximate
        try:
            proc = subprocess.run(
                ["ffmpeg", "-i", "pipe:0", "-f", "s16le", "-acodec", "pcm_s16le",
                 "-ar", str(sample_rate), "-ac", "1", "pipe:1"],
                input=mp3_bytes, capture_output=True, timeout=10,
            )
            if proc.returncode == 0:
                pcm = proc.stdout
                samples = np.frombuffer(pcm, dtype=np.int16).astype(np.float32) / 32768.0
            else:
                return _approximate_amplitude(audio_b64, window_ms)
        except FileNotFoundError:
            return _approximate_amplitude(audio_b64, window_ms)

        window_samples = int(sample_rate * window_ms / 1000)
        if len(samples) < window_samples:
            return [{"time": 0.0, "amplitude": 0.0}]

        frames = []
        for i in range(0, len(samples) - window_samples, window_samples):
            window = samples[i:i + window_samples]
            rms = float(np.sqrt(np.mean(window ** 2)))
            amplitude = min(1.0, rms * 3.0)
            time_ms = (i / sample_rate) * 1000
            frames.append({"time": round(time_ms, 1), "amplitude": round(amplitude, 3)})

        return frames if frames else [{"time": 0.0, "amplitude": 0.0}]

    except Exception as e:
        print(f"Amplitude analysis failed: {e}")
        return [{"time": 0.0, "amplitude": 0.0}]


def _approximate_amplitude(audio_b64: str, window_ms: int) -> list[dict]:
    """Fallback: estimate amplitude from MP3 frame sizes (no ffmpeg needed)."""
    try:
        mp3_bytes = base64.b64decode(audio_b64)
        # Very rough: use byte density in windows as proxy for amplitude
        chunk_size = max(1024, len(mp3_bytes) // 50)
        frames = []
        for i in range(0, len(mp3_bytes), chunk_size):
            chunk = mp3_bytes[i:i + chunk_size]
            density = len([b for b in chunk if b > 30 and b < 225]) / max(len(chunk), 1)
            time_ms = (i / len(mp3_bytes)) * max(len(mp3_bytes) / 4000 * 1000, 1000)
            frames.append({"time": round(time_ms, 1), "amplitude": round(min(1.0, density * 1.5), 3)})
        return frames if frames else [{"time": 0.0, "amplitude": 0.0}]
    except Exception:
        return [{"time": 0.0, "amplitude": 0.0}]
