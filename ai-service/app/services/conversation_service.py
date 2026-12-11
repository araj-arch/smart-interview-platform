"""Conversational interview reasoning using Groq API (fast streaming).

Falls back to Ollama if Groq is unavailable.
"""

import asyncio
import json
import re
from groq import Groq, AsyncGroq
from ..config import GROQ_API_KEY, GROQ_MODEL, OLLAMA_URL, OLLAMA_MODEL
import httpx

SYSTEM_PROMPT = """You are a professional, friendly technical interviewer conducting a live interview. You are evaluating a candidate based on their resume and answers.

Given the conversation context below, perform these tasks:
1. React BRIEFLY to the candidate's last answer (1-2 sentences, positive/constructive tone).
2. Decide the next question to ask.
3. Determine the emotion your reaction conveys.
4. Decide if this should be a follow-up to the current topic or a new question.

Return ONLY a valid JSON object (no markdown fences, no preamble):
{
  "reaction": "<1-2 sentence reaction to their answer>",
  "nextQuestion": "<your next interview question>",
  "emotion": "<one of: neutral, encouraging, impressed, thoughtful, concerned, happy>",
  "isFollowUp": <true|false>,
  "done": <true|false>
}

Rules:
- If the candidate gave a great answer, give brief praise then move to a new topic.
- If the answer was incomplete or unclear, ask a follow-up to dig deeper.
- Maximum 2 follow-ups on the same topic before moving on.
- If all planned topics are covered, set "done": true.
- Questions should be behavioral or technical based on resume skills.
- Keep reactions concise and professional.
- The "emotion" is the emotion YOUR reaction conveys to the candidate.
- Never reveal you are an AI. Act as a human interviewer."""


def _build_prompt(
    resume_text: str,
    conversation_history: list[dict],
    current_question: str,
    candidate_answer: str,
    planned_questions: list[str],
    questions_answered: int,
) -> str:
    resume_summary = resume_text[:2000] if resume_text else "No resume provided."
    history_str = ""
    recent = conversation_history[-10:] if len(conversation_history) > 10 else conversation_history
    for turn in recent:
        role = turn.get("role", "unknown")
        text = turn.get("text", turn.get("content", ""))
        history_str += f"{role}: {text}\n"
    remaining = planned_questions[questions_answered:] if questions_answered < len(planned_questions) else []
    remaining_str = "\n".join(f"  - {q}" for q in remaining[:5]) if remaining else "  (generate appropriate questions based on resume)"
    return f"""RESUME SUMMARY:
{resume_summary}

CONVERSATION SO FAR:
{history_str if history_str else "(start of interview)"}

CURRENT QUESTION: {current_question}
CANDIDATE'S ANSWER: {candidate_answer}

REMAINING PLANNED TOPICS:
{remaining_str}

QUESTIONS ANSWERED SO FAR: {questions_answered}

Generate your reaction, next question, and metadata as specified."""


def _parse_json_response(raw: str) -> dict:
    cleaned = raw.replace("```json", "").replace("```", "").strip()
    start = cleaned.find("{")
    end = cleaned.rfind("}") + 1
    if start == -1 or end == 0:
        raise ValueError("No JSON found in LLM response")
    parsed = json.loads(cleaned[start:end])
    valid_emotions = {"neutral", "encouraging", "impressed", "thoughtful", "concerned", "happy"}
    emotion = parsed.get("emotion", "neutral")
    if emotion not in valid_emotions:
        emotion = "neutral"
    return {
        "reaction": parsed.get("reaction", "Thank you for that answer."),
        "nextQuestion": parsed.get("nextQuestion", "Can you tell me more about your experience?"),
        "emotion": emotion,
        "isFollowUp": bool(parsed.get("isFollowUp", False)),
        "done": bool(parsed.get("done", False)),
    }


async def converse(
    resume_text: str,
    conversation_history: list[dict],
    current_question: str,
    candidate_answer: str,
    planned_questions: list[str],
    questions_answered: int,
) -> dict:
    """Non-streaming converse using Groq (fast) with Ollama fallback."""
    user_prompt = _build_prompt(
        resume_text, conversation_history, current_question,
        candidate_answer, planned_questions, questions_answered,
    )

    if GROQ_API_KEY:
        try:
            client = Groq(api_key=GROQ_API_KEY)
            # Run the blocking SDK call off the event loop.
            response = await asyncio.to_thread(
                client.chat.completions.create,
                model=GROQ_MODEL,
                messages=[
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": user_prompt},
                ],
                temperature=0.4,
                max_tokens=512,
            )
            raw = response.choices[0].message.content or ""
            return _parse_json_response(raw)
        except Exception as e:
            print(f"Groq failed, falling back to Ollama: {e}")

    return await _converse_ollama(user_prompt)


async def converse_stream(
    resume_text: str,
    conversation_history: list[dict],
    current_question: str,
    candidate_answer: str,
    planned_questions: list[str],
    questions_answered: int,
):
    """Streaming converse using Groq. Yields token strings."""
    user_prompt = _build_prompt(
        resume_text, conversation_history, current_question,
        candidate_answer, planned_questions, questions_answered,
    )

    if GROQ_API_KEY:
        # AsyncGroq streams natively, so the event loop stays responsive while
        # the interviewer's next line is generated.
        client = AsyncGroq(api_key=GROQ_API_KEY)
        stream = await client.chat.completions.create(
            model=GROQ_MODEL,
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": user_prompt},
            ],
            temperature=0.4,
            max_tokens=512,
            stream=True,
        )
        async for chunk in stream:
            if chunk.choices and chunk.choices[0].delta and chunk.choices[0].delta.content:
                yield chunk.choices[0].delta.content
    else:
        result = await _converse_ollama(user_prompt)
        yield json.dumps(result)


async def _converse_ollama(user_prompt: str) -> dict:
    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.post(
            OLLAMA_URL,
            json={
                "model": OLLAMA_MODEL,
                "prompt": user_prompt,
                "system": SYSTEM_PROMPT,
                "stream": False,
                "options": {"temperature": 0.4, "num_predict": 512},
            },
        )
        resp.raise_for_status()
        data = resp.json()
    raw = data.get("response", "")
    return _parse_json_response(raw)


async def converse_stream_sentences(
    resume_text: str,
    conversation_history: list[dict],
    current_question: str,
    candidate_answer: str,
    planned_questions: list[str],
    questions_answered: int,
):
    """Stream LLM JSON, then yield individual sentences for TTS.

    Collects the full JSON first, then streams the reaction
    and next question as separate sentences.
    """
    full_response = ""
    async for token in converse_stream(
        resume_text, conversation_history, current_question,
        candidate_answer, planned_questions, questions_answered,
    ):
        full_response += token

    try:
        result = _parse_json_response(full_response)
    except Exception:
        result = {
            "reaction": "Thank you for that answer.",
            "nextQuestion": "Can you tell me more?",
            "emotion": "neutral",
            "isFollowUp": False,
            "done": False,
        }

    # Yield reaction as first sentence(s)
    reaction = result.get("reaction", "").strip()
    if reaction:
        # Split reaction into individual sentences
        parts = re.split(r'(?<=[.!?])\s+', reaction)
        for part in parts:
            if part.strip():
                yield part.strip()

    # Yield next question as second sentence (unless done)
    if not result.get("done", False):
        next_q = result.get("nextQuestion", "").strip()
        if next_q:
            yield next_q

    # Yield a final metadata signal
    yield json.dumps({
        "type": "metadata",
        "emotion": result.get("emotion", "neutral"),
        "isFollowUp": result.get("isFollowUp", False),
        "done": result.get("done", False),
    })
