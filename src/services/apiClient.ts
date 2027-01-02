import { envManager, REQUEST_TIMEOUT_MS } from '../config/env';
import { secureStorage } from './secureStorage';
import {
  BackendDocument,
  BackendJob,
  BackendRegisterPayload,
  BackendTokenResponse,
  CloudProjectDetail,
  CloudProjectSummary,
  NotificationListResponse,
  NotificationPreferences,
  UserEntitlements,
  UserUiConfig,
  UserUsageMetrics,
  WorkspaceChatMessageItem,
  WorkspaceInvitationItem,
  WorkspaceMemberItem,
  WorkspaceSharedDocumentItem,
  WorkspaceSummary,
} from '../types';

export class ApiError extends Error {
  public readonly status: number;
  public readonly detail: unknown;

  constructor(message: string, status: number, detail?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
  }
}

type SessionExpiredListener = (reason: string) => void;

const RETRYABLE_STATUSES = new Set([502, 503, 504]);

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeUserErrorText(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  if (
    /traceback\s*\(most recent call last\)|sqlalchemy\.|psycopg2\.|asyncpg\.|select\s+.+\s+from\s+|insert\s+into\s+|file\s+"[^"]+\.py"/i.test(
      trimmed
    )
  ) {
    return 'Server encountered an unexpected error. Please try again shortly.';
  }
  return trimmed.slice(0, 320);
}

function extractApiErrorMessage(body: unknown, status: number, fallback: string): string {
  if (status === 413) {
    return 'File exceeds maximum upload size allowed by your plan or server.';
  }
  if (status === 429) {
    return 'Too many requests. Please wait a moment and try again.';
  }
  if (status >= 500) {
    return 'Server encountered an unexpected error. Please try again shortly.';
  }

  if (isRecord(body)) {
    if (typeof body.detail === 'string' && body.detail.trim()) {
      return sanitizeUserErrorText(body.detail);
    }

    if (Array.isArray(body.detail) && body.detail.length > 0) {
      const formatted = body.detail
        .map((item) => {
          if (!isRecord(item)) return '';
          const msg =
            typeof item.msg === 'string' && item.msg.trim()
              ? item.msg.trim()
              : typeof item.message === 'string' && item.message.trim()
                ? item.message.trim()
                : '';
          if (!msg) return '';
          const locParts = Array.isArray(item.loc)
            ? item.loc
              .filter((part, idx) => {
                const text = String(part ?? '').trim();
                if (!text) return false;
                if (idx === 0 && (text === 'body' || text === 'query' || text === 'path')) return false;
                return true;
              })
              .map((part) => String(part).trim())
            : [];
          return locParts.length > 0 ? `${locParts.join('.')}: ${msg}` : msg;
        })
        .filter(Boolean)
        .join('; ');

      if (formatted) {
        return sanitizeUserErrorText(formatted);
      }
    }

    if (isRecord(body.detail) && typeof body.detail.message === 'string' && body.detail.message.trim()) {
      return sanitizeUserErrorText(body.detail.message);
    }

    if (typeof body.message === 'string' && body.message.trim()) {
      return sanitizeUserErrorText(body.message);
    }
  }

  if (status === 400) return 'Invalid request parameters.';
  if (status === 403) return 'Access denied for this resource or action.';
  if (status === 404) return 'Requested resource was not found.';
  if (status === 409) return 'Conflict detected: the resource was modified concurrently.';

  return fallback;
}

function canonicalStringify(value: unknown, depth = 0): string {
  if (depth > 8 || value === null || value === undefined) return String(value);
  if (typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalStringify(item, depth + 1)).join(',')}]`;
  }
  const keys = Object.keys(value as Record<string, unknown>).sort();
  return `{${keys
    .map((k) => `${JSON.stringify(k)}:${canonicalStringify((value as Record<string, unknown>)[k], depth + 1)}`)
    .join(',')}}`;
}

function computePayloadDigest(value: unknown): string {
  const input = canonicalStringify(value);
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

async function computeFileIdentityKey(file: File): Promise<string> {
  const SLICE_BYTES = 64 * 1024;
  const parts: Uint8Array[] = [];
  const metaBytes = new TextEncoder().encode(
    `${file.name}|${file.size}|${file.lastModified}|${file.type || ''}|`
  );
  parts.push(metaBytes);

  if (typeof file.slice === 'function' && file.size > 0) {
    const ranges: Array<[number, number]> = [[0, Math.min(file.size, SLICE_BYTES)]];
    if (file.size > SLICE_BYTES * 2) {
      const midStart = Math.max(SLICE_BYTES, Math.floor(file.size / 2 - SLICE_BYTES / 2));
      ranges.push([midStart, Math.min(file.size, midStart + SLICE_BYTES)]);
    }
    if (file.size > SLICE_BYTES) {
      ranges.push([Math.max(0, file.size - SLICE_BYTES), file.size]);
    }
    for (const [start, end] of ranges) {
      try {
        const buf = await file.slice(start, end).arrayBuffer();
        parts.push(new Uint8Array(buf));
      } catch {
        // fallback cleanly using metadata
      }
    }
  }

  const totalLen = parts.reduce((acc, p) => acc + p.byteLength, 0);
  const merged = new Uint8Array(totalLen);
  let offset = 0;
  for (const p of parts) {
    merged.set(p, offset);
    offset += p.byteLength;
  }

  try {
    if (typeof crypto !== 'undefined' && crypto.subtle?.digest) {
      const digest = await crypto.subtle.digest('SHA-256', merged);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
        .slice(0, 32);
    }
  } catch {
    // fallback to fast deterministic hash
  }

  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < merged.length; i++) {
    h1 ^= merged[i];
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= merged[i] ^ (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}_${file.size}`;
}

function assertRecord(value: unknown, context: string): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new ApiError(`Invalid server response for ${context}: expected object.`, 502);
  }
  return value;
}

function assertArray(value: unknown, context: string): unknown[] {
  if (!Array.isArray(value)) {
    throw new ApiError(`Invalid server response for ${context}: expected list.`, 502);
  }
  return value;
}

function assertNonEmptyString(value: unknown, field: string, context: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ApiError(`Invalid server response for ${context}: missing "${field}".`, 502);
  }
  return value;
}

function validateTokenResponse(data: unknown, context: string): BackendTokenResponse {
  const obj = assertRecord(data, context);
  assertNonEmptyString(obj.access_token, 'access_token', context);
  assertNonEmptyString(obj.user_id, 'user_id', context);
  assertNonEmptyString(obj.org_id, 'org_id', context);
  assertNonEmptyString(obj.email, 'email', context);
  return obj as unknown as BackendTokenResponse;
}

function validateDocumentShape(data: unknown, context: string): BackendDocument {
  const obj = assertRecord(data, context);
  assertNonEmptyString(obj.id, 'id', context);
  assertNonEmptyString(obj.filename, 'filename', context);
  return obj as unknown as BackendDocument;
}

function validateProjectSummaryShape(data: unknown, context: string): CloudProjectSummary {
  const obj = assertRecord(data, context);
  assertNonEmptyString(obj.id, 'id', context);
  assertNonEmptyString(obj.title, 'title', context);
  if (obj.project_type !== undefined && typeof obj.project_type !== 'string') {
    throw new ApiError(`Invalid server response for ${context}: invalid "project_type".`, 502);
  }
  if (obj.version !== undefined && typeof obj.version !== 'number') {
    throw new ApiError(`Invalid server response for ${context}: invalid "version".`, 502);
  }
  return obj as unknown as CloudProjectSummary;
}

function validateProjectDetailShape(data: unknown, context: string): CloudProjectDetail {
  const summary = validateProjectSummaryShape(data, context);
  return summary as CloudProjectDetail;
}

function validateBackendJobShape(data: unknown, context: string): BackendJob {
  const obj = assertRecord(data, context);
  assertNonEmptyString(obj.id, 'id', context);
  assertNonEmptyString(obj.status, 'status', context);
  return obj as unknown as BackendJob;
}

function validateNotificationListShape(data: unknown): NotificationListResponse {
  const obj = assertRecord(data, 'notifications');
  assertArray(obj.items, 'notifications.items');
  if (typeof obj.unread_count !== 'number') {
    throw new ApiError('Invalid server response for notifications: missing "unread_count".', 502);
  }
  return obj as unknown as NotificationListResponse;
}

export class OmniDocMobileApiClient {
  private token: string | null = null;
  private onSessionExpired: SessionExpiredListener | null = null;
  private readonly inFlightMutations = new Map<string, Promise<unknown>>();

  public setToken(token: string | null): void {
    this.token = token;
  }

  public getToken(): string | null {
    return this.token;
  }

  public setSessionExpiredHandler(handler: SessionExpiredListener | null): void {
    this.onSessionExpired = handler;
  }

  public getBaseUrl(): string {
    return envManager.getApiBaseUrl();
  }

