from fastapi import APIRouter, UploadFile, File
from pydantic import BaseModel
from ..services.resume_extractor import extract_resume_data
from ..services.resume_parser import extract_text_from_pdf

router = APIRouter()


class ExtractTextRequest(BaseModel):
    rawText: str


@router.post("/api/ai/extract-resume")
async def extract_from_text(body: ExtractTextRequest):
    """Extract structured data from raw resume text using AI."""
    try:
        if not body.rawText or len(body.rawText.strip()) < 30:
            return {
                "success": False,
                "error": "INSUFFICIENT_TEXT",
                "message": "Resume text is too short for extraction.",
            }
        result = await extract_resume_data(body.rawText)
        return {"success": True, "data": result}
    except Exception as err:
        print("AI extraction failed:", err)
        return {
            "success": False,
            "error": "EXTRACTION_FAILED",
            "message": "AI extraction temporarily unavailable.",
        }


@router.post("/api/ai/extract-resume-file")
async def extract_from_file(file: UploadFile = File(...)):
    """Extract text from PDF then use AI to extract structured data."""
    try:
        data = await file.read()
        if not data:
            return {
                "success": False,
                "error": "EMPTY_FILE",
                "message": "The uploaded resume is empty.",
            }
        raw_text = extract_text_from_pdf(data)
        if not raw_text or len(raw_text.strip()) < 30:
            return {
                "success": False,
                "error": "NO_TEXT",
                "message": "Could not extract text from the resume PDF.",
            }
        result = await extract_resume_data(raw_text)
        return {"success": True, "data": result}
    except Exception as err:
        print("AI file extraction failed:", err)
        return {
            "success": False,
            "error": "EXTRACTION_FAILED",
            "message": "AI extraction temporarily unavailable.",
        }
