import base64
from fastapi import APIRouter
from pydantic import BaseModel
from ..services.tts_service import generate_speech
from ..services.amplitude_service import analyze_amplitude

router = APIRouter()


class SpeakRequest(BaseModel):
    text: str
    voice: str = "en-US-AvaNeural"
    emotion: str = "neutral"


class AmplitudeRequest(BaseModel):
    audio: str  # base64-encoded audio


@router.post("/api/ai/speak")
async def speak(body: SpeakRequest):
    try:
        if not body.text or len(body.text.strip()) == 0:
            return {"success": False, "error": "EMPTY_TEXT", "message": "Text is required."}

        result = await generate_speech(body.text, body.voice, body.emotion)

        audio_b64 = base64.b64encode(result["audio_bytes"]).decode("ascii")

        # Generate amplitude data for lip-sync
        amplitude = analyze_amplitude(audio_b64)

        return {
            "success": True,
            "audio": audio_b64,
            "audioFormat": "audio/mpeg",
            "visemes": result["visemes"],
            "durationMs": result["duration_ms"],
            "amplitude": amplitude,
        }
    except Exception as err:
        print("TTS generation failed:", err)
        return {
            "success": False,
            "error": "TTS_FAILED",
            "message": "Text-to-speech is temporarily unavailable.",
            "fallback": True,
        }


@router.post("/api/ai/analyze-amplitude")
async def analyze_audio_amplitude(body: AmplitudeRequest):
    """Analyze amplitude of provided audio for lip-sync."""
    try:
        amplitude = analyze_amplitude(body.audio)
        return {"success": True, "amplitude": amplitude}
    except Exception as err:
        print("Amplitude analysis failed:", err)
        return {"success": False, "amplitude": []}
