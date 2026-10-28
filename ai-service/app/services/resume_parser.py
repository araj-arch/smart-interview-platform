"""Resume text extraction and simple information parsing.

Uses PyMuPDF for PDF text extraction, regex for emails/phones and
simple keyword + section-header matching (with a little spaCy) for the
rest. Designed to be robust: anything that is not found is reported as
"Not detected" and the parser never raises.
"""

import re

import fitz  # PyMuPDF

SKILL_KEYWORDS = [
    "python", "java", "javascript", "typescript", "react", "node", "node.js", "express",
    "mongodb", "mysql", "sql", "postgresql", "html", "css", "bootstrap", "tailwind",
    "c", "c++", "c#", "php", "ruby", "go", "rust", "swift", "kotlin", "flutter",
    "android", "ios", "django", "flask", "fastapi", "spring", "spring boot", "angular",
    "vue", "jquery", "redux", "git", "github", "gitlab", "docker", "kubernetes",
    "aws", "azure", "gcp", "firebase", "machine learning", "deep learning", "tensorflow",
    "pytorch", "keras", "scikit-learn", "sklearn", "pandas", "numpy", "matplotlib",
    "seaborn", "opencv", "mediapipe", "nlp", "natur* language processing",
    "computer vision", "data science", "data analysis", "data analytics", "statistics",
    "excel", "power bi", "tableau", "sql server", "oracle", "rest", "rest api", "api",
    "graphql", "oop", "oops", "object oriented", "data structures", "algorithms", "dsa",
    "os", "operating system", "dbms", "networking", "linux", "windows", "unix",
    "matlab", "r programming", "scala", "hadoop", "spark", "big data", "blockchain",
    "solidity", "cyber security", "ethical hacking", "powerpoint", "word",
    "figma", "photoshop", "selenium", "junit", "jest", "mocha", "postman",
    "pytest", "cucumber", "web scrapping", "web scraping", "json", "xml",
    "microservices", "rabbitmq", "kafka", "redis", "elasticsearch", "shell scripting",
    "bash", "powershell", "agile", "scrum", "jira", "devops", "ml", "ai",
]

DEGREE_PATTERNS = [
    r"\bb\.?\s?tech\b", r"\bb\.?\s?e\b", r"\bb\.?\s?sc\b", r"\bm\.?\s?tech\b",
    r"\bm\.?\s?sc\b", r"\bm\.?\s?ca\b", r"\bb\.?\s?ca\b", r"\bm\.?\s?ba\b",
    r"\bb\.?\s?ba\b", r"\bmba\b", r"\bph\.?\s?d\b", r"\bdiploma\b",
    r"\bbachelor", r"\bmaster", r"\bintermediate\b", r"\bhigh school\b",
    r"\bsenior secondary\b", r"\bsecondary\b", r"\b10th\b", r"\b12th\b",
    r"\bdegree\b", r"\bgrad?uation\b", r"\bpost\s?graduation\b", r"\bpg\b", r"\bug\b",
]

INSTITUTION_PATTERNS = [
    r"university", r"institute", r"institution", r"college", r"school", r"academy",
    r"\bIIT\b", r"\bNIT\b", r"\bIIIT\b", r"\bNITIE\b", r"\bBITS\b", r"\bAnna\b",
    r"\bDelhi\b", r"\bMumbai\b", r"\bPune\b", r"\bVIT\b", r"\bSRM\b", r"\bLPU\b",
]

EMAIL_RE = re.compile(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}")
PHONE_CANDIDATE_RE = re.compile(r"(?:\+?\d[\d\s().-]{7,25})")


def extract_phone(text: str):
    """Find a phone number: a candidate with 10-15 digits is accepted."""
    for candidate in PHONE_CANDIDATE_RE.findall(text):
        digits = re.sub(r"\D", "", candidate)
        if 10 <= len(digits) <= 15:
            return candidate.strip()
    return None

SECTION_KEYWORDS = {
    "projects": ["projects", "project"],
    "experience": ["experience", "work experience", "employment", "work history", "internship", "internships"],
    "education": ["education", "academic", "qualification", "qualifications"],
    "skills": ["skills", "technical skills", "core competencies", "technologies"],
}

HEADER_STOP_WORDS = {
    "summary", "objective", "about", "profile", "certifications", "certification",
    "achievements", "awards", "publications", "languages", "interests", "hobbies",
    "strengths", "contact", "references", "declaration", "additional", "activities",
    "hobbies and interests", "personal details", "personal information",
}


