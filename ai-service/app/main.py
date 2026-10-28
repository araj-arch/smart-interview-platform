from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .routers import health, resume, questions, analysis, emotion, feedback, follow_up, compiler, resume_analysis, extract, speak, transcribe, converse

app = FastAPI(
    title="Smart Interview AI Service",
    description="Resume parsing, question generation, answer analysis, emotion detection, follow-up questions and code execution.",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(resume.router)
app.include_router(questions.router)
app.include_router(analysis.router)
app.include_router(emotion.router)
app.include_router(feedback.router)
app.include_router(follow_up.router)
app.include_router(compiler.router)
app.include_router(resume_analysis.router)
app.include_router(extract.router)
app.include_router(speak.router)
app.include_router(transcribe.router)
app.include_router(converse.router)


@app.get("/")
def root():
    return {"success": True, "message": "Smart Interview AI service"}
