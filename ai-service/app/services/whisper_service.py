"""Speech-to-text service using faster-whisper (runs locally, no API keys).

Model is loaded lazily on first call and cached in memory.
Uses int8 quantization for fast CPU inference.
"""

import os
import tempfile
import time

_model = None


def _get_model():
    global _model
    if _model is None:
        from faster_whisper import WhisperModel
        from ..config import WHISPER_MODEL_SIZE
        print(f"[whisper] Loading model '{WHISPER_MODEL_SIZE}' (CPU int8)...")
        t0 = time.time()
        _model = WhisperModel(WHISPER_MODEL_SIZE, device="cpu", compute_type="int8")
        print(f"[whisper] Model loaded in {time.time() - t0:.1f}s")
    return _model


async def transcribe_audio(audio_bytes: bytes, mime_type: str = "audio/webm") -> dict:
    """Transcribe audio bytes to text.

    Returns:
        {"transcript": str, "confidence": float, "language": str}
    """
    model = _get_model()

    ext_map = {
        "audio/webm": ".webm",
        "audio/ogg": ".ogg",
        "audio/wav": ".wav",
        "audio/mp3": ".mp3",
        "audio/mpeg": ".mp3",
    }
    ext = ext_map.get(mime_type, ".webm")

    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(suffix=ext, delete=False) as tmp:
            tmp.write(audio_bytes)
            tmp_path = tmp.name

        segments, info = model.transcribe(
            tmp_path,
            language="en",
            beam_size=5,
            vad_filter=True,
        )

        transcript_parts = []
        total_prob = 0.0
        segment_count = 0
        t0 = time.time()

        for segment in segments:
            transcript_parts.append(segment.text.strip())
            total_prob += segment.avg_logprob
            segment_count += 1

        transcript = " ".join(transcript_parts).strip()
        confidence = max(0.0, min(1.0, 1.0 + (total_prob / max(segment_count, 1)) / 2.0))

        print(f"[whisper] Transcribed in {time.time() - t0:.1f}s, {segment_count} segment(s), language={info.language} -> '{transcript}'")

        return {
            "transcript": transcript,
            "confidence": round(confidence, 3),
            "language": info.language,
        }
    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.unlink(tmp_path)
