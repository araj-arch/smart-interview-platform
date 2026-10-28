from fastapi import APIRouter, UploadFile, File
from ..services import resume_parser

router = APIRouter()


@router.post("/api/ai/parse-resume")
async def parse_resume(file: UploadFile = File(...)):
    try:
        data = await file.read()
        if not data:
            return {
                "success": False,
                "error": "EMPTY_FILE",
                "message": "The uploaded resume is empty.",
            }
        parsed = resume_parser.parse_resume_pdf(data)
        return {"success": True, "data": parsed}
    except Exception as err:
        print("Resume parsing failed:", err)
        return {
            "success": False,
            "error": "AI_PROCESSING_ERROR",
            "message": "AI analysis is temporarily unavailable",
        }
