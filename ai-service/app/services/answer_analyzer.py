"""Simple NLP-based answer analysis.

Given a question and a typed answer, return approximate scores (0-100)
for relevance, communication quality and technical keyword usage.
This is intentionally a lightweight heuristic -- no LLM or paid API.
"""

import re

TECHNICAL_TERMS = [
    "api", "http", "rest", "sql", "database", "dbms", "nosql", "mongodb", "mysql",
    "query", "index", "join", "algorithm", "complexity", "o(n)", "o(log n)", "recursion",
    "stack", "queue", "linked list", "tree", "graph", "binary search", "sort",
    "array", "string", "pointer", "object", "class", "inheritance", "polymorphism",
    "encapsulation", "abstraction", "thread", "process", "async", "await", "callback",
    "promise", "event loop", "function", "variable", "loop", "conditional", "syntax",
    "compiler", "interpreter", "debugging", "testing", "deployment", "framework",
    "library", "frontend", "backend", "full stack", "https", "json", "xml",
    "html", "css", "javascript", "python", "java", "c++", "c#", "react", "node",
    "express", "django", "flask", "tensorflow", "pytorch", "machine learning",
    "deep learning", "neural network", "model", "training", "dataset", "features",
    "supervised", "unsupervised", "classification", "regression", "clustering",
    "overfitting", "gradient", "loss", "accuracy", "precision", "recall", "ml", "ai",
    "nlp", "computer vision", "image", "pixel", "opencv", "mediapipe", "face detection",
    "git", "github", "version control", "commit", "branch", "merge", "docker",
    "container", "kubernetes", "aws", "cloud", "linux", "bash", "shell", "pip",
    "package", "virtual environment", "orm", "cache", "session", "authentication",
    "authorization", "jwt", "token", "password", "encryption", "security", "vulnerability",
    "data structure", "time complexity", "space complexity", "object oriented",
    "functional", "parallel", "concurrent", "latency", "throughput", "scalability",
]

FILLER_WORDS = {"um", "uh", "like", "basically", "actually", "kind of", "sort of", "you know"}

STOP = set("the a an and or but for of to in on at by with as is are was were be been being it its this that these those i you he she we they my your our their me him her them".split())


def _words(text: str):
    return re.findall(r"[a-zA-Z][a-zA-Z0-9']*", text.lower())


def _normalize(text: str) -> str:
    return text.lower()


def analyze_answer(question: str, answer: str) -> dict:
    """Return {relevance, communication, technical} scores in 0-100."""
    question = question or ""
    answer = (answer or "").strip()

    if not answer:
        return {"relevance": 0, "communication": 0, "technical": 0}

    answer_words = _words(answer)
    question_words = _words(question)
    word_count = len(answer_words)
    sentences = re.split(r"[.!?]+", answer)
    sentences = [s.strip() for s in sentences if s.strip()]
    sentence_count = max(1, len(sentences))

    # ---- Relevance: keyword overlap between question and answer ----
    q_terms = set(w for w in question_words if w not in STOP and len(w) > 2)
    a_terms = set(answer_words)
    overlap = len(q_terms & a_terms)
    relevance = 0
    if q_terms:
        ratio = overlap / len(q_terms)
        relevance = int(min(100, 45 + ratio * 45 + word_count * 0.2))
    relevance = max(10, min(98, relevance))

    # ---- Communication: length, sentence structure, fillers ----
    length_score = 0
    if word_count < 8:
        length_score = 25
    elif word_count < 20:
        length_score = 55
    elif word_count <= 80:
        length_score = 90
    elif word_count <= 150:
        length_score = 80
    else:
        length_score = 70

    avg_sentence_len = word_count / sentence_count
    structure_score = 100
    if avg_sentence_len > 45:
        structure_score -= 25
    elif avg_sentence_len > 30:
        structure_score -= 10

    lower_answer = _normalize(answer)
    filler_count = sum(1 for f in FILLER_WORDS if f in lower_answer)
    filler_score = max(0, 100 - filler_count * 12)

    communication = int(round(0.5 * length_score + 0.3 * structure_score + 0.2 * filler_score))
    communication = max(10, min(98, communication))

    # ---- Technical: technical keyword density in answer ----
    technical_hits = 0
    for term in TECHNICAL_TERMS:
        if term in lower_answer:
            technical_hits += 1
    if word_count:
        density = technical_hits / word_count
        technical = int(min(100, 20 + technical_hits * 14 + density * 400))
        technical = max(10, min(98, technical))
    else:
        technical = 0

    return {"relevance": relevance, "communication": communication, "technical": technical}
