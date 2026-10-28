from fastapi import APIRouter
from ..models.schemas import GenerateFeedbackRequest
from ..services import feedback_generator

router = APIRouter()


@router.post("/api/ai/generate-feedback")
def generate_feedback(req: GenerateFeedbackRequest):
    try:
        payload = req.model_dump()
        result = feedback_generator.generate_feedback(payload)
        return {"success": True, **result}
    except Exception as err:
        print("Feedback generation failed:", err)
        return {
            "success": False,
            "error": "AI_PROCESSING_ERROR",
            "message": "AI analysis is temporarily unavailable",
        }
