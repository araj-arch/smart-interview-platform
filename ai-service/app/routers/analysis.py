from fastapi import APIRouter
from pydantic import BaseModel
from ..services.answer_analyzer import analyze_answer

router = APIRouter()


class AnswerRequest(BaseModel):
    question: str
    answer: str


@router.post("/api/ai/analyze-answer")
def analyze_answer_endpoint(body: AnswerRequest):
    try:
        result = analyze_answer(body.question, body.answer)
        return {"success": True, **result}
    except Exception as e:
        return {"success": False, "error": str(e), "message": "Answer analysis failed"}
