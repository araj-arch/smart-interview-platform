"""Interview question generation based on the parsed resume.

Uses Groq API for AI-generated questions; falls back to a hand-written bank.
"""

import asyncio
import json
import random
from groq import Groq
from ..config import GROQ_API_KEY, GROQ_MODEL

QUESTION_BANK = {
    "hr": [
        "Tell me about yourself.",
        "What are your strengths?",
        "What is your greatest weakness and how do you manage it?",
        "Why should we hire you?",
        "Where do you see yourself in five years?",
        "Why do you want this job?",
        "Tell me about a time you faced a challenge and how you handled it.",
        "How do you handle working under pressure?",
        "Describe a situation where you worked in a team.",
        "What motivates you to do your best work?",
        "Tell me about a time you received constructive criticism.",
        "How do you prioritize your tasks when you have multiple deadlines?",
    ],
    "skill": {
        "python": "Explain the difference between a list and a tuple in Python. When would you use each?",
        "java": "Explain the difference between the == operator and the .equals() method in Java.",
        "javascript": "Explain the difference between let, const and var in JavaScript.",
        "typescript": "What are the benefits of using TypeScript over plain JavaScript?",
        "react": "Explain the difference between props and state in React.",
        "node": "How does the Node.js event loop work?",
        "node.js": "How does the Node.js event loop work?",
        "express": "What is middleware in Express.js and how is it used?",
        "mongodb": "Explain the difference between SQL and NoSQL databases and when MongoDB is a good choice.",
        "mysql": "What is the difference between an INNER JOIN and a LEFT JOIN in SQL?",
        "sql": "What is a primary key and what is an index in a database?",
        "django": "What is the difference between a Django project and a Django app?",
        "flask": "What is the role of WSGI in a Flask application?",
        "html": "What is the difference between block-level and inline elements in HTML?",
        "css": "Explain the difference between margin and padding in CSS.",
        "c": "What is the difference between a stack and a heap in C?",
        "c++": "What is the difference between a pointer and a reference in C++?",
        "c#": "What is the difference between an abstract class and an interface in C#?",
        "go": "What are goroutines and how do they differ from threads?",
        "rust": "How does Rust guarantee memory safety without a garbage collector?",
        "swift": "What is the difference between a struct and a class in Swift?",
        "kotlin": "What is the difference between a nullable and a non-null type in Kotlin?",
        "flutter": "What is the difference between a StatefulWidget and a StatelessWidget in Flutter?",
        "angular": "What is the difference between a component and a directive in Angular?",
        "vue": "What are Vue lifecycle hooks and why are they useful?",
        "redux": "What problem does Redux solve and how does it work?",
        "docker": "What is the difference between a Docker image and a Docker container?",
        "kubernetes": "What is a Kubernetes pod and how is it different from a container?",
        "aws": "Explain the difference between EC2 and Lambda in AWS.",
        "machine learning": "Explain the difference between supervised and unsupervised learning with examples.",
        "ml": "Explain the difference between supervised and unsupervised learning with examples.",
        "deep learning": "What is overfitting in deep learning and how can it be prevented?",
        "tensorflow": "What is a tensor in TensorFlow and how does a model training loop work?",
        "pytorch": "What is the difference between the training and evaluation modes in PyTorch?",
        "pandas": "How do you handle missing values in a pandas DataFrame?",
        "numpy": "What is vectorization in NumPy and why is it useful?",
        "data science": "What are the main steps in a typical data science project?",
        "rest api": "What are the key principles of REST API design?",
        "api": "What is an API and what are the common HTTP methods used?",
        "data structures": "What is the difference between a stack and a queue?",
        "dsa": "What is the time complexity of binary search and why?",
        "algorithms": "What is the time complexity of binary search and why?",
        "devops": "What is a CI/CD pipeline and why is it useful?",
        "microservices": "What are the advantages and challenges of a microservices architecture?",
        "agile": "What is the difference between Agile and Waterfall development?",
        "scrum": "What are the main roles in a Scrum team?",
    },
    "resume_templates": [
        'Explain the project "{name}". What problem did it solve and what was your role?',
        'Describe the technology stack used in "{name}" and why it was chosen.',
        'What was the biggest challenge you faced while building "{name}" and how did you solve it?',
        'Tell me about your education: {text}. What was most relevant to your current skills?',
        'Tell me about your experience: {text}. What did you learn from it?',
    ],
    "generic_technical": [
        "Explain a technical project you have worked on and the challenges you faced.",
        "How do you keep your technical skills up to date?",
        "Describe how you would approach debugging a complex issue.",
        "How do you decide which technology to use for a new project?",
    ],
}

