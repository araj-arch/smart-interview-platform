"""AI-powered resume information extraction using Groq (fast).

Falls back to Ollama if Groq is unavailable.
Extracts structured data (name, email, phone, skills, education, experience, projects)
from raw resume text using an LLM.
"""

import json
from groq import Groq
from ..config import GROQ_API_KEY, GROQ_MODEL, OLLAMA_URL, OLLAMA_MODEL
import httpx

SYSTEM_PROMPT = """You are an expert resume parser. Given raw text extracted from a resume PDF, extract structured information and return ONLY a valid JSON object (no markdown fences, no preamble) with this exact structure:

{
  "name": "<full name of the person>",
  "email": "<email address or empty string if not found>",
  "phone": "<phone number or empty string if not found>",
  "skills": ["<technical skill 1>", "<technical skill 2>", "..."],
  "education": ["<degree and institution line 1>", "..."],
  "projects": ["<project name + brief description 1>", "..."],
  "experience": ["<job title + company + duration + brief description 1>", "..."]
}

CRITICAL RULES:
- EVERY item in skills, education, projects, and experience MUST be a plain string, NEVER an object or dictionary.
- For experience, concatenate job title, company, duration into a single string like: "Software Developer Intern at Google (Jun 2024-Aug 2024) - description"
- For projects, concatenate project name and description into a single string like: "Portfolio Website - Built a responsive portfolio using React"
- Return empty arrays [] if a section is not found.
- Do NOT invent information not in the resume.
- Keep each array to a maximum of 8 items.
- DO NOT repeat items."""


def _parse_response(raw: str) -> dict:
    cleaned = raw.replace("```json", "").replace("```", "").strip()
    start = cleaned.find("{")
    end = cleaned.rfind("}") + 1
    if start == -1 or end <= start:
        raise ValueError("No JSON found in LLM response")
    json_str = cleaned[start:end]
    try:
        result = json.loads(json_str)
    except json.JSONDecodeError:
        for suffix in ["}", "]}", "}}", "]}"] :
            try:
                result = json.loads(json_str + suffix)
                break
            except json.JSONDecodeError:
                continue
        else:
            raise ValueError("Malformed JSON in LLM response")

    for field in ("skills", "education", "projects", "experience"):
        if field in result and isinstance(result[field], list):
            result[field] = [_item_to_str(item) for item in result[field] if item]
    return result


def _item_to_str(item) -> str:
    if isinstance(item, str):
        return item
    if isinstance(item, dict):
        parts = []
        for key in ("title", "job title", "name", "degree"):
            if key in item:
                parts.append(str(item[key]))
                break
        for key in ("company", "institution", "school"):
            if key in item:
                parts.append(str(item[key]))
                break
        for key in ("duration", "year", "period", "dates"):
            if key in item:
                parts.append(str(item[key]))
                break
        for key in ("description", "summary", "details"):
            if key in item:
                parts.append(str(item[key]))
                break
        if not parts:
            return ", ".join(f"{k}: {v}" for k, v in item.items())
        return " - ".join(parts) if len(parts) > 1 else parts[0]
    return str(item)


async def extract_resume_data(raw_text: str) -> dict:
    """Extract structured resume data -- Groq first, fallback to Ollama."""
    if GROQ_API_KEY:
        try:
            client = Groq(api_key=GROQ_API_KEY)
            response = client.chat.completions.create(
                model=GROQ_MODEL,
                messages=[
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": f"Extract structured information from this resume text:\n\n{raw_text[:4000]}"},
                ],
                temperature=0.1,
                max_tokens=1500,
            )
            raw = response.choices[0].message.content or ""
            return _parse_response(raw)
        except Exception as e:
            print(f"Groq resume extraction failed, falling back to Ollama: {e}")

    return await _extract_resume_ollama(raw_text)


async def _extract_resume_ollama(raw_text: str) -> dict:
    user_prompt = f"Extract structured information from this resume text:\n\n{raw_text}"
    async with httpx.AsyncClient(timeout=180.0) as client:
        resp = await client.post(
            OLLAMA_URL,
            json={
                "model": OLLAMA_MODEL,
                "prompt": user_prompt,
                "system": SYSTEM_PROMPT,
                "stream": False,
                "options": {"temperature": 0.1, "num_predict": 1500},
            },
        )
        resp.raise_for_status()
        data = resp.json()
    raw = data.get("response", "")
    return _parse_response(raw)
