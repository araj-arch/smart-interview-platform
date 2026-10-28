const AI_URL = process.env.AI_SERVICE_URL || 'http://127.0.0.1:8000';

const TIMEOUT_MS = 60000;

async function callAI(path, options = {}) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeout || TIMEOUT_MS);
    const resp = await fetch(`${AI_URL}/api/ai${path}`, {
      method: 'POST',
      signal: controller.signal,
      ...options,
    });
    clearTimeout(timer);
    const body = await resp.json().catch(() => ({}));
    return { ok: resp.ok, status: resp.status, data: body };
  } catch (err) {
    if (err.name === 'AbortError') {
      return { ok: false, data: {}, message: 'AI service took too long to respond.' };
    }
    return {
      ok: false,
      data: {},
      message: 'AI service is unavailable. Please make sure FastAPI is running on port 8000.',
    };
  }
}

export const aiService = {
  parseResume(fileBuffer, filename) {
    const form = new FormData();
    form.append('file', new Blob([fileBuffer], { type: 'application/pdf' }), filename);
    return callAI('/parse-resume', { body: form });
  },
  generateQuestions(resumeData, count, jobRole) {
    return callAI('/generate-questions', {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resume: resumeData, count, jobRole: jobRole || undefined }),
    });
  },
  analyzeAnswer(question, answer) {
    return callAI('/analyze-answer', {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, answer }),
    });
  },
  generateFeedback(payload) {
    return callAI('/generate-feedback', {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },
  emotion(payload) {
    return callAI('/emotion', {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      timeout: 20000,
    });
  },
  generateFollowUp(question, answer, followUpCount) {
    return callAI('/generate-follow-up', {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, answer, followUpCount }),
      timeout: 15000,
    });
  },
  executeCode(code, language, input) {
    return callAI('/execute-code', {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, language, input }),
      timeout: 15000,
    });
  },
  generateCodingQuestions(count) {
    return callAI('/generate-coding-questions', {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ count }),
    });
  },
  checkCSResume(skills) {
    return callAI('/check-cs-resume', {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ skills }),
    });
  },
  analyzeResume(resumeText, jdText) {
    return callAI('/analyze-resume', {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resumeText, jdText: jdText || null }),
      timeout: 300000,
    });
  },
  extractResume(rawText) {
    return callAI('/extract-resume', {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rawText }),
      timeout: 300000,
    });
  },
  extractResumeFile(fileBuffer, filename) {
    const form = new FormData();
    form.append('file', new Blob([fileBuffer], { type: 'application/pdf' }), filename);
    return callAI('/extract-resume-file', {
      body: form,
      timeout: 300000,
    });
  },
  transcribe(audioBuffer, filename, mimeType) {
    const form = new FormData();
    form.append('audio', new Blob([audioBuffer], { type: mimeType || 'audio/webm' }), filename || 'recording.webm');
    return callAI('/transcribe', {
      body: form,
      timeout: 30000,
    });
  },
  converse(payload) {
    return callAI('/converse', {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        currentQuestion: payload.question,
        candidateAnswer: payload.answer,
        conversationHistory: payload.history || [],
        plannedQuestions: payload.plannedQuestions || [],
        questionsAnswered: payload.questionsAnswered || 0,
        resume: payload.resume || '',
        topic: payload.topic || '',
      }),
      timeout: 120000,
    });
  },
};
