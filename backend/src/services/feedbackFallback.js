export function fallbackFeedback(scores, emotionSummary, eyeContactSummary, emptyAnswerCount = 0, totalAnswers = 1) {
  const suggestions = [];
  const strengths = [];
  const weaknesses = [];

  const eyeGood = (eyeContactSummary && eyeContactSummary.goodRatio) || 0;
  const emptyRatio = totalAnswers > 0 ? emptyAnswerCount / totalAnswers : 0;

  if (eyeGood < 0.5) {
    weaknesses.push('Eye contact with the camera could be improved.');
    suggestions.push('Try to maintain better eye contact with the camera.');
  }

  if (emptyRatio > 0.3) {
    weaknesses.push('Several answers were very short or empty.');
    suggestions.push('Try explaining your answers with more detail.');
  }

  if (scores.communication < 60) {
    weaknesses.push('Communication could be clearer.');
    suggestions.push('Try to structure your answers clearly before speaking.');
  }

  if (scores.technical < 60) {
    weaknesses.push('Technical knowledge needs revision.');
    suggestions.push('Revise the core concepts related to your technical skills.');
  }

  if (scores.emotion < 60) {
    weaknesses.push('Facial expressions showed some nervousness.');
    suggestions.push('Take a deep breath and try to stay relaxed during the interview.');
  }

  if (scores.confidence < 60) {
    suggestions.push('Practice answering questions out loud to build confidence.');
  }

  if (suggestions.length === 0 && scores.overall >= 75) {
    strengths.push('Your communication and technical understanding are strong.');
    suggestions.push('Your communication and technical understanding are strong. Continue practicing with different interview questions.');
  } else {
    strengths.push('You completed the interview and answered the questions.');
    suggestions.push('Continue practicing regularly to improve your interview skills.');
  }

  return { strengths, weaknesses, suggestions };
}
