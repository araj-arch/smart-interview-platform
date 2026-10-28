"""Dynamic follow-up question generation based on the candidate's answer.

Uses heuristic analysis of the answer to decide whether a follow-up is needed,
then selects from a context-appropriate bank of follow-up questions.
"""

import random

FOLLOW_UP_BANK = {
    "HR": {
        "depth": [
            "Can you give me a specific example of that?",
            "What was the outcome of that situation?",
            "How did that experience change your approach?",
            "What would you do differently if faced with the same situation again?",
        ],
        "clarity": [
            "Could you elaborate on that point?",
            "What specific steps did you take?",
            "How did others involved in that situation react?",
        ],
        "impact": [
            "What was the measurable impact of your actions?",
            "How did that experience benefit the team or organization?",
            "What key takeaway did you gain from that experience?",
        ],
    },
    "Technical": {
        "depth": [
            "How would you optimize that solution?",
            "What are the time and space complexities of your approach?",
            "Can you walk me through the edge cases you considered?",
            "What alternative approaches did you consider?",
        ],
        "clarity": [
            "Could you explain that concept in simpler terms?",
            "How does that technology handle scaling?",
            "What are the trade-offs of that approach?",
        ],
        "impact": [
            "In a real-world scenario, how would you deploy this?",
            "How would you test this solution in production?",
            "What would break if the input size doubled?",
        ],
    },
    "Resume Based": {
        "depth": [
            "What was your specific role in that project?",
            "What was the most challenging part of that project?",
            "What technologies did you use and why did you choose them?",
        ],
        "clarity": [
            "Can you describe the architecture of that project?",
            "How did you collaborate with your team on that?",
            "What did you learn from that experience?",
        ],
        "impact": [
            "What was the result or impact of that project?",
            "How did that project help you grow as a developer?",
            "If you could redo that project, what would you change?",
        ],
    },
    "Coding": {
        "depth": [
            "Can you explain your approach step by step?",
            "What is the time complexity of your solution?",
            "How would you handle edge cases like empty input or very large data?",
        ],
        "clarity": [
            "Could you walk through your code logic?",
            "Why did you choose this data structure?",
            "How does your solution handle the base case?",
        ],
        "impact": [
            "How would you optimize this for better performance?",
            "Can you write a test case that would break your solution?",
            "How would you extend this to handle additional requirements?",
        ],
    },
}

SHORT_ANSWER_THRESHOLD = 30
LONG_ANSWER_THRESHOLD = 150
FOLLOW_UP_PROBABILITY = 0.75
MAX_CONSECUTIVE_FOLLOWUPS = 1


def _detect_category(question_text: str) -> str:
    q = question_text.lower()
    coding_kw = ["code", "implement", "function", "algorithm", "array", "string",
                  "write a", "program", "class", "data structure", "sort", "search"]
    if any(k in q for k in coding_kw):
        return "Coding"
    hr_kw = ["tell me about yourself", "strength", "weakness", "why should",
             "five years", "challenge", "team", "pressure", "motivat",
             "prioritize", "criticism", "hire you"]
    if any(k in q for k in hr_kw):
        return "HR"
    resume_kw = ["project", "experience", "role", "education", "resume",
                 "college", "university", "internship"]
    if any(k in q for k in resume_kw):
        return "Resume Based"
    return "Technical"


def _select_follow_up_type(answer: str) -> str:
    words = answer.strip().split()
    word_count = len(words)
    if word_count < SHORT_ANSWER_THRESHOLD:
        return "clarity"
    if word_count > LONG_ANSWER_THRESHOLD:
        return "impact"
    return "depth"


def generate_follow_up(question: str, answer: str, follow_up_count: int = 0) -> dict | None:
    if follow_up_count >= MAX_CONSECUTIVE_FOLLOWUPS:
        return None

    if random.random() > FOLLOW_UP_PROBABILITY:
        return None

    category = _detect_category(question)
    fu_type = _select_follow_up_type(answer)

    pool = FOLLOW_UP_BANK.get(category, FOLLOW_UP_BANK["Technical"]).get(fu_type, [])
    if not pool:
        pool = FOLLOW_UP_BANK["Technical"]["depth"]

    text = random.choice(pool)
    return {
        "text": text,
        "category": category,
        "isFollowUp": True,
    }
