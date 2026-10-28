from fastapi import APIRouter
from ..models.schemas import (
    ExecuteCodeRequest,
    GenerateCodingQuestionsRequest,
    CheckCSResumeRequest,
)
from ..services import code_executor, coding_questions

router = APIRouter()


@router.post("/api/ai/execute-code")
def execute_code(req: ExecuteCodeRequest):
    try:
        result = code_executor.execute_code(req.code, req.language, req.input)
        return {"success": True, **result}
    except Exception as err:
        print("Code execution failed:", err)
        return {
            "success": False,
            "output": "",
            "error": "Code execution is temporarily unavailable.",
            "passed": False,
        }


@router.post("/api/ai/generate-coding-questions")
def generate_coding_questions(req: GenerateCodingQuestionsRequest):
    try:
        questions = coding_questions.get_coding_questions(req.count)
        return {"success": True, "questions": questions}
    except Exception as err:
        print("Coding question generation failed:", err)
        return {"success": False, "questions": []}


@router.post("/api/ai/check-cs-resume")
def check_cs_resume(req: CheckCSResumeRequest):
    is_cs = coding_questions.is_cs_resume(req.skills)
    return {"success": True, "isCSResume": is_cs}
