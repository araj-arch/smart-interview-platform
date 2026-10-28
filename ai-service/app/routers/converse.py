import json
from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from ..services.conversation_service import converse, converse_stream_sentences

router = APIRouter()


class ConverseRequest(BaseModel):
    resume: str = ""
    conversationHistory: list[dict] = []
    currentQuestion: str
    candidateAnswer: str
    plannedQuestions: list[str] = []
    questionsAnswered: int = 0


FALLBACK_REACTIONS = [
    "Thank you for that answer.",
    "I appreciate your response.",
    "That's interesting, thank you.",
]

FALLBACK_QUESTIONS = [
    "Can you tell me about a challenging project you've worked on?",
    "How do you handle tight deadlines?",
    "Describe your experience with system design.",
    "How do you approach code reviews?",
    "Tell me about a time you disagreed with a teammate.",
]


@router.post("/api/ai/converse")
async def converse_endpoint(body: ConverseRequest):
    try:
        result = await converse(
            resume_text=body.resume,
            conversation_history=body.conversationHistory,
            current_question=body.currentQuestion,
            candidate_answer=body.candidateAnswer,
            planned_questions=body.plannedQuestions,
            questions_answered=body.questionsAnswered,
        )
        return {"success": True, **result}
    except Exception as err:
        print("Converse failed:", err)
        idx = body.questionsAnswered % len(FALLBACK_QUESTIONS)
        return {
            "success": False,
            "reaction": FALLBACK_REACTIONS[body.questionsAnswered % len(FALLBACK_REACTIONS)],
            "nextQuestion": FALLBACK_QUESTIONS[idx],
            "emotion": "neutral",
            "isFollowUp": False,
            "done": body.questionsAnswered >= 9,
        }


@router.post("/api/ai/converse-stream")
async def converse_stream_endpoint(body: ConverseRequest):
    """SSE endpoint that streams natural-language sentences for TTS.

    Events:
      data: {"type": "sentence", "text": "...", "index": 0}
      data: {"type": "done", "emotion": "...", "isFollowUp": false, "done": false, "nextQuestion": "..."}
      data: {"type": "error", "message": "..."}
    """
    async def event_generator():
        sentence_index = 0
        try:
            async for text in converse_stream_sentences(
                resume_text=body.resume,
                conversation_history=body.conversationHistory,
                current_question=body.currentQuestion,
                candidate_answer=body.candidateAnswer,
                planned_questions=body.plannedQuestions,
                questions_answered=body.questionsAnswered,
            ):
                # Check if this is the metadata JSON
                if text.startswith("{") and '"type": "metadata"' in text:
                    try:
                        meta = json.loads(text)
                        done_event = json.dumps({
                            "type": "done",
                            "emotion": meta.get("emotion", "neutral"),
                            "isFollowUp": meta.get("isFollowUp", False),
                            "done": meta.get("done", False),
                            "nextQuestion": "",  # already sent as sentence
                        })
                    except Exception:
                        done_event = json.dumps({
                            "type": "done",
                            "emotion": "neutral",
                            "isFollowUp": False,
                            "done": False,
                            "nextQuestion": "",
                        })
                    yield f"data: {done_event}\n\n"
                else:
                    event = json.dumps({
                        "type": "sentence",
                        "text": text,
                        "index": sentence_index,
                    })
                    yield f"data: {event}\n\n"
                    sentence_index += 1

        except Exception as err:
            print("Converse stream failed:", err)
            error = json.dumps({"type": "error", "message": str(err)})
            yield f"data: {error}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
