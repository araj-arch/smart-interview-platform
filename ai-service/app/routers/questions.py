from fastapi import APIRouter
from ..models.schemas import GenerateQuestionsRequest
from ..services.question_generator import generate_questions

router = APIRouter()


@router.post("/api/ai/generate-questions")
async def generate_questions_endpoint(req: GenerateQuestionsRequest):
    try:
        resume = req.resume.model_dump() if req.resume else None
        questions = await generate_questions(resume, req.count, job_role=req.jobRole)
        return {"success": True, "questions": questions}
    except Exception as err:
        print("Question generation failed:", err)
        return {
            "success": False,
            "error": "AI_PROCESSING_ERROR",
            "message": "AI analysis is temporarily unavailable",
        }
