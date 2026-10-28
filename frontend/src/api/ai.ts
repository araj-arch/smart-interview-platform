import { ai } from './client';
import type {
  AnswerAnalysisResult,
  EmotionResult,
  ConversationResponse,
  TranscribeResponse,
  SpeakEmotionResult,
} from '../types';

export async function analyzeEmotion(imageBase64: string): Promise<EmotionResult> {
  const { data } = await ai.post<EmotionResult>('/emotion', { image: imageBase64 });
  return data;
}

export async function analyzeAnswer(
  question: string,
  answer: string
): Promise<AnswerAnalysisResult> {
  const { data } = await ai.post<AnswerAnalysisResult>('/analyze-answer', { question, answer });
  return data;
}

export interface FollowUpResult {
  success: boolean;
  followUp: {
    text: string;
    category: string;
    isFollowUp: boolean;
  } | null;
}

export async function generateFollowUp(
  question: string,
  answer: string,
  followUpCount: number = 0
): Promise<FollowUpResult> {
  const { data } = await ai.post<FollowUpResult>('/generate-follow-up', {
    question,
    answer,
    followUpCount,
  });
  return data;
}

export interface CodeExecutionResult {
  success: boolean;
  output: string;
  error: string;
  passed: boolean;
}

export async function executeCode(
  code: string,
  language: string,
  input: string = ''
): Promise<CodeExecutionResult> {
  const { data } = await ai.post<CodeExecutionResult>('/execute-code', {
    code,
    language,
    input,
  });
  return data;
}

export interface SpeakResult {
  success: boolean;
  audio?: string;
  audioFormat?: string;
  visemes?: Array<{ time: number; shape: number }>;
  amplitude?: Array<{ time: number; amplitude: number }>;
  durationMs?: number;
  error?: string;
  message?: string;
  fallback?: boolean;
}

export async function speak(text: string): Promise<SpeakResult> {
  const { data } = await ai.post<SpeakResult>('/speak', { text }, { timeout: 30000 });
  return data;
}

export async function speakWithEmotion(
  text: string,
  emotion: string = 'neutral'
): Promise<SpeakEmotionResult> {
  const { data } = await ai.post<SpeakEmotionResult>(
    '/speak',
    { text, emotion },
    { timeout: 30000 }
  );
  return data;
}

export async function transcribeAudio(audioBlob: Blob): Promise<TranscribeResponse> {
  // STAGE 2: audio upload
  console.log(`[transcribe] Sending blob: type=${audioBlob.type} size=${audioBlob.size} bytes (${(audioBlob.size / 1024).toFixed(1)} KB)`);
  const form = new FormData();
  form.append('file', audioBlob, 'recording.webm'); // must match FastAPI param name: `file`
  let data: TranscribeResponse;
  try {
    const res = await ai.post<TranscribeResponse>('/transcribe', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 30000,
    });
    data = res.data;
  } catch (err) {
    // Surface upload/endpoint failures clearly instead of failing silently
    console.error('[transcribe] Upload or endpoint error:', err);
    throw err;
  }
  console.log('[transcribe] Response:', data);
  return data;
}

export async function converse(payload: {
  question: string;
  answer: string;
  history: Array<{ role: string; content: string }>;
  topic?: string;
  followUpCount?: number;
}): Promise<ConversationResponse> {
  const { data } = await ai.post<ConversationResponse>('/converse', {
    currentQuestion: payload.question,
    candidateAnswer: payload.answer,
    conversationHistory: payload.history,
    plannedQuestions: [],
    questionsAnswered: payload.followUpCount || 0,
  }, { timeout: 120000 });
  return data;
}

export interface StreamSentence {
  type: 'sentence' | 'done' | 'error';
  text?: string;
  index?: number;
  emotion?: string;
  isFollowUp?: boolean;
  done?: boolean;
  nextQuestion?: string;
  message?: string;
}

const AI_BASE = import.meta.env.VITE_AI_URL || 'http://127.0.0.1:8000/api/ai';

export function converseStream(payload: {
  question: string;
  answer: string;
  history: Array<{ role: string; content: string }>;
  topic?: string;
  followUpCount?: number;
}): AsyncGenerator<StreamSentence> {
  return (async function* () {
    const { getToken } = await import('./client');
    const token = getToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const resp = await fetch(`${AI_BASE}/converse-stream`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        currentQuestion: payload.question,
        candidateAnswer: payload.answer,
        conversationHistory: payload.history,
        plannedQuestions: [],
        questionsAnswered: payload.followUpCount || 0,
      }),
    });

    if (!resp.ok) {
      console.error(`converseStream: HTTP ${resp.status}`);
      return;
    }

    const reader = resp.body?.getReader();
    if (!reader) return;
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const parsed = JSON.parse(line.slice(6));
            yield parsed as StreamSentence;
          } catch { /* skip malformed */ }
        }
      }
    }
  })();
}
