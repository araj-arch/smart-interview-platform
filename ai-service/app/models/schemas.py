from pydantic import BaseModel
from typing import List, Optional, Dict, Any


class ResumeData(BaseModel):
    name: str = "Not detected"
    email: str = "Not detected"
    phone: str = "Not detected"
    skills: List[str] = []
    education: List[Any] = []
    projects: List[Any] = []
    experience: List[Any] = []


class GenerateQuestionsRequest(BaseModel):
    resume: Optional[ResumeData] = None
    count: int = 10
    jobRole: Optional[str] = None


class AnalyzeAnswerRequest(BaseModel):
    question: str
    answer: str


class EmotionRequest(BaseModel):
    image: str


class GenerateFeedbackRequest(BaseModel):
    scores: Dict[str, float]
    emotionSummary: Optional[Dict[str, Any]] = None
    eyeContactSummary: Optional[Dict[str, Any]] = None
    answerCount: int = 0
    emptyAnswers: int = 0


class GenerateFollowUpRequest(BaseModel):
    question: str
    answer: str
    followUpCount: int = 0


class ExecuteCodeRequest(BaseModel):
    code: str
    language: str
    input: str = ""


class GenerateCodingQuestionsRequest(BaseModel):
    count: int = 3


class CheckCSResumeRequest(BaseModel):
    skills: List[str] = []
