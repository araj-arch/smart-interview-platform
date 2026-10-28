import { api } from './client';
import type { Feedback, Interview, ConversationResponse, TranscriptEntry } from '../types';
export interface CreateInterviewResponse {
  success: boolean;
  interview: Interview;
}

export async function createInterview(count: number): Promise<CreateInterviewResponse> {
  const { data } = await api.post<CreateInterviewResponse>('/interviews', { count });
  return data;
}

export async function listInterviews(): Promise<{ success: boolean; interviews: Interview[] }> {
  const { data } = await api.get<{ success: boolean; interviews: Interview[] }>('/interviews');
  return data;
}

export async function getInterview(id: string): Promise<{
  success: boolean;
  interview: Interview;
  feedback: Feedback | null;
}> {
  const { data } = await api.get<{
    success: boolean;
    interview: Interview;
    feedback: Feedback | null;
  }>(`/interviews/${id}`);
  return data;
}

export interface CompleteInterviewPayload {
  answers: Array<{
    question?: string;
    answer: string;
    scores: { relevance: number; communication: number; technical: number };
    emotion: string;
    code?: string;
    codeLanguage?: string;
    executionResult?: { output: string; error: string; passed: boolean } | null;
  }>;
  duration: number;
  emotionSummary: {
    totalFrames: number;
    counts: Record<string, number>;
    dominant: string;
  };
  eyeContactSummary: {
    totalFrames: number;
    goodFrames: number;
    goodRatio: number;
  };
  voiceMetrics?: {
    transcript: string;
    wpm: number;
    fillerCount: number;
    detectedFillers: string[];
    speakingTimeMs: number;
  } | null;
  transcript?: TranscriptEntry[];
}

export async function completeInterview(
  id: string,
  payload: CompleteInterviewPayload
): Promise<{ success: boolean; interview: Interview; feedback: Feedback }> {
  const { data } = await api.post<{ success: boolean; interview: Interview; feedback: Feedback }>(
    `/interviews/${id}/complete`,
    payload
  );
  return data;
}

export async function createInterviewWith(
  count: number,
  type: string = 'behavioral',
  language: string = '',
  mode: string = 'standard',
  jobRole: string = ''
): Promise<CreateInterviewResponse> {
  const { data } = await api.post<CreateInterviewResponse>('/interviews', { count, type, language, mode, jobRole });
  return data;
}

export async function checkCSResume(skills: string[]): Promise<{ success: boolean; isCSResume: boolean }> {
  const { data } = await api.post<{ success: boolean; isCSResume: boolean }>('/interviews/action/check-cs-resume', { skills });
  return data;
}

export async function converseViaBackend(payload: {
  question: string;
  answer: string;
  history: Array<{ role: string; content: string }>;
  topic?: string;
  followUpCount?: number;
}): Promise<ConversationResponse> {
  const { data } = await api.post<ConversationResponse>('/interviews/action/converse', {
    question: payload.question,
    answer: payload.answer,
    history: payload.history,
    topic: payload.topic,
    followUpCount: payload.followUpCount,
  }, { timeout: 120000 });
  return data;
}

export async function cancelInterview(id: string): Promise<{ success: boolean; interview: Interview }> {
  const { data } = await api.post<{ success: boolean; interview: Interview }>(`/interviews/${id}/cancel`);
  return data;
}

export async function deleteInterviews(ids: string[]): Promise<{ success: boolean; deletedCount: number }> {
  const { data } = await api.post<{ success: boolean; deletedCount: number }>('/interviews/delete', { ids });
  return data;
}

export async function appendTranscriptEntry(
  id: string,
  entry: { speaker: 'interviewer' | 'candidate'; text: string; questionIndex?: number }
): Promise<{ success: boolean; entry: TranscriptEntry }> {
  const { data } = await api.post<{ success: boolean; entry: TranscriptEntry }>(
    `/interviews/${id}/transcript`,
    entry
  );
  return data;
}

export async function fetchTranscript(
  id: string
): Promise<{ success: boolean; transcript: TranscriptEntry[] }> {
  const { data } = await api.get<{ success: boolean; transcript: TranscriptEntry[] }>(
    `/interviews/${id}/transcript`
  );
  return data;
}
