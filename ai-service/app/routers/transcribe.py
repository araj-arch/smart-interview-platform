from fastapi import APIRouter, UploadFile, File
from ..services.whisper_service import transcribe_audio

router = APIRouter()


@router.post("/api/ai/transcribe")
async def transcribe(file: UploadFile = File(...)):
    audio_bytes = await file.read()
    print(f"[STAGE 2->3] Received upload: field=file name={file.filename} type={file.content_type} size={len(audio_bytes)} bytes")

    if not audio_bytes or len(audio_bytes) < 100:
        print("[STAGE 3] ERROR: audio too short/empty")
        return {
            "success": False,
            "error": "EMPTY_AUDIO",
            "message": "Audio file is too short or empty.",
        }

    mime_type = file.content_type or "audio/webm"
    try:
        result = await transcribe_audio(audio_bytes, mime_type)

        transcript = (result.get("transcript") or "").strip()

        # Guard against silent audio producing a hallucinated transcription
        if not transcript:
            print("[STAGE 3] ERROR: no speech detected (silent audio)")
            return {
                "success": False,
                "error": "SILENT_AUDIO",
                "message": "No speech detected in the audio. Please speak and try again.",
            }

        print(f"[STAGE 3->4] Transcription OK: raw result = {result}")
        return {
            "success": True,
            "transcript": transcript,
            "text": transcript,
            "confidence": result["confidence"],
            "language": result["language"],
        }
    except Exception as err:
        print(f"[STAGE 3] Whisper ERROR: {err!r}")
        return {
            "success": False,
            "error": "STT_FAILED",
            "message": "Speech recognition is temporarily unavailable.",
        }
