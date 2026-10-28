import { api } from './client';
import type { User } from '../types';

export interface AuthResponse {
  success: boolean;
  token: string;
  user: User;
}

export async function login(email: string, password: string): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>('/auth/login', { email, password });
  return data;
}

export async function signup(name: string, email: string, password: string): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>('/auth/signup', { name, email, password });
  return data;
}

export async function me(): Promise<User> {
  const { data } = await api.get<{ success: boolean; user: User }>('/auth/me');
  return data.user;
}

export async function demoLogin(
  name: string,
  email: string,
  password: string
): Promise<AuthResponse> {
  try {
    await api.post<AuthResponse>('/auth/signup', { name, email, password });
  } catch {
    // Account likely already exists - fall through to login below.
  }
  return login(email, password);
}
