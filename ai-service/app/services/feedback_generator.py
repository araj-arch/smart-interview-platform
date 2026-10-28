"""Feedback generation based on computed interview scores.

Produces strengths, weaknesses and suggestions. Runs locally, no AI API.
"""


def generate_feedback(payload):
    scores = payload.get("scores") or {}
    emotion_summary = payload.get("emotionSummary") or {}
    eye_summary = payload.get("eyeContactSummary") or {}
    answer_count = int(payload.get("answerCount") or 0)
    empty_answers = int(payload.get("emptyAnswers") or 0)

    communication = scores.get("communication", 0)
    confidence = scores.get("confidence", 0)
    technical = scores.get("technical", 0)
    emotion = scores.get("emotion", 0)
    overall = scores.get("overall", 0)

    strengths = []
    weaknesses = []
    suggestions = []

    # Eye contact
    good_ratio = eye_summary.get("goodRatio", None)
    if good_ratio is None:
        good_ratio = eye_summary.get("good", 0) / max(1, eye_summary.get("total", 1))
    if good_ratio >= 0.7:
        strengths.append("You maintained good eye contact with the camera.")
    elif good_ratio <= 0.4:
        weaknesses.append("Eye contact with the camera could be improved.")
        suggestions.append("Try to maintain better eye contact with the camera.")

    # Empty / short answers
    if answer_count and empty_answers / answer_count > 0.3:
        weaknesses.append("Several answers were very short or empty.")
        suggestions.append("Try explaining your answers with more detail.")

    # Communication
    if communication >= 75:
        strengths.append("Your answers were well structured and communicated clearly.")
    elif communication >= 60:
        suggestions.append("Try to structure your answers clearly before speaking.")
    else:
        weaknesses.append("Communication could be clearer.")
        suggestions.append("Try to structure your answers clearly before speaking.")

    # Technical
    if technical >= 75:
        strengths.append("You demonstrated a good understanding of technical concepts.")
    elif technical >= 55:
        suggestions.append("Revise the core concepts related to your technical skills.")
    else:
        weaknesses.append("Technical knowledge needs revision.")
        suggestions.append("Revise the core concepts related to your technical skills.")

    # Confidence
    if confidence >= 75:
        strengths.append("You answered with confidence and clarity.")
    elif confidence < 55:
        weaknesses.append("Confidence appeared low during the interview.")
        suggestions.append("Practice answering questions out loud to build confidence.")

    # Emotion
    if emotion >= 70:
        strengths.append("You appeared relaxed and composed during the interview.")
    elif emotion < 55:
        weaknesses.append("Facial expressions showed some nervousness.")
        suggestions.append("Take a deep breath and try to stay relaxed during the interview.")

    # Overall good performance
    if overall >= 80 and not suggestions:
        suggestions.append(
            "Your communication and technical understanding are strong. Continue practicing "
            "with different interview questions."
        )

    if not strengths:
        strengths.append("You completed the interview and answered the questions.")
    if not suggestions:
        suggestions.append("Continue practicing regularly to improve your interview skills.")

    # De-duplicate
    strengths = list(dict.fromkeys(strengths))
    weaknesses = list(dict.fromkeys(weaknesses))
    suggestions = list(dict.fromkeys(suggestions))

    return {
        "strengths": strengths,
        "weaknesses": weaknesses,
        "suggestions": suggestions,
    }
