from fastapi import APIRouter
from ..models.schemas import EmotionRequest
from ..services import emotion_detector

router = APIRouter()


@router.post("/api/ai/emotion")
def emotion(req: EmotionRequest):
    try:
        return emotion_detector.analyze_frame(req.image)
    except Exception as err:
        print("Emotion endpoint failed:", err)
        return {
            "success": False,
            "emotion": "unknown",
            "message": "Emotion detection temporarily unavailable",
        }
