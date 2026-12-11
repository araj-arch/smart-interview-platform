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

# ---------------------------------------------------------------------------
# Person-name detection
# ---------------------------------------------------------------------------

# Tokens that must never be treated as part of a person's name. Covers section
# headings, job titles, degrees, and common place names found near the top of
# resumes.
NAME_STOP_WORDS = {
    # Document / section headings
    "resume", "curriculum", "vitae", "cv", "bio", "biodata", "profile",
    "summary", "objective", "contact", "details", "information", "personal",
    "experience", "education", "skills", "projects", "certifications",
    "certification", "achievements", "awards", "publications", "languages",
    "interests", "hobbies", "references", "declaration", "strengths",
    "technical", "professional", "work", "employment", "internship",
    "internships", "about", "portfolio", "linkedin", "github", "email",
    "phone", "mobile", "address", "website", "location", "career",
    # Job titles / roles
    "engineer", "developer", "manager", "analyst", "intern", "student",
    "designer", "consultant", "architect", "scientist", "lead", "specialist",
    "administrator", "executive", "officer", "director", "professor",
    "teacher", "researcher", "programmer", "associate", "assistant",
    "trainee", "fresher", "graduate", "undergraduate",
    # Education
    "bachelor", "master", "btech", "mtech", "bsc", "msc", "bca", "mca",
    "mba", "phd", "diploma", "degree", "university", "college", "school",
    "institute", "science", "engineering", "technology", "computer",
    # Common places (city / state / country lines)
    "india", "bangalore", "bengaluru", "mumbai", "delhi", "pune", "chennai",
    "hyderabad", "kolkata", "noida", "gurgaon", "ahmedabad", "jaipur",
    "karnataka", "maharashtra", "telangana", "kerala", "gujarat", "rajasthan",
    "usa", "uk", "canada", "australia", "singapore", "dubai", "germany",
}

NAME_HONORIFICS = {"mr", "mrs", "ms", "miss", "dr", "prof", "md", "er", "sri", "smt", "shri", "kumari"}

NAME_STOP_WORDS |= {s.lower() for s in SKILL_KEYWORDS}

NAME_LABEL_RE = re.compile(
    r"^\s*(?:full\s*name|candidate\s*name|name)\s*[:\-–]\s*(.+)$", re.IGNORECASE
)

_NLP = None
_NLP_LOADED = False


def _get_nlp():
    """Load spaCy lazily and at most once. Returns None if unavailable."""
    global _NLP, _NLP_LOADED
    if _NLP_LOADED:
        return _NLP
    _NLP_LOADED = True
    try:
        import spacy

        _NLP = spacy.load("en_core_web_sm")
    except Exception:
        _NLP = None
    return _NLP


def _clean_name_token(token: str) -> str:
    cleaned = token.strip(".,;:()[]{}<>|/\\!?\"'’“”")
    # Preserve the period on single-letter initials: "K." -> "K."
    if len(cleaned) == 1 and cleaned.isalpha() and token.endswith("."):
        return cleaned + "."
    return cleaned


def _display_name(name: str) -> str:
    """Title-case ALL-CAPS or all-lowercase names; keep mixed casing as-is."""
    if not (name.isupper() or name.islower()):
        return name

    def cap(word: str) -> str:
        parts = re.split(r"([\-'’])", word)
        return "".join(
            p if p in "-'’" else (p[:1].upper() + p[1:].lower()) for p in parts
        )

    return " ".join(cap(w) for w in name.split())


def _name_score(line: str, index: int, labeled: bool = False):
    """Score a candidate line as a person name.

    Returns ``(score, cleaned_name)`` when the line looks like a name, else None.
    """
    raw = line.strip()
    if not raw or len(raw) > 80:
        return None

    # A name is often the first segment of a contact line:
    #   "Anand Raj | Bengaluru, India | anand@example.com"
    if any(sep in raw for sep in ("|", "•", "·", "–", "—")):
        raw = re.split(r"[|•·–—]", raw)[0].strip()

    lowered = raw.lower()
    if "@" in raw or "http" in lowered or "www." in lowered:
        return None
    if any(ch.isdigit() for ch in raw):
        return None
    if re.search(r"[\/\\_=<>]", raw):
        return None

    tokens = raw.split()
    if not tokens:
        return None
    if len(tokens) > 4:
        # A name is sometimes embedded at the start of a summary line:
        #   "Anand Raj is a software engineer with 3 years of experience."
        # Only trust this near the very top of the document.
        if index > 4:
            return None
        lead = []
        for tok in tokens[:4]:
            c = _clean_name_token(tok)
            if not c or not c[:1].isupper():
                break
            lead.append(tok)
            if len(lead) == 3:
                break
        if len(lead) < 2 or len(lead) >= len(tokens):
            return None
        following = _clean_name_token(tokens[len(lead)])
        if not following or following[:1].isupper():
            return None
        tokens = lead

    cleaned = []
    for tok in tokens:
        c = _clean_name_token(tok)
        if not c:
            return None
        low = c.lower()
        if low in NAME_HONORIFICS:
            continue
        if not re.fullmatch(r"[A-Za-z][A-Za-z.'\-]*", c):
            return None
        # Single uppercase letters are initials ("Anand R. Raj") — never treat
        # them as skill/stop words even though some skills are one letter.
        is_initial = len(c.rstrip(".")) == 1 and c[:1].isupper()
        if not is_initial and low in NAME_STOP_WORDS:
            return None
        cleaned.append(c)

    if not cleaned:
        return None

    # A single token is risky ("Bengaluru", "Anand"). Only trust it when the
    # line is ALL CAPS, explicitly labelled, or came from spaCy.
    if len(cleaned) == 1 and not (raw.isupper() or labeled):
        return None

    # Reject stray one-letter words (initials like "K." are fine).
    for c in cleaned:
        if len(c) == 1 and not c.isupper():
            return None

    score = 0
    if index <= 2:
        score += 4
    elif index <= 5:
        score += 2
    elif index <= 8:
        score += 1
    if labeled:
        score += 5
    if raw.isupper():
        score += 2
    if all(c[:1].isupper() for c in cleaned):
        score += 2
    if 2 <= len(cleaned) <= 3:
        score += 2
    if len(cleaned) == 4:
        score -= 1

    return score, " ".join(cleaned)


def detect_name(text: str, fallback: str = "Not detected"):
    """Find the most likely person name near the top of the resume.

    The heuristic runs first and is fully independent of spaCy: a broken or
    blocked spaCy install must never disable name detection. spaCy NER is only
    consulted as a last resort.
    """
    try:
        lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
        if not lines:
            return fallback

        best = None  # (score, name)
        for index, line in enumerate(lines[:12]):
            labeled = False
            candidate = line
            match = NAME_LABEL_RE.match(line)
            if match:
                labeled = True
                candidate = match.group(1).strip()

            result = _name_score(candidate, index, labeled)
            if result is None:
                continue
            if best is None or result[0] > best[0]:
                best = result

        if best is not None and best[0] >= 4:
            return _display_name(best[1])

        # Last resort: spaCy NER (isolated so failures cannot break the above).
        nlp = _get_nlp()
        if nlp is not None:
            for ent in nlp(text[:1500]).ents:
                if ent.label_ != "PERSON":
                    continue
                result = _name_score(ent.text, 0, labeled=True)
                if result is not None:
                    return _display_name(result[1])

        return fallback
    except Exception:
        return fallback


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
