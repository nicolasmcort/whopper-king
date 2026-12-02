import { getIdToken } from '@/shared/auth/cognito';
import { apiBaseUrl } from '@/shared/auth/config';

export class ApiError extends Error {
  status: number;
  body: unknown;
  constructor(status: number, message: string, body?: unknown) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

const DEFAULT_TIMEOUT_MS = 12_000;

export async function apiFetch<T>(
  path: string,
  opts: RequestInit & { auth?: boolean; timeoutMs?: number } = {},
): Promise<T> {
  const { auth = true, headers, timeoutMs = DEFAULT_TIMEOUT_MS, signal, ...rest } =
    opts;
  const h = new Headers(headers);
  if (!h.has('Content-Type') && rest.body) {
    h.set('Content-Type', 'application/json');
  }
  if (auth) {
    const token = await getIdToken();
    if (!token) throw new ApiError(401, 'Sesión requerida');
    h.set('Authorization', `Bearer ${token}`);
  }

  const ctrl = new AbortController();
  const timer =
    timeoutMs > 0
      ? window.setTimeout(() => ctrl.abort(), timeoutMs)
      : 0;
  if (signal) {
    if (signal.aborted) ctrl.abort();
    else signal.addEventListener('abort', () => ctrl.abort(), { once: true });
  }

  try {
    const res = await fetch(`${apiBaseUrl}${path}`, {
      ...rest,
      headers: h,
      signal: ctrl.signal,
    });
    if (res.status === 204) return undefined as T;
    const text = await res.text();
    let data: unknown = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    if (!res.ok) {
      const detail =
        typeof data === 'object' && data && 'detail' in data
          ? String((data as { detail: unknown }).detail)
          : res.statusText;
      throw new ApiError(res.status, detail, data);
    }
    return data as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError(408, 'El servidor no respondió a tiempo. Intenta de nuevo.');
    }
    throw err;
  } finally {
    if (timer) window.clearTimeout(timer);
  }
}
