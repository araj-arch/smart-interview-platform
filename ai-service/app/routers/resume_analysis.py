from fastapi import APIRouter
from pydantic import BaseModel
from typing import Optional
from ..services.resume_analyzer import analyze_resume

router = APIRouter()


class AnalyzeRequest(BaseModel):
    resumeText: str
    jdText: Optional[str] = None


@router.post("/api/ai/analyze-resume")
async def analyze_resume_endpoint(body: AnalyzeRequest):
    try:
        if not body.resumeText or len(body.resumeText.strip()) < 50:
            return {
                "success": False,
                "error": "INSUFFICIENT_TEXT",
                "message": "Resume text is too short for meaningful analysis.",
            }
        result = await analyze_resume(body.resumeText, body.jdText)
        return {"success": True, "data": result}
    except Exception as err:
        print("Resume analysis failed:", err)
        return {
            "success": False,
            "error": "ANALYSIS_FAILED",
            "message": "Resume analysis temporarily unavailable. Please try again later.",
        }
