"""LLM-powered ATS resume analysis using Groq (fast), with Ollama fallback."""

import asyncio
import json
import re
from groq import Groq
from ..config import GROQ_API_KEY, GROQ_MODEL, OLLAMA_URL, OLLAMA_MODEL
import httpx

SYSTEM_PROMPT = """You are a STRICT ATS resume analyst. Most resumes score 30-60. Only exceptional resumes score above 70. Be harsh and critical.

Score conservatively. Penalize heavily for: no quantified achievements, missing summary, weak verbs, generic content, missing keywords, no links, too long/short.

Analyze the resume and return ONLY a valid JSON object (no markdown fences, no preamble) with this exact structure:

{
  "overall_score": <integer 0-100, most resumes should be 30-55>,
  "category_scores": {
    "keyword_match": <0-100>,
    "content_quality": <0-100>,
    "structure_format": <0-100>,
    "readability": <0-100>
  },
  "summary": "<2-3 sentence overall assessment>",
  "strengths": ["<specific strength 1>", "<strength 2>", "..."],
  "weaknesses": ["<specific weakness 1>", "<weakness 2>", "..."],
  "missing_keywords": ["<keyword1>", "<keyword2>", "..."],
  "matched_keywords": ["<keyword1>", "<keyword2>", "..."],
  "redundant_phrases": [
    {"phrase": "<repeated word>", "count": <int>, "suggestion": "<alternative>"}
  ],
  "bullet_rewrites": [
    {"original": "<original bullet>", "issue": "<what's weak>", "improved_versions": ["<rewrite>"]}
  ],
  "section_feedback": {
    "summary_section": "<feedback>",
    "experience_section": "<feedback>",
    "skills_section": "<feedback>",
    "education_section": "<feedback>",
    "missing_sections": ["<section name if missing>"]
  },
  "quick_wins": ["<specific fix>"],
  "long_term_improvements": ["<bigger change>"],
  "grammar_issues": [
    {"location": "<where>", "issue": "<problem>"}
  ],
  "ats_parse_warnings": ["<warning>"]
}

Be brutally honest. Find every flaw. Max 5 items per array."""


async def analyze_resume(resume_text: str, jd_text: str | None = None) -> dict:
    jd_block = ""
    if jd_text:
        jd_block = f'\n\nTarget job description:\n"""\n{jd_text}\n"""'
    else:
        jd_block = "\n\nInfer the target role from the resume content."

    user_prompt = f'Resume:\n"""\n{resume_text}\n"""\n{jd_block}\n\nReturn the JSON.'

    raw = None
    if GROQ_API_KEY:
        try:
            client = Groq(api_key=GROQ_API_KEY)
            response = await asyncio.to_thread(
                client.chat.completions.create,
                model=GROQ_MODEL,
                messages=[
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": user_prompt},
                ],
                temperature=0.3,
                max_tokens=4096,
            )
            raw = response.choices[0].message.content or ""
        except Exception as e:
            print(f"Groq resume analysis failed, falling back to Ollama: {e}")

    if not raw:
        async with httpx.AsyncClient(timeout=180.0) as hc:
            resp = await hc.post(
                OLLAMA_URL,
                json={
                    "model": OLLAMA_MODEL,
                    "prompt": user_prompt,
                    "system": SYSTEM_PROMPT,
                    "stream": False,
                    "options": {"temperature": 0.3, "num_predict": 2048},
                },
            )
            resp.raise_for_status()
            raw = resp.json().get("response", "")

    result = _parse_json(raw)
    return _enhance(result, resume_text)


