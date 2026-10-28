from fastapi import APIRouter
from ..models.schemas import GenerateFollowUpRequest
from ..services import follow_up_generator

router = APIRouter()


@router.post("/api/ai/generate-follow-up")
def generate_follow_up(req: GenerateFollowUpRequest):
    try:
        follow_up = follow_up_generator.generate_follow_up(
            req.question, req.answer, req.followUpCount
        )
        if follow_up:
            return {"success": True, "followUp": follow_up}
        return {"success": True, "followUp": None}
    except Exception as err:
        print("Follow-up generation failed:", err)
        return {"success": False, "followUp": None}