SYSTEM_PROMPT = """You are an expert technical interviewer. Given the candidate's resume data and optionally a target job role, generate interview questions tailored to their skills, projects, education, and experience.

Return ONLY a valid JSON array of objects. No markdown fences, no preamble.
Each object must have:
{
  "text": "<the question>",
  "category": "<one of: HR, Technical, Resume Based>",
  "skill": "<relevant skill or null>"
}

Rules:
- Generate exactly the requested number of questions.
- Categories MUST be distributed as: ~40% Technical, ~30% Resume Based, ~30% HR.
- For Resume Based questions, you MUST reference specific projects, education, or experience from the resume. Use the format: "Tell me about the project X" or "Describe your experience at Y".
- Technical questions should test their knowledge of listed skills.
- HR questions should be behavioral (tell me about a time...).
- Mix difficulty levels (easy, medium, hard).
- Never reveal you are an AI. Act as a human interviewer.
- If a target job role is provided, tailor ALL questions to assess fit for that specific role. Emphasize skills, experiences, and competencies relevant to the role. Include questions about how the candidate's background maps to the role requirements."""

SYSTEM_PROMPT_JOB_ROLE = """You are an expert technical interviewer. Given the candidate's resume data and a target job role, generate interview questions that assess the candidate's fit for the specific role.

Return ONLY a valid JSON array of objects. No markdown fences, no preamble.
Each object must have:
{
  "text": "<the question>",
  "category": "<one of: HR, Technical, Resume Based>",
  "skill": "<relevant skill or null>"
}

Rules:
- Generate exactly the requested number of questions.
- Categories MUST be distributed as: ~40% Technical, ~30% Resume Based, ~30% HR.
- ALL questions must be relevant to the target job role.
- Technical questions should test skills directly required by the role.
- Resume Based questions should explore how the candidate's past experience applies to the target role.
- HR questions should assess behavioral traits important for the role.
- Mix difficulty levels (easy, medium, hard).
- Never reveal you are an AI. Act as a human interviewer."""


def _find_skill_question(skill: str):
    key = str(skill).strip().lower()
    bank = QUESTION_BANK["skill"]
    if key in bank:
        return bank[key]
    for k, v in bank.items():
        if k in key or key in k:
            return v
    return None


async def generate_questions_groq(resume: dict, count: int = 10, job_role: str | None = None) -> list[dict] | None:
    """Use Groq to generate tailored questions from resume. Returns None on failure."""
    if not GROQ_API_KEY:
        return None

    try:
        client = Groq(api_key=GROQ_API_KEY)

        resume_summary = json.dumps({
            "name": resume.get("name", ""),
            "skills": resume.get("skills", []),
            "projects": resume.get("projects", []),
            "education": resume.get("education", []),
            "experience": resume.get("experience", []),
        }, indent=2)[:3000]

        if job_role:
            system_prompt = SYSTEM_PROMPT_JOB_ROLE
            user_prompt = f"""CANDIDATE RESUME:
{resume_summary}

TARGET JOB ROLE: {job_role}

Generate exactly {count} interview questions that assess this candidate's fit for the target role.
Return ONLY a valid JSON array. No markdown fences, no extra text."""
        else:
            system_prompt = SYSTEM_PROMPT
            user_prompt = f"""CANDIDATE RESUME:
{resume_summary}

Generate exactly {count} interview questions tailored to this candidate.
Return ONLY a valid JSON array. No markdown fences, no extra text."""

        response = await asyncio.to_thread(
            client.chat.completions.create,
            model=GROQ_MODEL,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            temperature=0.5,
            max_tokens=2048,
        )

        raw = response.choices[0].message.content or ""
        # Strip markdown fences if present
        cleaned = raw.replace("```json", "").replace("```", "").strip()
        start = cleaned.find("[")
        end = cleaned.rfind("]") + 1
        if start == -1 or end == 0:
            return None

        questions = json.loads(cleaned[start:end])
        valid_categories = {"HR", "Technical", "Resume Based"}
        result = []
        for q in questions:
            if not isinstance(q, dict) or "text" not in q:
                continue
            cat = q.get("category", "Technical")
            if cat not in valid_categories:
                cat = "Technical"
            skill = q.get("skill")
            if isinstance(skill, list):
                skill = skill[0] if skill else None
            if isinstance(skill, str) and skill.lower() in ("none", "null", ""):
                skill = None
            result.append({
                "text": q["text"],
                "category": cat,
                "skill": skill,
            })
        return result if len(result) >= 3 else None

    except Exception as e:
        print(f"Groq question generation failed: {e}")
        return None


