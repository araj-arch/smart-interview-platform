import { api, apiLong } from './client';
import type { User, ResumeAnalysis } from '../types';

export interface ResumeUploadResponse {
  success: boolean;
  message: string;
  fileName: string;
  originalName: string;
}

export async function uploadResume(file: File): Promise<ResumeUploadResponse> {
  const form = new FormData();
  form.append('resume', file);
  const { data } = await api.post<ResumeUploadResponse>('/resume/upload', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

export async function getResume(): Promise<{ success: boolean; resume: User['resume'] }> {
  const { data } = await api.get<{ success: boolean; resume: User['resume'] }>('/resume');
  return data;
}

export async function analyzeResume(jdText?: string): Promise<{ success: boolean; analysis: ResumeAnalysis }> {
  const { data } = await apiLong.post<{ success: boolean; analysis: ResumeAnalysis }>('/resume/analyze', { jdText });
  return data;
}
