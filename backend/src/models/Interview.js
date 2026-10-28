import mongoose from 'mongoose';

const questionSchema = new mongoose.Schema(
  {
    text: { type: String, required: true },
    category: { type: String, default: 'HR' },
    skill: String,
    type: { type: String, enum: ['behavioral', 'coding'], default: 'behavioral' },
    questionId: String,
    starterCode: { type: mongoose.Schema.Types.Mixed, default: null },
    testCases: { type: [{ input: String, expected: String }], default: [] },
    isFollowUp: { type: Boolean, default: false },
    difficulty: String,
  },
  { _id: false }
);

const answerSchema = new mongoose.Schema(
  {
    questionId: String,
    question: String,
    answer: { type: String, default: '' },
    scores: {
      relevance: { type: Number, default: 0 },
      communication: { type: Number, default: 0 },
      technical: { type: Number, default: 0 },
    },
    emotion: { type: String, default: 'unknown' },
    code: { type: String, default: '' },
    codeLanguage: { type: String, default: '' },
    executionResult: {
      type: {
        output: { type: String, default: '' },
        error: { type: String, default: '' },
        passed: { type: Boolean, default: false },
      },
      default: null,
    },
  },
  { _id: false }
);

const interviewSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    questions: [questionSchema],
    answers: [answerSchema],
    scores: {
      communication: { type: Number, default: 0 },
      confidence: { type: Number, default: 0 },
      technical: { type: Number, default: 0 },
      emotion: { type: Number, default: 0 },
      overall: { type: Number, default: 0 },
    },
    emotionSummary: { type: mongoose.Schema.Types.Mixed, default: {} },
    eyeContactSummary: { type: mongoose.Schema.Types.Mixed, default: {} },
    voiceMetrics: {
      type: {
        transcript: { type: String, default: '' },
        wpm: { type: Number, default: 0 },
        fillerCount: { type: Number, default: 0 },
        detectedFillers: { type: [String], default: [] },
        speakingTimeMs: { type: Number, default: 0 },
      },
      default: null,
    },
    transcript: {
      type: [
        {
          speaker: { type: String, enum: ['interviewer', 'candidate'], required: true },
          text: { type: String, default: '' },
          timestamp: { type: Date, default: Date.now },
          questionIndex: { type: Number, default: 0 },
        },
      ],
      default: [],
    },
    interviewType: { type: String, enum: ['behavioral', 'coding', 'mixed', 'resume_jobrole'], default: 'behavioral' },
    interviewMode: { type: String, enum: ['standard', 'conversational'], default: 'standard' },
    language: { type: String, default: '' },
    jobRole: { type: String, default: '' },
    overallScore: { type: Number, default: 0 },
    status: { type: String, enum: ['in_progress', 'completed', 'cancelled'], default: 'in_progress' },
    date: { type: Date, default: Date.now },
    duration: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export default mongoose.model('Interview', interviewSchema);