def extract_text_from_pdf(data: bytes) -> str:
    """Extract plain text from a PDF byte buffer using PyMuPDF."""
    if not data:
        return ""
    doc = None
    try:
        doc = fitz.open(stream=data, filetype="pdf")
        text = "\n".join(page.get_text() for page in doc)
        return text or ""
    except Exception:
        return ""
    finally:
        if doc is not None:
            doc.close()


def detect_name(text: str, fallback: str = "Not detected"):
    """Try to find a plausible person name near the top of the resume."""
    try:
        import spacy

        try:
            nlp = spacy.load("en_core_web_sm")
        except Exception:
            nlp = None

        lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
        if not lines:
            return fallback

        # First non-empty line that looks like a name (2-4 capitalized words, no @)
        for line in lines[:8]:
            words = line.split()
            if len(words) < 1 or len(words) > 5:
                continue
            if "@" in line or any(c.isdigit() for c in line):
                continue
            if all(w[:1].isupper() for w in words if w[:1].isalpha()) and len(line) < 60:
                return line.strip()

        if nlp is not None:
            doc = nlp(text[:2000])
            persons = [ent.text for ent in doc.ents if ent.label_ == "PERSON"]
            if persons:
                return persons[0].strip()

        return fallback
    except Exception:
        return fallback


def parse_resume_pdf(data: bytes) -> dict:
    """Parse a resume PDF and return structured information."""
    text = extract_text_from_pdf(data)
    if not text:
        return {
            "name": "Not detected",
            "email": "Not detected",
            "phone": "Not detected",
            "skills": [],
            "education": [],
            "projects": [],
            "experience": [],
            "rawTextLength": 0,
        }

    sections = split_into_sections(text)

    email = EMAIL_RE.search(text)
    phone_match = extract_phone(text)

    skills = extract_skills(text)
    education = extract_list_section(sections.get("education", []), text, kind="education")
    projects = extract_list_section(sections.get("projects", []), text, kind="projects")
    experience = extract_list_section(sections.get("experience", []), text, kind="experience")

    return {
        "name": detect_name(text),
        "email": email.group(0) if email else "Not detected",
        "phone": phone_match if phone_match else "Not detected",
        "skills": skills,
        "education": education,
        "projects": projects,
        "experience": experience,
        "rawTextLength": len(text),
    }


def split_into_sections(text: str) -> dict:
    """Split resume text into {projects, experience, education, skills} line lists."""
    sections = {key: [] for key in SECTION_KEYWORDS}
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]

    current = None
    for line in lines:
        lowered = line.lower()
        matched = None
        for key, kws in SECTION_KEYWORDS.items():
            if lowered in kws or any(lowered.startswith(k) or lowered == k for k in kws):
                # Avoid matching a heading that is just part of a sentence
                if len(line) < 60:
                    matched = key
                    break
        if matched:
            current = matched
            continue
        if current is None:
            continue
        # Stop collecting when a new non-collected section header appears
        if any(h in lowered for h in HEADER_STOP_WORDS) and len(line) < 40:
            continue
        sections[current].append(line)

    return sections


def extract_skills(text: str):
    lowered = text.lower()
    found = []
    for skill in SKILL_KEYWORDS:
        pattern = skill.replace("*", r"\w+")
        if re.search(r"(?<!\w)" + pattern + r"(?!\w)", lowered):
            found.append(skill.title() if " " not in skill else skill.title())
    return found


def extract_list_section(lines, text, kind):
    """Turn raw section lines into short descriptive entries (or "Not detected")."""
    if not lines:
        return ["Not detected"]

    if kind in ("projects", "experience"):
        results = []
        for line in lines:
            if len(line) < 2 or len(line) > 200:
                continue
            if any(k in line.lower() for k in ("languages:", "hobbies:", "declaration", "i hereby")):
                continue
            results.append(line)
        return results[:6] if results else ["Not detected"]

    if kind == "education":
        results = []
        for line in lines:
            low = line.lower()
            if any(re.search(p, low) for p in DEGREE_PATTERNS) or any(
                re.search(p, low) for p in INSTITUTION_PATTERNS
            ):
                results.append(line)
        return results[:5] if results else ["Not detected"]

    return ["Not detected"]