  private runDedupedMutation<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const existing = this.inFlightMutations.get(key);
    if (existing) {
      return existing as Promise<T>;
    }
    const promise = fn().finally(() => {
      if (this.inFlightMutations.get(key) === promise) {
        this.inFlightMutations.delete(key);
      }
    });
    this.inFlightMutations.set(key, promise);
    return promise;
  }

  private async buildHeaders(extra?: Record<string, string>, includeJson = true): Promise<Record<string, string>> {
    const headers: Record<string, string> = {};
    if (includeJson) {
      headers['Content-Type'] = 'application/json';
    }
    const token = this.token || (await secureStorage.getToken());
    if (token) {
      this.token = token;
      headers['Authorization'] = `Bearer ${token}`;
    }
    if (extra) {
      Object.assign(headers, extra);
    }
    return headers;
  }

  private async requestJson<T>(
    path: string,
    init: RequestInit = {},
    options: { skipAuth?: boolean; retries?: number; timeoutMs?: number; signal?: AbortSignal } = {}
  ): Promise<T> {
    const externalSignal = options.signal ?? init.signal ?? undefined;
    if (externalSignal?.aborted) {
      throw new ApiError('Request cancelled.', 0);
    }

    const method = (init.method || 'GET').toUpperCase();
    const maxRetries = options.retries ?? (method === 'GET' ? 2 : 0);
    const timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;
    const baseUrl = this.getBaseUrl();
    const url = path.startsWith('http') ? path : `${baseUrl}${path}`;

    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      if (externalSignal?.aborted) {
        throw new ApiError('Request cancelled.', 0);
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort('timeout'), timeoutMs);
      const onExternalAbort = () => controller.abort('cancelled');
      externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

      try {
        const headers = options.skipAuth
          ? { 'Content-Type': 'application/json', ...(init.headers as Record<string, string> | undefined) }
          : await this.buildHeaders(init.headers as Record<string, string> | undefined);

        const res = await fetch(url, {
          ...init,
          headers,
          signal: controller.signal,
        });

        if (res.status === 401 && !options.skipAuth) {
          this.token = null;
          await secureStorage.clearAll();
          this.onSessionExpired?.('Your session expired or was revoked. Please sign in again.');
          throw new ApiError('Session expired or unauthorized', 401);
        }

        if (!res.ok) {
          const body = await res.json().catch(() => ({ detail: res.statusText }));
          const message = extractApiErrorMessage(body, res.status, `HTTP ${res.status}: ${res.statusText}`);

          if (RETRYABLE_STATUSES.has(res.status) && attempt < maxRetries) {
            await sleep(300 * Math.pow(2, attempt));
            continue;
          }
          throw new ApiError(message, res.status, body?.detail ?? body);
        }

        const text = await res.text();
        if (externalSignal?.aborted) {
          throw new ApiError('Request cancelled.', 0);
        }
        if (controller.signal.aborted) {
          throw new ApiError('Request timed out. Check your network connection.', 0);
        }
        if (!text) return {} as T;
        try {
          return JSON.parse(text) as T;
        } catch {
          throw new ApiError('Server returned malformed JSON response.', 502);
        }
      } catch (err: any) {
        if (err instanceof ApiError) {
          throw err;
        }
        if (externalSignal?.aborted || controller.signal.reason === 'cancelled') {
          throw new ApiError('Request cancelled.', 0);
        }
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          throw new ApiError('Network unavailable. Check your internet connection and retry.', 0);
        }
        const isTimeout =
          controller.signal.reason === 'timeout' || err?.name === 'AbortError' || controller.signal.aborted;
        lastError = new ApiError(
          isTimeout
            ? 'Request timed out. Check your network connection.'
            : sanitizeUserErrorText(err?.message || '') || 'Network request failed',
          0
        );
        if (attempt < maxRetries && !isTimeout) {
          await sleep(300 * Math.pow(2, attempt));
          continue;
        }
        throw lastError;
      } finally {
        clearTimeout(timer);
        externalSignal?.removeEventListener('abort', onExternalAbort);
      }
    }

    throw lastError || new ApiError('Request failed', 0);
  }

  // --- Health ---

  public async getHealth(
    customBaseUrl?: string,
    signal?: AbortSignal
  ): Promise<{ status: string; platform?: string; version?: string }> {
    const base = (customBaseUrl || this.getBaseUrl()).replace(/\/+$/, '');
    try {
      const res = await this.requestJson(
        `${base}/health`,
        {},
        { skipAuth: true, retries: 0, timeoutMs: 6000, signal }
      );
      const obj = assertRecord(res, 'health');
      assertNonEmptyString(obj.status, 'status', 'health');
      return obj as { status: string; platform?: string; version?: string };
    } catch (err) {
      if (signal?.aborted) throw err;
      const root = base.replace(/\/api\/v1$/, '');
      const res = await this.requestJson(
        `${root}/health`,
        {},
        { skipAuth: true, retries: 0, timeoutMs: 6000, signal }
      );
      const obj = assertRecord(res, 'health');
      assertNonEmptyString(obj.status, 'status', 'health');
      return obj as { status: string; platform?: string; version?: string };
    }
  }

  // --- Authentication ---

  public async register(payload: BackendRegisterPayload, signal?: AbortSignal): Promise<any> {
    const key = `POST:/auth/register:${payload.email.trim().toLowerCase()}`;
    return this.runDedupedMutation(key, async () => {
      const res = await this.requestJson(
        '/auth/register',
        {
          method: 'POST',
          body: JSON.stringify({
            ...payload,
            organization_name: payload.organization_name?.trim() || `${payload.full_name}'s Workspace`,
            terms_version: payload.terms_version || '2026.1',
            privacy_version: payload.privacy_version || '2026.1',
            ai_consent_version: payload.ai_consent_version || '2026.1',
          }),
        },
        { skipAuth: true, signal }
      );
      return assertRecord(res, 'register');
    });
  }

  public async login(email: string, password: string, signal?: AbortSignal): Promise<BackendTokenResponse> {
    const normalizedEmail = email.trim().toLowerCase();
    return this.runDedupedMutation(`POST:/auth/login:${normalizedEmail}`, async () => {
      const res = await this.requestJson<BackendTokenResponse>(
        '/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ email: normalizedEmail, password }),
        },
        { skipAuth: true, signal }
      );
      const validated = validateTokenResponse(res, 'login');
      this.token = validated.access_token;
      return validated;
    });
  }

  public async adminLogin(email: string, password: string, signal?: AbortSignal): Promise<BackendTokenResponse> {
    const normalizedEmail = email.trim().toLowerCase();
    return this.runDedupedMutation(`POST:/admin/auth/login:${normalizedEmail}`, async () => {
      const res = await this.requestJson<BackendTokenResponse>(
        '/admin/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ email: normalizedEmail, password }),
        },
        { skipAuth: true, signal }
      );
      const validated = validateTokenResponse(res, 'adminLogin');
      this.token = validated.access_token;
      return validated;
    });
  }

  public async logout(): Promise<void> {
    return this.runDedupedMutation('POST:/auth/logout', async () => {
      try {
        if (this.token) {
          await this.requestJson('/auth/logout', { method: 'POST' }, { retries: 0, timeoutMs: 5000 });
        }
      } finally {
        this.token = null;
      }
    });
  }

  public async createMobileAuthCode(
    redirectUri = 'omnidoc://auth/callback',
    signal?: AbortSignal
  ): Promise<{ code: string; expires_in: number; redirect_uri: string }> {
    const res = await this.requestJson(
      '/auth/mobile-code',
      {
        method: 'POST',
        body: JSON.stringify({ redirect_uri: redirectUri }),
      },
      { retries: 0, signal }
    );
    const obj = assertRecord(res, 'createMobileAuthCode');
    assertNonEmptyString(obj.code, 'code', 'createMobileAuthCode');
    return obj as { code: string; expires_in: number; redirect_uri: string };
  }

  public async exchangeMobileAuthCode(
    code: string,
    redirectUri = 'omnidoc://auth/callback',
    signal?: AbortSignal
  ): Promise<BackendTokenResponse> {
    const cleanCode = code.trim();
    if (!cleanCode) {
      throw new ApiError('Authorization code is required.', 400);
    }
    return this.runDedupedMutation(`POST:/auth/mobile-code/exchange:${cleanCode.slice(0, 12)}`, async () => {
      const res = await this.requestJson<BackendTokenResponse>(
        '/auth/mobile-code/exchange',
        {
          method: 'POST',
          body: JSON.stringify({ code: cleanCode, redirect_uri: redirectUri }),
        },
        { skipAuth: true, retries: 0, signal }
      );
      const validated = validateTokenResponse(res, 'exchangeMobileAuthCode');
      this.token = validated.access_token;
      return validated;
    });
  }

  public async getMe(signal?: AbortSignal): Promise<any> {
    const res = await this.requestJson('/auth/me', {}, { signal });
    const obj = assertRecord(res, 'getMe');
    assertNonEmptyString(obj.id, 'id', 'getMe');
    assertNonEmptyString(obj.email, 'email', 'getMe');
    return obj;
  }

  public async forgotPassword(email: string, signal?: AbortSignal): Promise<{ status: string; message: string }> {
    const normalizedEmail = email.trim().toLowerCase();
    return this.runDedupedMutation(`POST:/auth/forgot-password:${normalizedEmail}`, async () => {
      const res = await this.requestJson(
        '/auth/forgot-password',
        { method: 'POST', body: JSON.stringify({ email: normalizedEmail }) },
        { skipAuth: true, signal }
      );
      return assertRecord(res, 'forgotPassword') as { status: string; message: string };
    });
  }

  public async resetPassword(
    token: string,
    newPassword: string,
    signal?: AbortSignal
  ): Promise<{ status: string; message: string }> {
    return this.runDedupedMutation(`POST:/auth/reset-password:${token.trim()}`, async () => {
      const res = await this.requestJson(
        '/auth/reset-password',
        { method: 'POST', body: JSON.stringify({ token: token.trim(), new_password: newPassword }) },
        { skipAuth: true, signal }
      );
      return assertRecord(res, 'resetPassword') as { status: string; message: string };
    });
  }

  public async getConsentHistory(signal?: AbortSignal): Promise<any[]> {
    const res = await this.requestJson('/auth/consent/history', {}, { signal });
    return assertArray(res, 'consentHistory');
  }

  public async grantConsent(
    payload: { ai_consent?: boolean; marketing_consent?: boolean },
    signal?: AbortSignal
  ): Promise<any> {
    const key = `POST:/auth/consent/grant:${Boolean(payload.ai_consent)}:${Boolean(payload.marketing_consent)}`;
    return this.runDedupedMutation(key, async () => {
      const res = await this.requestJson(
        '/auth/consent/grant',
        {
          method: 'POST',
          body: JSON.stringify({
            terms_version: '2026.1',
            privacy_version: '2026.1',
            ai_consent_version: '2026.1',
            ...payload,
          }),
        },
        { signal }
      );
      return assertRecord(res, 'grantConsent');
    });
  }

  public async withdrawConsent(consentType: string, signal?: AbortSignal): Promise<any> {
    return this.runDedupedMutation(`POST:/auth/consent/withdraw:${consentType}`, async () => {
      const res = await this.requestJson(
        '/auth/consent/withdraw',
        {
          method: 'POST',
          body: JSON.stringify({ consent_type: consentType }),
        },
        { signal }
      );
      return assertRecord(res, 'withdrawConsent');
    });
  }

  // --- User Portal & Settings ---

  public async getEntitlements(signal?: AbortSignal): Promise<UserEntitlements> {
    const res = await this.requestJson('/users/me/entitlements', {}, { signal });
    return assertRecord(res, 'entitlements') as unknown as UserEntitlements;
  }

  public async getUsage(signal?: AbortSignal): Promise<UserUsageMetrics> {
    const res = await this.requestJson('/users/me/usage', {}, { signal });
    return assertRecord(res, 'usage') as unknown as UserUsageMetrics;
  }

  public async getSubscription(signal?: AbortSignal): Promise<any> {
    const res = await this.requestJson('/users/me/subscription', {}, { signal });
    return assertRecord(res, 'subscription');
  }

  public async getUiConfig(signal?: AbortSignal): Promise<UserUiConfig> {
    const res = await this.requestJson('/users/me/ui-config', {}, { signal });
    return assertRecord(res, 'uiConfig') as unknown as UserUiConfig;
  }

  public async updateProfile(fullName: string, signal?: AbortSignal): Promise<any> {
    const trimmed = fullName.trim();
    return this.runDedupedMutation(`PUT:/users/me:${trimmed}`, async () => {
      const res = await this.requestJson(
        '/users/me',
        {
          method: 'PUT',
          body: JSON.stringify({ full_name: trimmed }),
        },
        { signal }
      );
      return assertRecord(res, 'updateProfile');
    });
  }

  public async changePassword(
    currentPassword: string,
    newPassword: string,
    signal?: AbortSignal
  ): Promise<{ status: string; message: string; access_token?: string }> {
    return this.runDedupedMutation('POST:/users/me/change-password', async () => {
      const res = await this.requestJson<{ status: string; message: string; access_token?: string }>(
        '/users/me/change-password',
        {
          method: 'POST',
          body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
        },
        { signal }
      );
      const obj = assertRecord(res, 'changePassword') as {
        status: string;
        message: string;
        access_token?: string;
      };
      if (obj.access_token) {
        this.token = obj.access_token;
        await secureStorage.updateToken(obj.access_token);
      }
      return obj;
    });
  }

  public async exportMyData(signal?: AbortSignal): Promise<any> {
    const res = await this.requestJson('/users/me/export', {}, { timeoutMs: 60000, signal });
    return assertRecord(res, 'exportMyData');
  }

  public async deleteAccount(signal?: AbortSignal): Promise<any> {
    return this.runDedupedMutation('DELETE:/users/me', async () => {
      const res = await this.requestJson('/users/me', { method: 'DELETE' }, { signal });
      return assertRecord(res, 'deleteAccount');
    });
  }

  public async getApiKeys(signal?: AbortSignal): Promise<any[]> {
    const res = await this.requestJson('/developer/keys', {}, { signal });
    return assertArray(res, 'apiKeys');
  }

  public async createApiKey(name: string, scopes?: string, signal?: AbortSignal): Promise<any> {
    const key = `POST:/developer/keys:${name.trim()}:${scopes || ''}`;
    return this.runDedupedMutation(key, async () => {
      const res = await this.requestJson(
        '/developer/keys',
        {
          method: 'POST',
          body: JSON.stringify({ name, scopes }),
        },
        { signal }
      );
      return assertRecord(res, 'createApiKey');
    });
  }

  public async revokeApiKey(keyId: string, signal?: AbortSignal): Promise<void> {
    await this.runDedupedMutation(`DELETE:/developer/keys/${keyId}`, async () => {
      await this.requestJson(`/developer/keys/${encodeURIComponent(keyId)}`, { method: 'DELETE' }, { signal });
    });
  }

  // --- Documents ---

  public async listDocuments(signal?: AbortSignal): Promise<BackendDocument[]> {
    const res = await this.requestJson('/documents', {}, { signal });
    return assertArray(res, 'listDocuments').map((item, idx) =>
      validateDocumentShape(item, `listDocuments[${idx}]`)
    );
  }

  public async getDocument(documentId: string, signal?: AbortSignal): Promise<BackendDocument> {
    const res = await this.requestJson(`/documents/${encodeURIComponent(documentId)}`, {}, { signal });
    return validateDocumentShape(res, 'getDocument');
  }

  public async uploadDocument(
    file: File,
    onProgress?: (percent: number) => void,
    signal?: AbortSignal,
    options?: { allowDuplicate?: boolean }
  ): Promise<BackendDocument> {
    if (signal?.aborted) {
      throw new ApiError('Upload cancelled.', 0);
    }

    const executeUpload = async (): Promise<BackendDocument> => {
      const token = this.token || (await secureStorage.getToken());
      const url = `${this.getBaseUrl()}/documents/upload`;
      const formData = new FormData();
      formData.append('file', file, file.name);

      // Use XHR when available in browser/WebView to expose genuine upload progress events
      if (typeof XMLHttpRequest !== 'undefined' && onProgress) {
        return new Promise<BackendDocument>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          let settled = false;

          const cleanup = () => {
            signal?.removeEventListener('abort', onAbort);
          };

          const onAbort = () => {
            if (!settled) {
              xhr.abort();
            }
          };

          if (signal) {
            if (signal.aborted) {
              reject(new ApiError('Upload cancelled.', 0));
              return;
            }
            signal.addEventListener('abort', onAbort, { once: true });
          }

          xhr.open('POST', url, true);
          xhr.timeout = Math.max(REQUEST_TIMEOUT_MS, 120000);
          if (token) {
            xhr.setRequestHeader('Authorization', `Bearer ${token}`);
          }
          xhr.upload.onprogress = (ev) => {
            if (ev.lengthComputable && ev.total > 0) {
              onProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
            }
          };
          xhr.onload = () => {
            settled = true;
            cleanup();
            if (xhr.status === 401) {
              this.token = null;
              secureStorage.clearAll().catch(() => { });
              this.onSessionExpired?.('Session expired during upload. Please sign in again.');
              reject(new ApiError('Unauthorized', 401));
              return;
            }
            let parsed: any = null;
            try {
              parsed = JSON.parse(xhr.responseText || '{}');
            } catch {
              parsed = { detail: xhr.statusText };
            }
            if (xhr.status >= 200 && xhr.status < 300) {
              try {
                const validated = validateDocumentShape(parsed, 'uploadDocument');
                onProgress(100);
                resolve(validated);
              } catch (validationErr) {
                reject(validationErr);
              }
            } else {
              reject(
                new ApiError(
                  extractApiErrorMessage(parsed, xhr.status, `Upload failed (${xhr.status})`),
                  xhr.status,
                  parsed
                )
              );
            }
          };
          xhr.onabort = () => {
            settled = true;
            cleanup();
            reject(new ApiError('Upload cancelled.', 0));
          };
          xhr.onerror = () => {
            settled = true;
            cleanup();
            reject(new ApiError('Network error during document upload.', 0));
          };
          xhr.ontimeout = () => {
            settled = true;
            cleanup();
            reject(new ApiError('Upload timed out. Check connection stability.', 0));
          };
          xhr.send(formData);
        });
      }

      const controller = new AbortController();
      const timeoutMs = Math.max(REQUEST_TIMEOUT_MS, 120000);
      const timer = setTimeout(() => controller.abort('timeout'), timeoutMs);
      const onExternalAbort = () => controller.abort('cancelled');
      signal?.addEventListener('abort', onExternalAbort, { once: true });

      try {
        const headers: Record<string, string> = {};
        if (token) headers['Authorization'] = `Bearer ${token}`;
        const res = await fetch(url, { method: 'POST', headers, body: formData, signal: controller.signal });

        if (res.status === 401) {
          this.token = null;
          await secureStorage.clearAll();
          this.onSessionExpired?.('Session expired during upload.');
          throw new ApiError('Unauthorized', 401);
        }
        if (!res.ok) {
          const body = await res.json().catch(() => ({ detail: res.statusText }));
          throw new ApiError(extractApiErrorMessage(body, res.status, 'Upload failed'), res.status, body);
        }
        const json = await res.json().catch(() => null);
        const validated = validateDocumentShape(json, 'uploadDocument');
        onProgress?.(100);
        return validated;
      } catch (err: any) {
        if (err instanceof ApiError) throw err;
        if (signal?.aborted || controller.signal.reason === 'cancelled') {
          throw new ApiError('Upload cancelled.', 0);
        }
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          throw new ApiError('Network unavailable during upload.', 0);
        }
        if (err?.name === 'AbortError' || controller.signal.aborted) {
          throw new ApiError('Upload timed out. Check connection stability.', 0);
        }
        throw new ApiError(sanitizeUserErrorText(err?.message || '') || 'Upload failed', 0);
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onExternalAbort);
      }
    };

    if (signal || options?.allowDuplicate) {
      return executeUpload();
    }
    const fingerprint = await computeFileIdentityKey(file);
    const dedupeKey = `POST:/documents/upload:${fingerprint}`;
    return this.runDedupedMutation(dedupeKey, executeUpload);
  }

  public async downloadDocument(
    documentId: string,
    onProgress?: (percent: number) => void,
    signal?: AbortSignal
  ): Promise<Blob> {
    if (signal?.aborted) {
      throw new ApiError('Document download cancelled.', 0);
    }

    const token = this.token || (await secureStorage.getToken());
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const controller = new AbortController();
    const timeoutMs = Math.max(REQUEST_TIMEOUT_MS, 120000);
    const timer = setTimeout(() => controller.abort('timeout'), timeoutMs);
    const onExternalAbort = () => controller.abort('cancelled');
    signal?.addEventListener('abort', onExternalAbort, { once: true });

    try {
      const res = await fetch(`${this.getBaseUrl()}/documents/${encodeURIComponent(documentId)}/download`, {
        headers,
        signal: controller.signal,
      });

      if (res.status === 401) {
        this.token = null;
        await secureStorage.clearAll();
        this.onSessionExpired?.('Session expired. Please sign in again.');
        throw new ApiError('Unauthorized', 401);
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: res.statusText }));
        throw new ApiError(
          extractApiErrorMessage(err, res.status, 'Document download failed'),
          res.status,
          (isRecord(err) ? err.detail : undefined) ?? err
        );
      }

      const contentType = res.headers.get('content-type') || 'application/octet-stream';

      if (res.body && typeof res.body.getReader === 'function') {
        const reader = res.body.getReader();
        const rawLength = res.headers.get('content-length');
        const totalBytes = rawLength ? Number(rawLength) : 0;
        const hasKnownLength = Number.isFinite(totalBytes) && totalBytes > 0;
        const chunks: BlobPart[] = [];
        let receivedBytes = 0;

        try {
          while (true) {
            if (signal?.aborted || controller.signal.aborted) {
              await reader.cancel().catch(() => { });
              throw new ApiError(
                signal?.aborted ? 'Document download cancelled.' : 'Document download timed out.',
                0
              );
            }
            const { done, value } = await reader.read();
            if (done) break;
            if (value && value.byteLength > 0) {
              chunks.push(new Uint8Array(value));
              receivedBytes += value.byteLength;
              if (onProgress) {
                if (hasKnownLength) {
                  onProgress(Math.min(99, Math.round((receivedBytes / totalBytes) * 100)));
                } else {
                  const estimated = Math.min(
                    95,
                    Math.max(5, Math.round((receivedBytes / (receivedBytes + 65536)) * 100))
                  );
                  onProgress(estimated);
                }
              }
            }
          }
        } finally {
          reader.releaseLock();
        }

        onProgress?.(100);
        return new Blob(chunks, { type: contentType });
      }

      const blob = await res.blob();
      onProgress?.(100);
      return blob;
    } catch (err: any) {
      if (err instanceof ApiError) throw err;
      if (signal?.aborted) {
        throw new ApiError('Document download cancelled.', 0);
      }
      if (err?.name === 'AbortError' || controller.signal.aborted) {
        throw new ApiError('Document download timed out.', 0);
      }
      throw new ApiError(err?.message || 'Document download failed', 0);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onExternalAbort);
    }
  }

  public async deleteDocument(documentId: string, signal?: AbortSignal): Promise<any> {
    return this.runDedupedMutation(`DELETE:/documents/${documentId}`, async () => {
      return this.requestJson(`/documents/${encodeURIComponent(documentId)}`, { method: 'DELETE' }, { signal });
    });
  }

  public async renameDocument(
    documentId: string,
    filename: string,
    signal?: AbortSignal
  ): Promise<BackendDocument> {
    const cleanName = filename.trim();
    if (!cleanName) {
      throw new ApiError('Filename cannot be blank.', 422);
    }
    return this.runDedupedMutation(`PATCH:/documents/${documentId}:${cleanName}`, async () => {
      const res = await this.requestJson(
        `/documents/${encodeURIComponent(documentId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ filename: cleanName }),
        },
        { signal }
      );
      return validateDocumentShape(res, 'renameDocument');
    });
  }

  // --- Cloud Projects ---

  public async listProjects(signal?: AbortSignal): Promise<CloudProjectSummary[]> {
    const res = await this.requestJson('/projects', {}, { signal });
    return assertArray(res, 'listProjects').map((item, idx) =>
      validateProjectSummaryShape(item, `listProjects[${idx}]`)
    );
  }

  public async getProject(projectId: string, signal?: AbortSignal): Promise<CloudProjectDetail> {
    const res = await this.requestJson(`/projects/${encodeURIComponent(projectId)}`, {}, { signal });
    return validateProjectDetailShape(res, 'getProject');
  }

  public async createProject(
    payload: {
      client_id?: string;
      title: string;
      project_type: 'pdf' | 'docx' | 'slides' | 'sheets' | 'image' | 'ocr';
      data: any;
      tags?: string[];
      note?: string;
    },
    signal?: AbortSignal
  ): Promise<CloudProjectDetail> {
    const digest = computePayloadDigest({ data: payload.data, tags: payload.tags, note: payload.note });
    const key = `POST:/projects:${payload.project_type}:${payload.title.trim()}:${payload.client_id || ''}:${digest}`;
    return this.runDedupedMutation(key, async () => {
      const res = await this.requestJson(
        '/projects',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
        { signal }
      );
      return validateProjectDetailShape(res, 'createProject');
    });
  }

  public async updateProject(
    projectId: string,
    payload: { title?: string; data?: any; note?: string; expected_version?: number; force_overwrite?: boolean },
    signal?: AbortSignal
  ): Promise<CloudProjectDetail> {
    const digest = computePayloadDigest({
      data: payload.data,
      note: payload.note,
      force: payload.force_overwrite,
    });
    const key = `PUT:/projects/${projectId}:${payload.expected_version ?? 'any'}:${payload.title ?? ''}:${digest}`;
    return this.runDedupedMutation(key, async () => {
      const res = await this.requestJson(
        `/projects/${encodeURIComponent(projectId)}`,
        {
          method: 'PUT',
          body: JSON.stringify(payload),
        },
        { signal }
      );
      return validateProjectDetailShape(res, 'updateProject');
    });
  }

  public async renameProject(
    projectId: string,
    title: string,
    expectedVersion?: number,
    signal?: AbortSignal
  ): Promise<CloudProjectSummary> {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      throw new ApiError('Project title cannot be empty.', 400);
    }
    const key = `PATCH:/projects/${projectId}/rename:${trimmedTitle}:${expectedVersion ?? 'any'}`;
    return this.runDedupedMutation(key, async () => {
      const body: { title: string; expected_version?: number } = { title: trimmedTitle };
      if (expectedVersion !== undefined) {
        body.expected_version = expectedVersion;
      }
      const res = await this.requestJson(
        `/projects/${encodeURIComponent(projectId)}/rename`,
        {
          method: 'PATCH',
          body: JSON.stringify(body),
        },
        { signal }
      );
      return validateProjectSummaryShape(res, 'renameProject');
    });
  }

  public async deleteProject(projectId: string, signal?: AbortSignal): Promise<any> {
    return this.runDedupedMutation(`DELETE:/projects/${projectId}`, async () => {
      return this.requestJson(`/projects/${encodeURIComponent(projectId)}`, { method: 'DELETE' }, { signal });
    });
  }

  // --- Jobs & Tools ---

  public async listJobs(signal?: AbortSignal): Promise<BackendJob[]> {
    const res = await this.requestJson('/jobs', {}, { signal });
    return assertArray(res, 'listJobs').map((item, idx) => validateBackendJobShape(item, `listJobs[${idx}]`));
  }

  public async submitJob(
    title: string,
    objective: string,
    documentIds: string[],
    mode = 'hybrid',
    signal?: AbortSignal
  ): Promise<BackendJob> {
    const key = `POST:/jobs:${title.trim()}:${mode}:${documentIds.join(',')}`;
    return this.runDedupedMutation(key, async () => {
      const res = await this.requestJson(
        '/jobs',
        {
          method: 'POST',
          body: JSON.stringify({ title, objective, document_ids: documentIds, mode }),
        },
        { signal }
      );
      return validateBackendJobShape(res, 'submitJob');
    });
  }

  public async approveJob(
    jobId: string,
    approved: boolean,
    rejectionReason?: string,
    signal?: AbortSignal
  ): Promise<BackendJob> {
    return this.runDedupedMutation(`POST:/jobs/${jobId}/approve:${approved}`, async () => {
      const res = await this.requestJson(
        `/jobs/${encodeURIComponent(jobId)}/approve`,
        {
          method: 'POST',
          body: JSON.stringify({ approved, rejection_reason: rejectionReason }),
        },
        { signal }
      );
      return validateBackendJobShape(res, 'approveJob');
    });
  }

  public async cancelJob(jobId: string, signal?: AbortSignal): Promise<BackendJob> {
    return this.runDedupedMutation(`POST:/jobs/${jobId}/cancel`, async () => {
      const res = await this.requestJson(
        `/jobs/${encodeURIComponent(jobId)}/cancel`,
        { method: 'POST' },
        { signal }
      );
      return validateBackendJobShape(res, 'cancelJob');
    });
  }

  public async listTools(signal?: AbortSignal): Promise<any[]> {
    const res = await this.requestJson('/tools', {}, { signal });
    return assertArray(res, 'listTools');
  }

  public async invokeTool(
    toolName: string,
    args: Record<string, any>,
    idempotencyKey?: string,
    signal?: AbortSignal
  ): Promise<any> {
    const dedupeSuffix = idempotencyKey || JSON.stringify(args);
    return this.runDedupedMutation(`POST:/tools/invoke:${toolName}:${dedupeSuffix}`, async () => {
      return this.requestJson(
        '/tools/invoke',
        {
          method: 'POST',
          body: JSON.stringify({
            tool_name: toolName,
            arguments: args,
            idempotency_key: idempotencyKey || `mob_${Date.now()}`,
          }),
        },
        { signal }
      );
    });
  }

  // --- AI & Local RAG ---

  public async listAgents(signal?: AbortSignal): Promise<any[]> {
    const res = await this.requestJson('/agents', {}, { signal });
    return assertArray(res, 'listAgents');
  }

  public async executeAgent(
    prompt: string,
    documentIds: string[] = [],
    mode: 'single' | 'multi' | 'autonomous' = 'single',
    signal?: AbortSignal
  ): Promise<any> {
    const key = `POST:/agents/execute:${mode}:${documentIds.join(',')}:${prompt.trim()}`;
    return this.runDedupedMutation(key, async () => {
      const res = await this.requestJson(
        '/agents/execute',
        {
          method: 'POST',
          body: JSON.stringify({ prompt, document_ids: documentIds, mode }),
        },
        { timeoutMs: 60000, signal }
      );
      return assertRecord(res, 'executeAgent');
    });
  }

  public async indexDocumentRag(
    documentId: string,
    signal?: AbortSignal
  ): Promise<{ document_id: string; chunks_indexed: number }> {
    return this.runDedupedMutation(`POST:/local-ai/rag/index/${documentId}`, async () => {
      const res = await this.requestJson(
        `/local-ai/rag/index/${encodeURIComponent(documentId)}`,
        { method: 'POST' },
        { signal }
      );
      return assertRecord(res, 'indexDocumentRag') as { document_id: string; chunks_indexed: number };
    });
  }

  public async queryRag(question: string, documentIds: string[] = [], signal?: AbortSignal): Promise<any> {
    const res = await this.requestJson(
      '/local-ai/rag/query',
      {
        method: 'POST',
        body: JSON.stringify({ question, document_ids: documentIds, top_k: 5 }),
      },
      { signal }
    );
    return assertRecord(res, 'queryRag');
  }

  // --- Notifications, Announcements & Support Messages ---

  public async listNotifications(
    params: { category?: string; status?: 'all' | 'unread' | 'read'; limit?: number } = {},
    signal?: AbortSignal
  ): Promise<NotificationListResponse> {
    const q = new URLSearchParams();
    if (params.category) q.set('category', params.category);
    if (params.status) q.set('status', params.status);
    if (params.limit) q.set('limit', String(params.limit));
    const res = await this.requestJson(`/notifications?${q.toString()}`, {}, { signal });
    return validateNotificationListShape(res);
  }

  public async markNotificationRead(id: string, signal?: AbortSignal): Promise<any> {
    return this.runDedupedMutation(`PATCH:/notifications/${id}/read`, async () => {
      return this.requestJson(`/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' }, { signal });
    });
  }

  public async markAllNotificationsRead(signal?: AbortSignal): Promise<any> {
    return this.runDedupedMutation('POST:/notifications/read-all', async () => {
      return this.requestJson('/notifications/read-all', { method: 'POST' }, { signal });
    });
  }

  public async deleteNotification(id: string, signal?: AbortSignal): Promise<any> {
    return this.runDedupedMutation(`DELETE:/notifications/${id}`, async () => {
      return this.requestJson(`/notifications/${encodeURIComponent(id)}`, { method: 'DELETE' }, { signal });
    });
  }

  public async getNotificationPreferences(signal?: AbortSignal): Promise<NotificationPreferences> {
    const res = await this.requestJson('/notifications/preferences', {}, { signal });
    return assertRecord(res, 'notificationPreferences') as unknown as NotificationPreferences;
  }

  public async updateNotificationPreferences(
    payload: Partial<NotificationPreferences>,
    signal?: AbortSignal
  ): Promise<NotificationPreferences> {
    return this.runDedupedMutation(`PUT:/notifications/preferences:${JSON.stringify(payload)}`, async () => {
      const res = await this.requestJson(
        '/notifications/preferences',
        {
          method: 'PUT',
          body: JSON.stringify(payload),
        },
        { signal }
      );
      return assertRecord(res, 'updateNotificationPreferences') as unknown as NotificationPreferences;
    });
  }

  public async getActiveAnnouncements(signal?: AbortSignal): Promise<{ items: any[] }> {
    const res = await this.requestJson('/announcements/active', {}, { signal });
    const obj = assertRecord(res, 'activeAnnouncements');
    assertArray(obj.items, 'activeAnnouncements.items');
    return obj as { items: any[] };
  }

  public async dismissAnnouncement(id: string, signal?: AbortSignal): Promise<any> {
    return this.runDedupedMutation(`POST:/announcements/${id}/dismiss`, async () => {
      return this.requestJson(`/announcements/${encodeURIComponent(id)}/dismiss`, { method: 'POST' }, { signal });
    });
  }

  public async getInbox(signal?: AbortSignal): Promise<any> {
    return this.requestJson('/messages/inbox', {}, { signal });
  }

  public async sendSupportMessage(
    subject: string,
    body: string,
    priority: 'normal' | 'important' | 'urgent' = 'normal',
    signal?: AbortSignal
  ): Promise<any> {
    const key = `POST:/messages/support/send:${priority}:${subject.trim()}`;
    return this.runDedupedMutation(key, async () => {
      return this.requestJson(
        '/messages/support/send',
        {
          method: 'POST',
          body: JSON.stringify({ subject, body, priority }),
        },
        { signal }
      );
    });
  }

  // --- Admin Console (Server-verified admin/superadmin only) ---

  public async getAdminTelemetry(signal?: AbortSignal): Promise<any> {
    const res = await this.requestJson('/admin/telemetry', {}, { signal });
    return assertRecord(res, 'adminTelemetry');
  }

  public async getAdminUsers(search = '', signal?: AbortSignal): Promise<any[]> {
    const q = new URLSearchParams();
    if (search.trim()) q.set('search', search.trim());
    q.set('limit', '50');
    const res = await this.requestJson(`/admin/users?${q.toString()}`, {}, { signal });
    return assertArray(res, 'adminUsers');
  }

  public async suspendUser(userId: string, reason: string, signal?: AbortSignal): Promise<any> {
    return this.runDedupedMutation(`POST:/admin/users/${userId}/suspend`, async () => {
      return this.requestJson(
        `/admin/users/${encodeURIComponent(userId)}/suspend`,
        {
          method: 'POST',
          body: JSON.stringify({ reason }),
        },
        { signal }
      );
    });
  }

  public async reactivateUser(userId: string, signal?: AbortSignal): Promise<any> {
    return this.runDedupedMutation(`POST:/admin/users/${userId}/reactivate`, async () => {
      return this.requestJson(`/admin/users/${encodeURIComponent(userId)}/reactivate`, { method: 'POST' }, { signal });
    });
  }

  public async getAdminUiConfig(signal?: AbortSignal): Promise<any> {
    const res = await this.requestJson('/admin/ui-config', {}, { signal });
    return assertRecord(res, 'adminUiConfig');
  }

  public async updateAdminUiConfig(
    payload: {
      announcement_banner?: string;
      maintenance_mode?: boolean;
      maintenance_message?: string;
    },
    signal?: AbortSignal
  ): Promise<any> {
    return this.runDedupedMutation(`PATCH:/admin/ui-config:${JSON.stringify(payload)}`, async () => {
      const res = await this.requestJson(
        '/admin/ui-config',
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        },
        { signal }
      );
      return assertRecord(res, 'updateAdminUiConfig');
    });
  }

  public async getAdminAuditLogs(limit = 30, signal?: AbortSignal): Promise<any[]> {
    const res = await this.requestJson(`/admin/audit-logs?limit=${limit}`, {}, { signal });
    return assertArray(res, 'adminAuditLogs');
  }

  public async verifyAdminSession(signal?: AbortSignal): Promise<any> {
    const res = await this.requestJson('/admin/me', {}, { retries: 0, signal });
    return assertRecord(res, 'verifyAdminSession');
  }

  public async listAdminPlans(signal?: AbortSignal): Promise<any[]> {
    const res = await this.requestJson('/admin/plans', {}, { signal });
    return assertArray(res, 'listAdminPlans');
  }

  public async updateOrgSubscription(orgId: string, planTier: string, signal?: AbortSignal): Promise<any> {
    return this.runDedupedMutation(`PATCH:/admin/organizations/${orgId}/subscription:${planTier}`, async () => {
      return this.requestJson(
        `/admin/organizations/${encodeURIComponent(orgId)}/subscription`,
        {
          method: 'PATCH',
          body: JSON.stringify({ plan_tier: planTier }),
        },
        { signal }
      );
    });
  }

  public async getAdminUserEntitlements(userId: string, signal?: AbortSignal): Promise<UserEntitlements> {
    const res = await this.requestJson(`/admin/users/${encodeURIComponent(userId)}/entitlements`, {}, { signal });
    return assertRecord(res, 'adminUserEntitlements') as unknown as UserEntitlements;
  }

  public async updateAdminUserEntitlements(
    userId: string,
    payload: {
      feature_overrides: Array<{ feature_key: string; is_enabled: boolean }>;
      custom_storage_quota_bytes?: number;
      admin_notes?: string;
    },
    signal?: AbortSignal
  ): Promise<any> {
    const key = `PUT:/admin/users/${userId}/entitlements:${computePayloadDigest(payload)}`;
    return this.runDedupedMutation(key, async () => {
      return this.requestJson(
        `/admin/users/${encodeURIComponent(userId)}/entitlements`,
        {
          method: 'PUT',
          body: JSON.stringify(payload),
        },
        { signal }
      );
    });
  }

  // --- Workspaces & Collaboration ---

  public async listWorkspaces(signal?: AbortSignal): Promise<WorkspaceSummary[]> {
    const res = await this.requestJson('/workspaces', {}, { signal });
    return assertArray(res, 'listWorkspaces') as unknown as WorkspaceSummary[];
  }

  public async createWorkspace(name: string, description = '', signal?: AbortSignal): Promise<WorkspaceSummary> {
    const cleanName = name.trim();
    const key = `POST:/workspaces:${cleanName}`;
    return this.runDedupedMutation(key, async () => {
      const res = await this.requestJson(
        '/workspaces',
        {
          method: 'POST',
          body: JSON.stringify({ name: cleanName, description }),
        },
        { signal }
      );
      return assertRecord(res, 'createWorkspace') as unknown as WorkspaceSummary;
    });
  }

  public async listWorkspaceMembers(workspaceId: string, signal?: AbortSignal): Promise<WorkspaceMemberItem[]> {
    const res = await this.requestJson(`/workspaces/${encodeURIComponent(workspaceId)}/members`, {}, { signal });
    return assertArray(res, 'listWorkspaceMembers') as unknown as WorkspaceMemberItem[];
  }

  public async updateWorkspaceMemberRole(
    workspaceId: string,
    memberUserId: string,
    role: 'admin' | 'editor' | 'commenter' | 'viewer',
    signal?: AbortSignal
  ): Promise<WorkspaceMemberItem> {
    return this.runDedupedMutation(`PATCH:/workspaces/${workspaceId}/members/${memberUserId}:${role}`, async () => {
      const res = await this.requestJson(
        `/workspaces/${encodeURIComponent(workspaceId)}/members/${encodeURIComponent(memberUserId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ role }),
        },
        { signal }
      );
      return assertRecord(res, 'updateWorkspaceMemberRole') as unknown as WorkspaceMemberItem;
    });
  }

  public async removeWorkspaceMember(
    workspaceId: string,
    memberUserId: string,
    signal?: AbortSignal
  ): Promise<any> {
    return this.runDedupedMutation(`DELETE:/workspaces/${workspaceId}/members/${memberUserId}`, async () => {
      return this.requestJson(
        `/workspaces/${encodeURIComponent(workspaceId)}/members/${encodeURIComponent(memberUserId)}`,
        { method: 'DELETE' },
        { signal }
      );
    });
  }

  public async listMyInvitations(signal?: AbortSignal): Promise<WorkspaceInvitationItem[]> {
    const res = await this.requestJson('/workspaces/invitations/mine', {}, { signal });
    return assertArray(res, 'listMyInvitations') as unknown as WorkspaceInvitationItem[];
  }

  public async inviteWorkspaceMember(
    workspaceId: string,
    email: string,
    role: 'admin' | 'editor' | 'commenter' | 'viewer' = 'editor',
    expiresInDays = 7,
    signal?: AbortSignal
  ): Promise<WorkspaceInvitationItem> {
    const cleanEmail = email.trim().toLowerCase();
    return this.runDedupedMutation(`POST:/workspaces/${workspaceId}/invitations:${cleanEmail}:${role}`, async () => {
      const res = await this.requestJson(
        `/workspaces/${encodeURIComponent(workspaceId)}/invitations`,
        {
          method: 'POST',
          body: JSON.stringify({ email: cleanEmail, role, expires_in_days: expiresInDays }),
        },
        { signal }
      );
      return assertRecord(res, 'inviteWorkspaceMember') as unknown as WorkspaceInvitationItem;
    });
  }

  public async acceptWorkspaceInvitation(invitationId: string, signal?: AbortSignal): Promise<any> {
    return this.runDedupedMutation(`POST:/workspaces/invitations/${invitationId}/accept`, async () => {
      return this.requestJson(
        `/workspaces/invitations/${encodeURIComponent(invitationId)}/accept`,
        { method: 'POST' },
        { signal }
      );
    });
  }

  public async rejectWorkspaceInvitation(invitationId: string, signal?: AbortSignal): Promise<any> {
    return this.runDedupedMutation(`POST:/workspaces/invitations/${invitationId}/reject`, async () => {
      return this.requestJson(
        `/workspaces/invitations/${encodeURIComponent(invitationId)}/reject`,
        { method: 'POST' },
        { signal }
      );
    });
  }

  public async listWorkspaceDocuments(
    workspaceId: string,
    signal?: AbortSignal
  ): Promise<WorkspaceSharedDocumentItem[]> {
    const res = await this.requestJson(`/workspaces/${encodeURIComponent(workspaceId)}/documents`, {}, { signal });
    return assertArray(res, 'listWorkspaceDocuments') as unknown as WorkspaceSharedDocumentItem[];
  }

  public async shareDocumentToWorkspace(
    workspaceId: string,
    documentId: string,
    permission: 'view' | 'comment' | 'edit' = 'edit',
    signal?: AbortSignal
  ): Promise<WorkspaceSharedDocumentItem> {
    return this.runDedupedMutation(
      `POST:/workspaces/${workspaceId}/documents:${documentId}:${permission}`,
      async () => {
        const res = await this.requestJson(
          `/workspaces/${encodeURIComponent(workspaceId)}/documents`,
          {
            method: 'POST',
            body: JSON.stringify({ document_id: documentId, permission }),
          },
          { signal }
        );
        return assertRecord(res, 'shareDocumentToWorkspace') as unknown as WorkspaceSharedDocumentItem;
      }
    );
  }

  public async unshareWorkspaceDocument(
    workspaceId: string,
    documentId: string,
    signal?: AbortSignal
  ): Promise<any> {
    return this.runDedupedMutation(`DELETE:/workspaces/${workspaceId}/documents/${documentId}`, async () => {
      return this.requestJson(
        `/workspaces/${encodeURIComponent(workspaceId)}/documents/${encodeURIComponent(documentId)}`,
        { method: 'DELETE' },
        { signal }
      );
    });
  }

  public async downloadWorkspaceDocument(
    workspaceId: string,
    documentId: string,
    signal?: AbortSignal
  ): Promise<Blob> {
    const token = this.token || (await secureStorage.getToken());
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(
      `${this.getBaseUrl()}/workspaces/${encodeURIComponent(workspaceId)}/documents/${encodeURIComponent(documentId)}/download`,
      { headers, signal }
    );
    if (res.status === 401) {
      this.token = null;
      await secureStorage.clearAll();
      this.onSessionExpired?.('Session expired. Please sign in again.');
      throw new ApiError('Unauthorized', 401);
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      throw new ApiError(extractApiErrorMessage(err, res.status, 'Workspace download failed'), res.status, err);
    }
    return await res.blob();
  }

  public async listWorkspaceMessages(
    workspaceId: string,
    signal?: AbortSignal
  ): Promise<WorkspaceChatMessageItem[]> {
    const res = await this.requestJson(`/workspaces/${encodeURIComponent(workspaceId)}/messages`, {}, { signal });
    return assertArray(res, 'listWorkspaceMessages') as unknown as WorkspaceChatMessageItem[];
  }

  public async postWorkspaceMessage(
    workspaceId: string,
    body: string,
    signal?: AbortSignal
  ): Promise<WorkspaceChatMessageItem> {
    const cleanBody = body.trim();
    return this.runDedupedMutation(
      `POST:/workspaces/${workspaceId}/messages:${computePayloadDigest(cleanBody)}`,
      async () => {
        const res = await this.requestJson(
          `/workspaces/${encodeURIComponent(workspaceId)}/messages`,
          {
            method: 'POST',
            body: JSON.stringify({ body: cleanBody }),
          },
          { signal }
        );
        return assertRecord(res, 'postWorkspaceMessage') as unknown as WorkspaceChatMessageItem;
      }
    );
  }

  public async markWorkspaceMessagesRead(workspaceId: string, signal?: AbortSignal): Promise<any> {
    return this.requestJson(`/workspaces/${encodeURIComponent(workspaceId)}/messages/read`, { method: 'POST' }, { signal });
  }

  // --- PDF AES-256 Encryption Tool ---
  public async protectPdf(
    file: File,
    userPassword: string,
    ownerPassword?: string,
    signal?: AbortSignal
  ): Promise<Blob> {
    const token = this.token || (await secureStorage.getToken());
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const form = new FormData();
    form.append('file', file, file.name);
    form.append('user_password', userPassword);
    if (ownerPassword && ownerPassword.trim()) {
      form.append('owner_password', ownerPassword.trim());
    }

    const res = await fetch(`${this.getBaseUrl()}/tools/pdf/protect`, {
      method: 'POST',
      headers,
      body: form,
      signal,
    });
    if (res.status === 401) {
      this.token = null;
      await secureStorage.clearAll();
      this.onSessionExpired?.('Session expired. Please sign in again.');
      throw new ApiError('Unauthorized', 401);
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      throw new ApiError(extractApiErrorMessage(err, res.status, 'PDF encryption failed'), res.status, err);
    }
    return await res.blob();
  }

  // --- Google OAuth 2.0 ---
  public async getGoogleAuthStatus(signal?: AbortSignal): Promise<{ enabled: boolean }> {
    const res = await this.requestJson('/auth/google/status', {}, { skipAuth: true, signal });
    const obj = assertRecord(res, 'googleAuthStatus');
    return { enabled: Boolean(obj.enabled) };
  }

  public async startGoogleOAuth(
    portal: 'user' | 'admin' = 'user',
    mobileRedirectUri?: string,
    signal?: AbortSignal
  ): Promise<{ authorization_url: string }> {
    const qs = new URLSearchParams({ portal });
    if (mobileRedirectUri && mobileRedirectUri.trim()) {
      qs.set('mobile_redirect_uri', mobileRedirectUri.trim());
    }
    const res = await this.requestJson(
      `/auth/google/start?${qs.toString()}`,
      {},
      { skipAuth: true, signal }
    );
    return assertRecord(res, 'googleAuthStart') as { authorization_url: string };
  }

  // --- Document Restore ---
  public async restoreDocument(documentId: string, signal?: AbortSignal): Promise<BackendDocument> {
    return this.runDedupedMutation(`POST:/documents/${documentId}/restore`, async () => {
      const res = await this.requestJson(
        `/documents/${encodeURIComponent(documentId)}/restore`,
        { method: 'POST' },
        { signal }
      );
      return assertRecord(res, 'restoreDocument') as unknown as BackendDocument;
    });
  }

  // --- Presentation Templates (Admin-Managed + User) ---
  public async listTemplates(
    params?: { scope?: 'all' | 'admin' | 'mine'; category?: string; featured?: boolean },
    signal?: AbortSignal
  ): Promise<any[]> {
    const qs = new URLSearchParams();
    if (params?.scope) qs.set('scope', params.scope);
    if (params?.category) qs.set('category', params.category);
    if (params?.featured !== undefined) qs.set('featured', String(params.featured));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await this.requestJson(`/templates${suffix}`, {}, { signal });
    return assertArray(res, 'listTemplates');
  }

  public async listAdminTemplates(signal?: AbortSignal): Promise<any[]> {
    const res = await this.requestJson('/templates/admin/all', {}, { signal });
    return assertArray(res, 'listAdminTemplates');
  }

  public async createTemplate(
    payload: {
      name: string;
      description?: string;
      category?: string;
      content_json: string;
      owner_type?: 'admin' | 'user';
      is_published?: boolean;
      is_featured?: boolean;
    },
    signal?: AbortSignal
  ): Promise<any> {
    return this.runDedupedMutation(`POST:/templates:${computePayloadDigest(payload)}`, async () => {
      const res = await this.requestJson(
        '/templates',
        { method: 'POST', body: JSON.stringify(payload) },
        { signal }
      );
      return assertRecord(res, 'createTemplate');
    });
  }

  public async publishTemplate(templateId: string, signal?: AbortSignal): Promise<any> {
    return this.requestJson(`/templates/${encodeURIComponent(templateId)}/publish`, { method: 'POST' }, { signal });
  }

  public async unpublishTemplate(templateId: string, signal?: AbortSignal): Promise<any> {
    return this.requestJson(`/templates/${encodeURIComponent(templateId)}/unpublish`, { method: 'POST' }, { signal });
  }

  public async deleteTemplate(templateId: string, signal?: AbortSignal): Promise<any> {
    return this.requestJson(`/templates/${encodeURIComponent(templateId)}`, { method: 'DELETE' }, { signal });
  }

  // --- Unified Mobile Release Manager & Manifest API ---
  public async getMobileReleaseManifest(
    params?: { appId?: string; channel?: 'play_store' | 'direct_apk'; track?: string; currentVersionCode?: number },
    signal?: AbortSignal
  ): Promise<any> {
    const qs = new URLSearchParams();
    if (params?.appId) qs.set('app_id', params.appId);
    if (params?.channel) qs.set('channel', params.channel);
    if (params?.track) qs.set('track', params.track);
    if (params?.currentVersionCode !== undefined) {
      qs.set('current_version_code', String(params.currentVersionCode));
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return this.requestJson(`/mobile-releases/manifest${suffix}`, {}, { skipAuth: true, signal });
  }

  public async reportMobileReleaseEvent(
    payload: {
      release_id?: string | null;
      event_type: string;
      channel?: string;
      from_version_code?: number;
      to_version_code?: number;
      device_info?: string;
      error_message?: string;
    },
    signal?: AbortSignal
  ): Promise<any> {
    return this.requestJson(
      '/mobile-releases/events',
      { method: 'POST', body: JSON.stringify(payload) },
      { skipAuth: !this.token, signal }
    );
  }

  public async listAdminMobileReleases(signal?: AbortSignal): Promise<any[]> {
    const res = await this.requestJson('/mobile-releases/admin/list', {}, { signal });
    return assertArray(res, 'listAdminMobileReleases');
  }

  public async createAdminMobileRelease(payload: Record<string, any>, signal?: AbortSignal): Promise<any> {
    const res = await this.requestJson(
      '/mobile-releases/admin',
      { method: 'POST', body: JSON.stringify(payload) },
      { signal }
    );
    return assertRecord(res, 'createAdminMobileRelease');
  }

  public async uploadAdminMobileReleaseArtifact(
    releaseId: string,
    artifactType: 'apk' | 'aab',
    file: File,
    signal?: AbortSignal
  ): Promise<any> {
    const token = this.token || (await secureStorage.getToken());
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const form = new FormData();
    form.append('artifact_type', artifactType);
    form.append('file', file, file.name);

    const res = await fetch(
      `${this.getBaseUrl()}/mobile-releases/admin/${encodeURIComponent(releaseId)}/upload`,
      { method: 'POST', headers, body: form, signal }
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      throw new ApiError(extractApiErrorMessage(err, res.status, 'Artifact upload failed'), res.status, err);
    }
    return await res.json();
  }

  public async updateAdminMobileReleaseStatus(
    releaseId: string,
    action: 'publish' | 'unpublish' | 'disable',
    signal?: AbortSignal
  ): Promise<any> {
    const res = await this.requestJson(
      `/mobile-releases/admin/${encodeURIComponent(releaseId)}/${action}`,
      { method: 'POST' },
      { signal }
    );
    return assertRecord(res, `mobileRelease.${action}`);
  }

  public async listAdminMobileReleaseEvents(limit = 50, signal?: AbortSignal): Promise<any[]> {
    const res = await this.requestJson(`/mobile-releases/admin/events?limit=${limit}`, {}, { signal });
    return assertArray(res, 'listAdminMobileReleaseEvents');
  }

  // --- Published Plans ---
  public async getPublishedPlans(signal?: AbortSignal): Promise<any[]> {
    const res = await this.requestJson('/plans', {}, { skipAuth: !this.token, signal });
    return assertArray(res, 'getPublishedPlans');
  }

  // --- Cloud Project Versions & Restore ---
  public async listProjectVersions(projectId: string, signal?: AbortSignal): Promise<any[]> {
    const res = await this.requestJson(
      `/projects/${encodeURIComponent(projectId)}/versions`,
      {},
      { signal }
    );
    return assertArray(res, 'listProjectVersions');
  }

  public async restoreProjectVersion(
    projectId: string,
    versionId: string,
    signal?: AbortSignal
  ): Promise<CloudProjectDetail> {
    const res = await this.requestJson(
      `/projects/${encodeURIComponent(projectId)}/versions/${encodeURIComponent(versionId)}/restore`,
      { method: 'POST' },
      { signal }
    );
    return assertRecord(res, 'restoreProjectVersion') as unknown as CloudProjectDetail;
  }

  public async restoreProject(projectId: string, signal?: AbortSignal): Promise<CloudProjectSummary> {
    const res = await this.requestJson(
      `/projects/${encodeURIComponent(projectId)}/restore`,
      { method: 'POST' },
      { signal }
    );
    return assertRecord(res, 'restoreProject') as unknown as CloudProjectSummary;
  }

  // --- Direct Messages & Support Thread ---
  public async markMessageRead(messageId: string, signal?: AbortSignal): Promise<any> {
    return this.requestJson(
      `/messages/${encodeURIComponent(messageId)}/read`,
      { method: 'PATCH' },
      { signal }
    );
  }

  public async archiveMessage(messageId: string, signal?: AbortSignal): Promise<any> {
    return this.requestJson(
      `/messages/${encodeURIComponent(messageId)}/archive`,
      { method: 'PATCH' },
      { signal }
    );
  }

  public async replyToMessage(messageId: string, body: string, signal?: AbortSignal): Promise<any> {
    return this.requestJson(
      `/messages/${encodeURIComponent(messageId)}/reply`,
      { method: 'POST', body: JSON.stringify({ body }) },
      { signal }
    );
  }

  public async getSupportThread(signal?: AbortSignal): Promise<any> {
    return this.requestJson('/messages/support/thread', {}, { signal });
  }

  public async sendDirectMessage(
    payload: { recipient_id: string; subject: string; body: string },
    signal?: AbortSignal
  ): Promise<any> {
    return this.requestJson(
      '/messages/send',
      { method: 'POST', body: JSON.stringify(payload) },
      { signal }
    );
  }

  public async getAdminMessageHistory(
    params: { search?: string; limit?: number } = {},
    signal?: AbortSignal
  ): Promise<{ items: any[]; total: number }> {
    const q = new URLSearchParams();
    if (params.search) q.set('search', params.search);
    if (params.limit) q.set('limit', String(params.limit));
    const suffix = q.toString() ? `?${q.toString()}` : '';
    const res = await this.requestJson(`/messages/admin/history${suffix}`, {}, { signal });
    const rec = assertRecord(res, 'getAdminMessageHistory');
    return {
      items: Array.isArray(rec.items) ? rec.items : [],
      total: typeof rec.total === 'number' ? rec.total : 0,
    };
  }

  // --- Admin User Creation, Features & Announcements ---
  public async createAdminUser(
    payload: { email: string; password: string; full_name: string; role?: string; plan_tier?: string },
    signal?: AbortSignal
  ): Promise<any> {
    return this.requestJson(
      '/admin/users',
      { method: 'POST', body: JSON.stringify(payload) },
      { signal }
    );
  }

  public async getAdminFeatures(signal?: AbortSignal): Promise<any[]> {
    const res = await this.requestJson('/admin/features', {}, { signal });
    return assertArray(res, 'getAdminFeatures');
  }

  public async getAdminAnnouncements(
    params: { include_archived?: boolean; limit?: number } = {},
    signal?: AbortSignal
  ): Promise<{ items: any[]; total: number }> {
    const q = new URLSearchParams();
    if (params.include_archived !== undefined) q.set('include_archived', String(params.include_archived));
    if (params.limit) q.set('limit', String(params.limit));
    const suffix = q.toString() ? `?${q.toString()}` : '';
    const res = await this.requestJson(`/announcements/admin${suffix}`, {}, { signal });
    const rec = assertRecord(res, 'getAdminAnnouncements');
    return {
      items: Array.isArray(rec.items) ? rec.items : [],
      total: typeof rec.total === 'number' ? rec.total : 0,
    };
  }

  public async createAnnouncement(
    payload: { title: string; body: string; severity?: string; audience?: string },
    signal?: AbortSignal
  ): Promise<any> {
    return this.requestJson(
      '/announcements',
      { method: 'POST', body: JSON.stringify(payload) },
      { signal }
    );
  }

  public async archiveAnnouncement(id: string, signal?: AbortSignal): Promise<any> {
    return this.requestJson(
      `/announcements/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      { signal }
    );
  }

  // --- Workspace Parity ---
  public async updateWorkspace(
    workspaceId: string,
    payload: { name?: string; description?: string },
    signal?: AbortSignal
  ): Promise<any> {
    return this.requestJson(
      `/workspaces/${encodeURIComponent(workspaceId)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      { signal }
    );
  }

  public async listWorkspaceInvitations(workspaceId: string, signal?: AbortSignal): Promise<any[]> {
    const res = await this.requestJson(
      `/workspaces/${encodeURIComponent(workspaceId)}/invitations`,
      {},
      { signal }
    );
    return assertArray(res, 'listWorkspaceInvitations');
  }

  public async revokeWorkspaceInvitation(invitationId: string, signal?: AbortSignal): Promise<any> {
    return this.requestJson(
      `/workspaces/invitations/${encodeURIComponent(invitationId)}/revoke`,
      { method: 'POST' },
      { signal }
    );
  }

  public async resendWorkspaceInvitation(invitationId: string, signal?: AbortSignal): Promise<any> {
    return this.requestJson(
      `/workspaces/invitations/${encodeURIComponent(invitationId)}/resend`,
      { method: 'POST' },
      { signal }
    );
  }

  public async editWorkspaceMessage(
    workspaceId: string,
    messageId: string,
    body: string,
    signal?: AbortSignal
  ): Promise<any> {
    return this.requestJson(
      `/workspaces/${encodeURIComponent(workspaceId)}/messages/${encodeURIComponent(messageId)}`,
      { method: 'PATCH', body: JSON.stringify({ body }) },
      { signal }
    );
  }

  public async deleteWorkspaceMessage(
    workspaceId: string,
    messageId: string,
    signal?: AbortSignal
  ): Promise<any> {
    return this.requestJson(
      `/workspaces/${encodeURIComponent(workspaceId)}/messages/${encodeURIComponent(messageId)}`,
      { method: 'DELETE' },
      { signal }
    );
  }

  // --- Multi-Agent & Cloud Workflows ---
  public async getAgentProviders(signal?: AbortSignal): Promise<{ provider_configured: boolean; providers: any[] }> {
    const res = await this.requestJson('/agents/providers', {}, { signal });
    const rec = assertRecord(res, 'getAgentProviders');
    return {
      provider_configured: Boolean(rec.provider_configured),
      providers: Array.isArray(rec.providers) ? rec.providers : [],
    };
  }

  public async getAgentHistory(signal?: AbortSignal): Promise<any[]> {
    const res = await this.requestJson('/agents/history', {}, { signal });
    return assertArray(res, 'getAgentHistory');
  }

  public async executeMultiAgentTask(
    payload: {
      prompt: string;
      mode: 'single' | 'multi' | 'autonomous';
      target_agent_id?: string | null;
      conversation_id?: string | null;
      document_ids?: string[];
      allow_sensitive_actions?: boolean;
    },
    signal?: AbortSignal
  ): Promise<any> {
    return this.requestJson(
      '/agents/execute',
      { method: 'POST', body: JSON.stringify(payload) },
      { signal, timeoutMs: 90000 }
    );
  }

  public async listWorkflows(signal?: AbortSignal): Promise<any[]> {
    const res = await this.requestJson('/workflows', {}, { signal });
    return assertArray(res, 'listWorkflows');
  }

  public async saveWorkflow(
    payload: { name: string; description?: string; steps?: any[]; nodes?: any[]; edges?: any[] },
    signal?: AbortSignal
  ): Promise<any> {
    return this.requestJson(
      '/workflows',
      { method: 'POST', body: JSON.stringify(payload) },
      { signal }
    );
  }
}

export const apiClient = new OmniDocMobileApiClient();
