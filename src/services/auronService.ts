import { envManager } from '../config/env';
import { apiClient } from './apiClient';
import { secureStorage } from './secureStorage';

export type AuronTask =
  | 'summarize'
  | 'extract'
  | 'classify'
  | 'correct'
  | 'analyze'
  | 'ask-document'
  | 'chat';

export type AuronAvailability = 'ready' | 'local_fallback' | 'sleeping' | 'unavailable';

export interface AuronSourceRef {
  page: number;
  section: string;
  excerpt?: string | null;
}

export interface AuronStatusResponse {
  service: string;
  developer: string;
  strategy: string;
  active_model: string;
  remote_inference_enabled: boolean;
  availability: AuronAvailability;
  commercial_safe_models: Array<Record<string, unknown>>;
  blocked_non_commercial_models: Array<Record<string, unknown>>;
  training_data_isolation: string;
}

export interface AuronTaskResponse {
  model: string;
  task: string;
  status: 'completed' | 'partial';
  availability: AuronAvailability;
  fallback_used: boolean;
  result: Record<string, unknown>;
  sources: AuronSourceRef[];
  warnings: string[];
}

export interface AuronRequestPayload {
  document_id?: string;
  text?: string;
  question?: string;
  prompt?: string;
  language?: string;
  options?: Record<string, unknown>;
}

export function resolveAuronApiBase(): string {
  const base = envManager.getApiBaseUrl().trim().replace(/\/+$/, '');
  if (!base) return '/api/v1/auron';
  return `${base}/auron`;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = apiClient.getToken() || (await secureStorage.getToken());
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function getAuronStatus(signal?: AbortSignal): Promise<AuronStatusResponse> {
  const res = await fetch(`${resolveAuronApiBase()}/status`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) {
    throw new Error(`AURON status check failed (${res.status}).`);
  }
  return res.json();
}

export async function runAuronTask(
  task: AuronTask,
  payload: AuronRequestPayload,
  signal?: AbortSignal
): Promise<AuronTaskResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch(`${resolveAuronApiBase()}/${task}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    signal,
  });

  if (res.status === 401) {
    throw new Error('Please sign in to run AURON document analysis.');
  }
  if (res.status === 502 || res.status === 503 || res.status === 504) {
    throw new Error('Model unavailable right now. Please try again shortly.');
  }
  if (!res.ok) {
    let detail = `AURON request failed (${res.status}).`;
    try {
      const errBody = await res.json();
      if (errBody?.detail) detail = String(errBody.detail);
    } catch {
      // keep default sanitized message
    }
    throw new Error(detail);
  }
  return res.json();
}
