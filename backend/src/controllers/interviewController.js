import mongoose from 'mongoose';
import Interview from '../models/Interview.js';
import Feedback from '../models/Feedback.js';
import { aiService } from '../services/aiService.js';
import { generateFallbackQuestions } from '../services/questionFallback.js';
import { fallbackFeedback } from '../services/feedbackFallback.js';

const clamp = (n) => Math.max(0, Math.min(100, Math.round(n)));
const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);

const VALID_COUNTS = [5, 10, 15];
const VALID_TYPES = ['behavioral', 'coding', 'mixed', 'resume_jobrole'];
const VALID_MODES = ['standard', 'conversational'];

// GET /:id style routes must not hand a non-ObjectId to Mongoose, otherwise it
// throws a CastError and the client sees a 500 instead of a clean 404.
const hasValidId = (req) => mongoose.isValidObjectId(req.params.id);

// A second "finish" request can arrive while the first is still generating
// feedback (double click, retry, second tab). Wait for that feedback instead of
// returning a half-filled result.
const waitForFeedback = async (interviewId, timeoutMs = 30000) => {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const feedback = await Feedback.findOne({ interviewId });
    if (feedback || Date.now() >= deadline) return feedback;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
};

export const createInterview = async (req, res) => {
  try {
    const count = Number(req.body?.count) || 10;
    const size = VALID_COUNTS.includes(count) ? count : 10;
    const interviewType = req.body?.type || 'behavioral';
    const interviewMode = req.body?.mode || 'standard';
    const language = req.body?.language || '';
    const jobRole = req.body?.jobRole || '';

    if (!VALID_TYPES.includes(interviewType)) {
      return res.status(400).json({
        success: false,
        message: `Invalid interview type "${interviewType}". Allowed values: ${VALID_TYPES.join(', ')}.`,
      });
    }
    if (!VALID_MODES.includes(interviewMode)) {
      return res.status(400).json({
        success: false,
        message: `Invalid interview mode "${interviewMode}". Allowed values: ${VALID_MODES.join(', ')}.`,
      });
    }

    const resume = (req.user.resume && req.user.resume.parsed) || null;
    let questions = [];

    if (interviewType === 'coding' || interviewType === 'mixed') {
      const codingCount = interviewType === 'coding' ? size : Math.ceil(size / 3);
      const behavioralCount = size - codingCount;

      const codingResult = await aiService.generateCodingQuestions(codingCount);
      if (codingResult.ok && codingResult.data && codingResult.data.success) {
        questions = (codingResult.data.questions || []).map((q) => ({
          ...q,
          type: 'coding',
        }));
      }

      if (behavioralCount > 0) {
        let behavioralQs = [];
        if (resume) {
          const result = await aiService.generateQuestions(resume, behavioralCount);
          if (result.ok && result.data && result.data.success && Array.isArray(result.data.questions)) {
            behavioralQs = result.data.questions.map((q) => ({
              ...q,
              type: q.type || 'behavioral',
            }));
          }
        }
        if (behavioralQs.length === 0) {
          behavioralQs = generateFallbackQuestions(resume, behavioralCount).map((q) => ({
            ...q,
            type: 'behavioral',
          }));
        }
        questions = [...questions, ...behavioralQs];
      }
    } else {
      if (resume) {
        const result = await aiService.generateQuestions(resume, size, jobRole);
        if (result.ok && result.data && result.data.success && Array.isArray(result.data.questions)) {
          questions = result.data.questions.map((q) => ({
            ...q,
            type: q.type || 'behavioral',
          }));
        }
      }
      if (questions.length === 0) {
        questions = generateFallbackQuestions(resume, size).map((q) => ({
          ...q,
          type: 'behavioral',
        }));
      }
    }

    const interview = await Interview.create({
      userId: req.user._id,
      questions,
      status: 'in_progress',
      interviewType,
      interviewMode,
      language,
      jobRole,
    });

    res.status(201).json({ success: true, interview });
  } catch (err) {
    console.error('Create interview error:', err.message);
    res.status(500).json({ success: false, message: 'Could not create the interview. Please try again.' });
  }
};