def _parse_json(raw: str) -> dict:
    cleaned = raw.replace("```json", "").replace("```", "").strip()
    start = cleaned.find("{")
    end = cleaned.rfind("}") + 1
    if start == -1 or end == 0:
        raise ValueError("No JSON found in LLM response")
    json_str = cleaned[start:end]
    try:
        return json.loads(json_str)
    except json.JSONDecodeError:
        pass
    # Try to fix truncated JSON by removing trailing incomplete entries
    for i in range(len(json_str) - 1, -1, -1):
        if json_str[i] in ('}', ']'):
            candidate = json_str[:i+1]
            # Balance open brackets
            opens = candidate.count('{') - candidate.count('}')
            opens_arr = candidate.count('[') - candidate.count(']')
            candidate += ']' * max(0, opens_arr) + '}' * max(0, opens)
            try:
                return json.loads(candidate)
            except json.JSONDecodeError:
                continue
    raise ValueError("Malformed JSON from LLM")


def _enhance(d: dict, resume_text: str) -> dict:
    d.setdefault("overall_score", 50)
    cs = d.setdefault("category_scores", {})
    for k in ("keyword_match", "content_quality", "structure_format", "readability"):
        cs.setdefault(k, 50)
    d.setdefault("summary", "")
    d.setdefault("strengths", [])
    d.setdefault("weaknesses", [])
    d.setdefault("missing_keywords", [])
    d.setdefault("matched_keywords", [])

    rp = d.get("redundant_phrases", [])
    d["redundant_phrases"] = [
        r if isinstance(r, dict) and "phrase" in r else {"phrase": str(r), "count": 1, "suggestion": ""}
        for r in rp
    ]

    br = d.get("bullet_rewrites", [])
    d["bullet_rewrites"] = [
        b if isinstance(b, dict) and "original" in b else {
            "original": str(b.get("original", "")) if isinstance(b, dict) else str(b),
            "issue": str(b.get("issue", "")) if isinstance(b, dict) else "",
            "improved_versions": b.get("improved_versions", []) if isinstance(b, dict) else [],
        }
        for b in br
    ]

    sf = d.get("section_feedback") or {}
    if not isinstance(sf, dict):
        sf = {}
    sf_out = {
        "summary_section": sf.get("summary_section", sf.get("summary", "")),
        "experience_section": sf.get("experience_section", sf.get("experience", "")),
        "skills_section": sf.get("skills_section", sf.get("skills", "")),
        "education_section": sf.get("education_section", sf.get("education", "")),
        "projects_section": sf.get("projects_section", sf.get("projects", "")),
        "missing_sections": sf.get("missing_sections", []),
    }

    weaknesses = [w.lower() for w in (d.get("weaknesses") or [])]
    strengths_list = [s.lower() for s in (d.get("strengths") or [])]
    missing_kw = d.get("missing_keywords") or []
    matched_kw = d.get("matched_keywords") or []

    if not sf_out["summary_section"]:
        if any("summary" in w for w in weaknesses):
            sf_out["summary_section"] = "Missing or weak professional summary. Add a 2-3 line summary at the top highlighting your key qualifications."
        elif any("summary" in s for s in strengths_list):
            sf_out["summary_section"] = "Good professional summary present."
        else:
            sf_out["summary_section"] = "No summary section found. Consider adding a professional summary to quickly showcase your fit."

    if not sf_out["experience_section"]:
        if any("experience" in w or "job" in w for w in weaknesses):
            sf_out["experience_section"] = "Experience section needs improvement. Add quantifiable achievements, use strong action verbs, and include specific metrics."
        elif any("experience" in s for s in strengths_list):
            sf_out["experience_section"] = "Good experience section with relevant details."
        else:
            sf_out["experience_section"] = "Experience section could be strengthened with more specific achievements and metrics."

    if not sf_out["skills_section"]:
        if missing_kw:
            sf_out["skills_section"] = f"Skills section is missing key industry terms. Consider adding: {', '.join(missing_kw[:5])}."
        elif matched_kw:
            sf_out["skills_section"] = f"Good skills section covering: {', '.join(matched_kw[:5])}."
        else:
            sf_out["skills_section"] = "Skills section could better highlight technical proficiencies."

    if not sf_out["education_section"]:
        if any("education" in w for w in weaknesses):
            sf_out["education_section"] = "Education section is incomplete. Add degree, institution, year, and relevant coursework."
        else:
            sf_out["education_section"] = "Education section is adequate."

    if not sf_out.get("projects_section"):
        sf_out["projects_section"] = "Projects section could be improved by adding quantifiable outcomes and technologies used."

    d["section_feedback"] = sf_out

    qw = d.get("quick_wins") or d.get("recommendations") or d.get("additional_suggestions") or []
    d["quick_wins"] = [str(x) for x in qw]
    d["long_term_improvements"] = [str(x) for x in (d.get("long_term_improvements") or [])]

    gi = d.get("grammar_issues") or []
    d["grammar_issues"] = [
        g if isinstance(g, dict) and "location" in g else {"location": "", "issue": str(g)}
        for g in gi
    ]
    ats = d.get("ats_parse_warnings") or d.get("ATS_warnings") or d.get("ATS_issues") or []
    d["ats_parse_warnings"] = [str(x) for x in ats]

    d["common_mistakes"] = _generate_mistakes(d, resume_text)
    d["formatting_issues"] = _generate_formatting(resume_text)
    d["content_gaps"] = _generate_content_gaps(resume_text)
    d["action_verb_usage"] = _generate_verb_analysis(resume_text)

    # Apply penalties to make scores stricter
    penalty = 0
    text_lower = resume_text.lower()

    if not any(x in text_lower for x in ["quantif", "%", "million", "billion", "metric", "increased", "reduced", "improved", "saved"]):
        penalty += 10
    if not any(x in text_lower for x in ["summary", "objective", "profile"]):
        penalty += 5
    if d["action_verb_usage"]["weak_verbs_found"]:
        penalty += min(len(d["action_verb_usage"]["weak_verbs_found"]), 5)
    if d["content_gaps"]:
        penalty += min(len(d["content_gaps"]) * 2, 8)
    if d["formatting_issues"]:
        penalty += min(len(d["formatting_issues"]), 5)
    if d["common_mistakes"]:
        crit = sum(1 for m in d["common_mistakes"] if m.get("severity") == "critical")
        maj = sum(1 for m in d["common_mistakes"] if m.get("severity") == "major")
        penalty += crit * 4 + maj * 2
    if not any(x in text_lower for x in ["github.com", "linkedin.com", "portfolio", "http"]):
        penalty += 2

    if penalty > 0:
        d["overall_score"] = max(5, d["overall_score"] - penalty)
        for k in cs:
            cs[k] = max(5, cs[k] - min(penalty // 2, 15))

    return d


WEAK_VERBS = {
    "helped": "assisted / facilitated / enabled",
    "worked on": "developed / built / engineered",
    "involved in": "contributed to / collaborated on",
    "assisted": "facilitated / streamlined / supported",
    "used": "leveraged / implemented / applied",
    "handled": "managed / oversaw / coordinated",
    "made": "created / developed / produced",
    "did": "executed / implemented / delivered",
    "completed": "delivered / finalized / accomplished",
    "performed": "executed / conducted / carried out",
    "was responsible for": "led / managed / oversaw",
    "took care of": "managed / maintained / administered",
    "participated in": "contributed to / collaborated on",
}


def _generate_mistakes(d: dict, text: str) -> list:
    mistakes = []
    text_lower = text.lower()
    weaknesses = d.get("weaknesses") or []
    for w in weaknesses[:4]:
        mistakes.append({
            "mistake": w,
            "location": "Resume content",
            "severity": "major",
            "fix": "Revise this section based on the feedback.",
        })

    if not any(x in text_lower for x in ["quantif", "%", "million", "billion", "kpi", "metric", "increased", "reduced", "improved", "saved"]):
        mistakes.append({
            "mistake": "No quantified achievements found. Resume lacks measurable results.",
            "location": "Experience section",
            "severity": "critical",
            "fix": "Add numbers: 'Increased sales by 25%' or 'Reduced load time by 2s'.",
        })

    if not any(x in text_lower for x in ["summary", "objective", "profile"]):
        mistakes.append({
            "mistake": "Missing professional summary or objective statement.",
            "location": "Top of resume",
            "severity": "major",
            "fix": "Add a 2-3 line professional summary at the top.",
        })

    if any(x in text_lower for x in ["references", "references available", "marital", "date of birth", "passport", "father's name"]):
        mistakes.append({
            "mistake": "Contains unnecessary personal information.",
            "location": "Personal details",
            "severity": "minor",
            "fix": "Remove personal details not relevant to the job application.",
        })

    if not any(x in text_lower for x in ["certification", "certificate", "aws", "azure", "google cloud"]):
        mistakes.append({
            "mistake": "No industry certifications listed. Certifications add credibility.",
            "location": "Skills section",
            "severity": "minor",
            "fix": "Add relevant certifications for your target role.",
        })

    lines = text.split("\n")
    if len([l for l in lines if l.strip()]) > 80:
        mistakes.append({
            "mistake": "Resume exceeds recommended length. Recruiters spend ~6 seconds scanning.",
            "location": "Overall resume",
            "severity": "major",
            "fix": "Trim to 1-2 pages. Remove older or less relevant experience.",
        })

    return mistakes


def _generate_formatting(text: str) -> list:
    issues = []
    lines = text.split("\n")
    date_formats = set()
    for line in lines:
        if re.search(r"\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\s+\d{4}", line, re.I):
            date_formats.add("month-year")
        if re.search(r"\d{2}/\d{2}/\d{4}", line):
            date_formats.add("dd/mm/yyyy")
        if re.search(r"\d{4}-\d{4}", line):
            date_formats.add("range")
    if len(date_formats) > 1:
        issues.append("Inconsistent date formats — standardize to one format (e.g. 'Jan 2024 - Present').")

    bullet_types = set()
    for line in lines:
        s = line.strip()
        if s.startswith("-") or s.startswith("\u2022") or s.startswith("\u25b8") or s.startswith("\u25ba"):
            bullet_types.add(s[0])
    if len(bullet_types) > 1:
        issues.append("Mixed bullet point styles. Use a single consistent style throughout.")

    if re.search(r"\t", text):
        issues.append("Contains tab characters. Use spaces instead for consistent ATS parsing.")

    if re.search(r"[\u201c\u201d\u2018\u2019]", text):
        issues.append("Contains smart quotes. Use straight quotes for ATS compatibility.")

    return issues


def _generate_content_gaps(text: str) -> list:
    gaps = []
    text_lower = text.lower()

    if not any(x in text_lower for x in ["link", "github.com", "linkedin.com", "portfolio", "http", "www."]):
        gaps.append("No links to portfolio, GitHub, or LinkedIn. Add professional online presence links.")

    if not any(x in text_lower for x in ["team", "collaborated", "cross-functional", "stakeholder"]):
        gaps.append("No mention of teamwork or collaboration. Include examples of working with others.")

    if not any(x in text_lower for x in ["led", "managed", "mentor", "supervised", "directed", "initiated", "launched"]):
        gaps.append("No leadership or initiative examples. Show ownership even in small tasks.")

    if not any(x in text_lower for x in [".com", ".org", ".io", "app", "platform", "system", "tool"]):
        gaps.append("No specific project or product names mentioned. Name the actual projects you worked on.")

    has_numbers = bool(re.search(r"\d+", text))
    if has_numbers and not any(x in text_lower for x in ["%,", "percent", "million", "thousand", "revenue", "users"]):
        gaps.append("Numbers present but not used to show impact. Frame numbers as achievements (e.g. 'served 10K+ users').")

    return gaps


def _generate_verb_analysis(text: str) -> dict:
    text_lower = text.lower()
    found_weak = []
    replacements = {}
    for verb, replacement in WEAK_VERBS.items():
        pattern = r"\b" + re.escape(verb) + r"\b"
        if re.search(pattern, text_lower):
            found_weak.append(verb)
            replacements[verb] = replacement
    return {
        "weak_verbs_found": found_weak,
        "suggested_replacements": replacements,
    }
