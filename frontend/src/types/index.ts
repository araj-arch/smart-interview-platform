export interface User {
  id: string;
  name: string;
  email: string;
  resume: {
    fileName?: string;
    originalName?: string;
    filePath?: string;
    parsed: ResumeData | null;
    parseError?: string;
    analysis?: ResumeAnalysis | null;
  } | null;
  createdAt?: string;
}

export interface ResumeData {
  name: string;
  email: string;
  phone: string;
  skills: string[];
  education: unknown[];
  projects: unknown[];
  experience: unknown[];
}

export interface ResumeAnalysis {
  overall_score: number;
  category_scores: {
    keyword_match: number;
    content_quality: number;
    structure_format: number;
    readability: number;
  };
  summary: string;
  strengths: string[];
  weaknesses: string[];
  missing_keywords: string[];
  matched_keywords: string[];
  common_mistakes: Array<{
    mistake: string;
    location: string;
    severity: 'critical' | 'major' | 'minor';
    fix: string;
  }>;
  formatting_issues: string[];
  content_gaps: string[];
  action_verb_usage: {
    weak_verbs_found: string[];
    suggested_replacements: Record<string, string>;
  };
  redundant_phrases: Array<{ phrase: string; count: number; suggestion: string }>;
  bullet_rewrites: Array<{
    original: string;
    issue: string;
    improved_versions: string[];
  }>;
  section_feedback: {
    summary_section: string;
    experience_section: string;
    skills_section: string;
    education_section: string;
    projects_section?: string;
    missing_sections: string[];
  };
  quick_wins: string[];
  long_term_improvements: string[];
  grammar_issues: Array<{ location: string; issue: string }>;
  ats_parse_warnings: string[];
}

export interface Question {
  _id?: string;
  text: string;
  category: string;
  skill?: string;
  type?: 'behavioral' | 'coding';
  questionId?: string;
  starterCode?: Record<string, string> | null;
  testCases?: Array<{ input: string; expected: string }>;
  isFollowUp?: boolean;
  difficulty?: string;
}

export interface AnswerScores {
  relevance: number;
  communication: number;
  technical: number;
}

export interface Answer {
  questionId?: string | null;
  question: string;
  answer: string;
  scores: AnswerScores;
  emotion: string;
  code?: string;
  codeLanguage?: string;
  executionResult?: {
    output: string;
    error: string;
    passed: boolean;
  } | null;
}

export interface InterviewScores {
  communication: number;
  confidence: number;
  technical: number;
  emotion: number;
  overall: number;
}

export interface Interview {
  _id: string;
  userId: string;
  questions: Question[];
  answers: Answer[];
  scores: InterviewScores;
  emotionSummary: Record<string, unknown>;
  eyeContactSummary: Record<string, unknown>;
  voiceMetrics?: {
    transcript: string;
    wpm: number;
    fillerCount: number;
    detectedFillers: string[];
    speakingTimeMs: number;
  } | null;
  transcript?: TranscriptEntry[];
  interviewType?: 'behavioral' | 'coding' | 'mixed' | 'resume_jobrole';
  interviewMode?: 'standard' | 'conversational';
  language?: string;
  jobRole?: string;
  overallScore: number;
  status: 'in_progress' | 'completed' | 'cancelled';
  date: string;
  duration: number;
}

export interface Feedback {
  _id: string;
  interviewId: string;
  communicationScore: number;
  confidenceScore: number;
  technicalScore: number;
  emotionScore: number;
  overallScore: number;
  strengths: string[];
  weaknesses: string[];
  suggestions: string[];
}

export interface DashboardData {
  total: number;
  averageScore: number;
  highestScore: number;
  latestScore: number;
  dimensionScores: InterviewScores;
  history: Array<{
    id: string;
    date: string;
    overall: number;
    communication: number;
    confidence: number;
    technical: number;
    emotion: number;
  }>;
}

export interface EmotionResult {
  success: boolean;
  faceDetected: boolean;
  emotion: string;
  confidence: number;
  faceDirection: string;
  eyeContact: string;
  gazeHorizontal: number;
  gazeVertical: number;
  message?: string;
}

export interface AnswerAnalysisResult {
  success: boolean;
  relevance: number;
  communication: number;
  technical: number;
  error?: string;
  message?: string;
}

export interface ConversationalTurn {
  question: string;
  answer: string;
  reaction?: string;
  emotion?: string;
  timestamp: number;
}

export interface ConversationResponse {
  success: boolean;
  reaction: string;
  nextQuestion: string | null;
  emotion: string;
  isFollowUp: boolean;
  done: boolean;
  scores?: { relevance: number; communication: number; technical: number };
  error?: string;
}

export interface TranscriptEntry {
  speaker: 'interviewer' | 'candidate';
  text: string;
  timestamp: number | string;
  questionIndex?: number;
  failed?: boolean;
}

export interface TranscribeResponse {
  success: boolean;
  transcript: string;
  confidence: number;
  error?: string;
}

export interface SpeakEmotionResult {
  success: boolean;
  audio?: string;
  audioFormat?: string;
  visemes?: Array<{ time: number; shape: number }>;
  durationMs?: number;
  emotion?: string;
  voiceId?: string;
  amplitude?: Array<{ time: number; amplitude: number }>;
  error?: string;
  message?: string;
  fallback?: boolean;
}