export const listInterviews = async (req, res) => {
  try {
    const interviews = await Interview.find({ userId: req.user._id }).sort({ date: -1 }).select('interviewType interviewMode language overallScore status date duration questions.text questions.category questions.type questions.isFollowUp');
    res.json({ success: true, interviews });
  } catch (err) {
    console.error('List interviews error:', err.message);
    res.status(500).json({ success: false, message: 'Could not load interview history' });
  }
};

export const getInterview = async (req, res) => {
  try {
    if (!hasValidId(req)) {
      return res.status(404).json({ success: false, message: 'Interview not found' });
    }
    const interview = await Interview.findOne({ _id: req.params.id, userId: req.user._id });
    if (!interview) {
      return res.status(404).json({ success: false, message: 'Interview not found' });
    }
    const feedback = await Feedback.findOne({ interviewId: interview._id });
    res.json({ success: true, interview, feedback: feedback || null });
  } catch (err) {
    console.error('Get interview error:', err.message);
    res.status(500).json({ success: false, message: 'Could not load the interview' });
  }
};

export const completeInterview = async (req, res) => {
  try {
    if (!hasValidId(req)) {
      return res.status(404).json({ success: false, message: 'Interview not found' });
    }
    const interview = await Interview.findOne({ _id: req.params.id, userId: req.user._id });
    if (!interview) {
      return res.status(404).json({ success: false, message: 'Interview not found' });
    }
    if (interview.status === 'completed') {
      const existing = await Feedback.findOne({ interviewId: interview._id });
      return res.json({ success: true, interview, feedback: existing || null });
    }

    const body = req.body || {};
    const answers = Array.isArray(body.answers) ? body.answers : [];
    const duration = Number(body.duration) || 0;
    const emotionSummary = body.emotionSummary || {};
    const eyeContactSummary = body.eyeContactSummary || {};
    const voiceMetrics = body.voiceMetrics || null;
    const transcript = Array.isArray(body.transcript) ? body.transcript : [];

    const normalizedAnswers = answers.map((a, i) => {
      const q = interview.questions[i];
      return {
        questionId: q ? q.questionId : null,
        question: q ? q.text : (a.question || ''),
        answer: a.answer || '',
        scores: {
          relevance: clamp(Number(a.scores?.relevance) || 0),
          communication: clamp(Number(a.scores?.communication) || 0),
          technical: clamp(Number(a.scores?.technical) || 0),
        },
        emotion: a.emotion || 'unknown',
        code: a.code || '',
        codeLanguage: a.codeLanguage || '',
        executionResult: a.executionResult || null,
      };
    });

    const communication = clamp(avg(normalizedAnswers.map((a) => a.scores.communication)));
    const technical = clamp(avg(normalizedAnswers.map((a) => a.scores.technical)));

    const emotionScore = computeEmotionScore(emotionSummary);
    const confidence = computeConfidence(eyeContactSummary, emotionScore, communication, normalizedAnswers);
    const overall = clamp(communication * 0.25 + technical * 0.25 + confidence * 0.25 + emotionScore * 0.25);

    // Use findOneAndUpdate instead of document.save(): replacing an array makes
    // Mongoose 8 enable optimistic concurrency, so a transcript entry saved at
    // the same time threw "No matching document found ... version N".
    // One atomic update also makes finishing twice safe.
    const completed = await Interview.findOneAndUpdate(
      { _id: interview._id, userId: req.user._id, status: 'in_progress' },
      {
        $set: {
          answers: normalizedAnswers,
          scores: { communication, confidence, technical, emotion: emotionScore, overall },
          emotionSummary,
          eyeContactSummary,
          voiceMetrics,
          transcript,
          overallScore: overall,
          duration,
          status: 'completed',
        },
      },
      { new: true, runValidators: true }
    );

    if (!completed) {
      // Another request finished it first (double click / retry), or it was cancelled.
      const current = await Interview.findOne({ _id: interview._id, userId: req.user._id });
      if (!current) {
        return res.status(404).json({ success: false, message: 'Interview not found' });
      }
      if (current.status === 'cancelled') {
        return res.status(409).json({ success: false, message: 'This interview was cancelled.' });
      }
      const existing = await waitForFeedback(current._id);
      return res.json({ success: true, interview: current, feedback: existing || null });
    }

    const aiPayload = {
      scores: { communication, confidence, technical, emotion: emotionScore, overall },
      emotionSummary,
      eyeContactSummary,
      voiceMetrics,
      answerCount: normalizedAnswers.length,
      emptyAnswers: normalizedAnswers.filter((a) => a.answer.trim().length < 20).length,
    };

    let strengths = [];
    let weaknesses = [];
    let suggestions = [];

    const fb = await aiService.generateFeedback(aiPayload);
    if (fb.ok && fb.data && fb.data.success) {
      strengths = fb.data.strengths || [];
      weaknesses = fb.data.weaknesses || [];
      suggestions = fb.data.suggestions || [];
    }

    if (suggestions.length === 0) {
      const fallback = fallbackFeedback(
        { ...aiPayload.scores, overall },
        emotionSummary,
        eyeContactSummary,
        aiPayload.emptyAnswers,
        aiPayload.answerCount
      );
      strengths = fallback.strengths;
      weaknesses = fallback.weaknesses;
      suggestions = fallback.suggestions;
    }

    // Upsert so two simultaneous finish requests cannot both insert feedback
    // (interviewId is unique, which previously produced a 11000 duplicate error).
    const feedback = await Feedback.findOneAndUpdate(
      { interviewId: completed._id },
      {
        $setOnInsert: {
          userId: req.user._id,
          interviewId: completed._id,
          communicationScore: communication,
          confidenceScore: confidence,
          technicalScore: technical,
          emotionScore,
          overallScore: overall,
          strengths,
          weaknesses,
          suggestions,
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    res.json({ success: true, interview: completed, feedback });
  } catch (err) {
    console.error('Complete interview error:', err.message);
    res.status(500).json({ success: false, message: 'Could not complete the interview. Please try again.' });
  }
};

function computeEmotionScore(summary) {
  const counts = summary && typeof summary.counts === 'object' ? summary.counts : {};
    const total = Object.values(counts).reduce((a, b) => a + (Number(b) || 0), 0);
  if (!total) return 70;

  const positive = Number(counts.happy) || 0;
  const negative =
    (Number(counts.sad) || 0) +
    (Number(counts.fear) || 0) +
    (Number(counts.angry) || 0) +
    (Number(counts.disgust) || 0);

  return clamp(60 + (positive / total) * 35 - (negative / total) * 55);
}

function computeConfidence(eyeSummary, emotionScore, communication, answers) {
  const goodRatio = (eyeSummary && eyeSummary.goodRatio) || 0;
  const complete =
    answers.length > 0
      ? answers.filter((a) => a.answer.trim().length >= 20).length / answers.length
      : 0;

  return clamp(
    goodRatio * 35 +
      emotionScore * 0.25 +
      communication * 0.2 +
      complete * 100 * 0.2
  );
}

export const generateFollowUp = async (req, res) => {
  try {
    const { question, answer, followUpCount = 0 } = req.body || {};
    if (!question || !answer) {
      return res.status(400).json({ success: false, message: 'question and answer are required' });
    }
    const result = await aiService.generateFollowUp(question, answer, followUpCount);
    if (result.ok && result.data && result.data.success && result.data.followUp) {
      return res.json({ success: true, followUp: result.data.followUp });
    }
    return res.json({ success: true, followUp: null });
  } catch (err) {
    console.error('Follow-up generation error:', err.message);
    return res.json({ success: true, followUp: null });
  }
};

export const executeCode = async (req, res) => {
  try {
    const { code, language, input = '' } = req.body || {};
    if (!code || !language) {
      return res.status(400).json({ success: false, message: 'code and language are required' });
    }
    const result = await aiService.executeCode(code, language, input);
    if (result.ok && result.data) {
      return res.json({ success: true, ...result.data });
    }
    return res.json({
      success: true,
      output: '',
      error: 'Code execution service is unavailable.',
      passed: false,
    });
  } catch (err) {
    console.error('Code execution error:', err.message);
    return res.json({
      success: true,
      output: '',
      error: 'Code execution failed.',
      passed: false,
    });
  }
};

export const checkCSResume = async (req, res) => {
  try {
    const { skills = [] } = req.body || {};
    const result = await aiService.checkCSResume(skills);
    if (result.ok && result.data) {
      return res.json({ success: true, isCSResume: result.data.isCSResume });
    }
    return res.json({ success: true, isCSResume: false });
  } catch (err) {
    console.error('CS resume check error:', err.message);
    return res.json({ success: true, isCSResume: false });
  }
};

export const converseAction = async (req, res) => {
  try {
    const { question, answer, history, topic, followUpCount } = req.body || {};
    if (!question || !answer) {
      return res.status(400).json({ success: false, message: 'question and answer are required' });
    }
    const resume = (req.user.resume && req.user.resume.parsed) || null;
    const resumeText = resume
      ? `Name: ${resume.name || ''}, Skills: ${(resume.skills || []).join(', ')}, Experience: ${JSON.stringify(resume.experience || [])}, Projects: ${JSON.stringify(resume.projects || [])}`
      : '';
    const result = await aiService.converse({ question, answer, history: history || [], topic, followUpCount: followUpCount || 0, resume: resumeText, plannedQuestions: [], questionsAnswered: followUpCount || 0 });
    if (result.ok && result.data) {
      return res.json({ success: true, ...result.data });
    }
    return res.json({
      success: true,
      reaction: 'That is an interesting response. Let me ask you about something else.',
      nextQuestion: null,
      emotion: 'neutral',
      isFollowUp: false,
      done: false,
    });
  } catch (err) {
    console.error('Converse action error:', err.message);
    return res.json({
      success: true,
      reaction: 'Thank you for that answer.',
      nextQuestion: null,
      emotion: 'neutral',
      isFollowUp: false,
      done: false,
    });
  }
};

export const appendTranscript = async (req, res) => {
  try {
    if (!hasValidId(req)) {
      return res.status(404).json({ success: false, message: 'Interview not found' });
    }
    const { speaker, text, questionIndex } = req.body || {};
    if (speaker !== 'interviewer' && speaker !== 'candidate') {
      return res.status(400).json({ success: false, message: 'speaker must be "interviewer" or "candidate"' });
    }
    if (!text || !String(text).trim()) {
      return res.status(400).json({ success: false, message: 'text is required' });
    }

    const interview = await Interview.findOne({
      _id: req.params.id,
      userId: req.user._id,
      status: 'in_progress',
    });
    if (!interview) {
      return res.status(404).json({ success: false, message: 'Interview not found or not in progress' });
    }

    const entry = {
      speaker,
      text: String(text).trim(),
      timestamp: new Date(),
      questionIndex: Number(questionIndex) || 0,
    };
    interview.transcript.push(entry);
    await interview.save();

    res.json({ success: true, entry });
  } catch (err) {
    console.error('Append transcript error:', err.message);
    res.status(500).json({ success: false, message: 'Could not save transcript entry' });
  }
};

export const fetchTranscript = async (req, res) => {
  try {
    if (!hasValidId(req)) {
      return res.status(404).json({ success: false, message: 'Interview not found' });
    }
    const interview = await Interview.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!interview) {
      return res.status(404).json({ success: false, message: 'Interview not found' });
    }
    res.json({ success: true, transcript: interview.transcript || [] });
  } catch (err) {
    console.error('Fetch transcript error:', err.message);
    res.status(500).json({ success: false, message: 'Could not load transcript' });
  }
};

export const cancelInterview = async (req, res) => {
  try {
    if (!hasValidId(req)) {
      return res.status(404).json({ success: false, message: 'Interview not found' });
    }
    const interview = await Interview.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id, status: 'in_progress' },
      { status: 'cancelled' },
      { new: true }
    );
    if (!interview) {
      return res.status(404).json({ success: false, message: 'Interview not found or already completed' });
    }
    res.json({ success: true, interview });
  } catch (err) {
    console.error('Cancel interview error:', err.message);
    res.status(500).json({ success: false, message: 'Could not cancel the interview' });
  }
};

export const deleteInterviews = async (req, res) => {
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.slice(0, 100) : [];
    if (ids.length === 0) {
      return res.status(400).json({ success: false, message: 'ids array is required' });
    }
    const validIds = ids.filter((id) => mongoose.isValidObjectId(id));
    if (validIds.length === 0) {
      return res.status(400).json({ success: false, message: 'No valid interview ids were provided' });
    }
    const result = await Interview.deleteMany({ _id: { $in: validIds }, userId: req.user._id });
    await Feedback.deleteMany({ interviewId: { $in: validIds }, userId: req.user._id });
    res.json({ success: true, deletedCount: result.deletedCount });
  } catch (err) {
    console.error('Delete interviews error:', err.message);
    res.status(500).json({ success: false, message: 'Could not delete interviews' });
  }
};
