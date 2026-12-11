"""Speech-to-text service using faster-whisper (runs locally, no API keys).

Model is loaded lazily on first call and cached in memory.
Uses int8 quantization for fast CPU inference.

Everything blocking (model load + transcription) runs in a worker thread with
``asyncio.to_thread`` so a slow transcription never freezes the FastAPI event
loop. Freezing the loop made health checks time out and made the app look like
"the AI service stopped responding".
"""

import asyncio
import os
import tempfile
import time

_model = None
_model_lock = None


def _get_model():
    global _model
    if _model is None:
        # Guard against two requests loading the model at the same time.
        global _model_lock
        if _model_lock is None:
            import threading

            _model_lock = threading.Lock()
        with _model_lock:
            if _model is None:
                from faster_whisper import WhisperModel
                from ..config import WHISPER_MODEL_SIZE

                print(f"[whisper] Loading model '{WHISPER_MODEL_SIZE}' (CPU int8)...")
                t0 = time.time()
                _model = WhisperModel(WHISPER_MODEL_SIZE, device="cpu", compute_type="int8")
                print(f"[whisper] Model loaded in {time.time() - t0:.1f}s")
    return _model


def _transcribe_file(path: str):
    """Blocking transcription; runs in a worker thread."""
    model = _get_model()
    segments, info = model.transcribe(
        path,
        language="en",
        beam_size=5,
        vad_filter=True,
    )

    transcript_parts = []
    total_prob = 0.0
    segment_count = 0
    t0 = time.time()

    # faster-whisper decodes lazily while iterating, so consume it here.
    for segment in segments:
        transcript_parts.append(segment.text.strip())
        total_prob += segment.avg_logprob
        segment_count += 1

    transcript = " ".join(transcript_parts).strip()
    confidence = max(0.0, min(1.0, 1.0 + (total_prob / max(segment_count, 1)) / 2.0))

    print(
        f"[whisper] Transcribed in {time.time() - t0:.1f}s, {segment_count} segment(s), "
        f"language={info.language} -> '{transcript}'"
    )

    return {
        "transcript": transcript,
        "confidence": round(confidence, 3),
        "language": info.language,
    }


async def transcribe_audio(audio_bytes: bytes, mime_type: str = "audio/webm") -> dict:
    """Transcribe audio bytes to text.

    Returns:
        {"transcript": str, "confidence": float, "language": str}
    """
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

        return await asyncio.to_thread(_transcribe_file, tmp_path)
    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.unlink(tmp_path)