def _generate_fallback(resume: dict, count: int) -> list[dict]:
    """Hand-written bank fallback."""
    rng = random.Random(42)
    questions = []
    used = set()

    resume = resume or {}
    skills = [s for s in (resume.get("skills") or []) if str(s).lower() != "not detected"]
    projects = [p for p in (resume.get("projects") or []) if str(p).lower() != "not detected"]
    education = [e for e in (resume.get("education") or []) if str(e).lower() != "not detected"]
    experience = [e for e in (resume.get("experience") or []) if str(e).lower() != "not detected"]

    # Technical from skills (~40%)
    tech_questions = []
    for skill in skills:
        q = _find_skill_question(skill)
        if q and q not in used:
            tech_questions.append({"text": q, "category": "Technical", "skill": str(skill)})
            used.add(q)
    for q in QUESTION_BANK["generic_technical"]:
        if len(tech_questions) < int(count * 0.4):
            tech_questions.append({"text": q, "category": "Technical", "skill": None})

    # Resume based (~30%)
    resume_questions = []
    for project in projects:
        text = str(project)[:120]
        for tpl in QUESTION_BANK["resume_templates"][:2]:
            q = tpl.format(name=text, text=text)
            if q not in used:
                resume_questions.append({"text": q, "category": "Resume Based", "skill": None})
                used.add(q)
    for edu in education[:3]:
        q = QUESTION_BANK["resume_templates"][3].format(text=str(edu)[:120], name="")
        if q not in used:
            resume_questions.append({"text": q, "category": "Resume Based", "skill": None})
            used.add(q)
    for exp in experience[:3]:
        q = QUESTION_BANK["resume_templates"][4].format(text=str(exp)[:120], name="")
        if q not in used:
            resume_questions.append({"text": q, "category": "Resume Based", "skill": None})
            used.add(q)

    # HR (~30%)
    hr_questions = []
    hr_pool = QUESTION_BANK["hr"][:]
    rng.shuffle(hr_pool)
    for q in hr_pool:
        if q not in used:
            hr_questions.append({"text": q, "category": "HR", "skill": None})
            used.add(q)

    # Assemble
    tech_n = max(2, min(len(tech_questions), int(round(count * 0.4))))
    resume_n = max(1, min(len(resume_questions), int(round(count * 0.3))))
    hr_n = max(1, min(len(hr_questions), count - tech_n - resume_n))

    picked = tech_questions[:tech_n] + resume_questions[:resume_n] + hr_questions[:hr_n]
    if len(picked) < count:
        extra = tech_questions[tech_n:] + resume_questions[resume_n:] + hr_questions[hr_n:]
        for q in extra:
            if len(picked) >= count:
                break
            picked.append(q)
    if len(picked) > count:
        picked = picked[:count]

    return picked


async def generate_questions(resume: dict, count: int = 10, job_role: str | None = None) -> list[dict]:
    """Generate interview questions — Groq first, fallback to bank."""
    count = max(5, min(int(count), 20))

    groq_result = await generate_questions_groq(resume, count, job_role=job_role)
    if groq_result:
        return groq_result[:count]

    return _generate_fallback(resume, count)
