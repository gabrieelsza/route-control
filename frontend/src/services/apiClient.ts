import type { ApiErrorPayload } from '../types/api';

const API_BASE_URL =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ??
  'http://localhost:2550/api';

const DEFAULT_TIMEOUT_MS = 15_000;

export type ApiErrorKind =
  | 'network'
  | 'timeout'
  | 'auth'
  | 'forbidden'
  | 'server'
  | 'not_found'
  | 'client';

export function resolveApiErrorKind(status: number, code: string): ApiErrorKind {
  if (code === 'REQUEST_TIMEOUT' || status === 408 || status === 504) {
    return 'timeout';
  }
  if (status === 0 || code === 'NETWORK_ERROR') {
    return 'network';
  }
  if (status === 401 || code === 'UNAUTHORIZED' || code === 'INVALID_TOKEN') {
    return 'auth';
  }
  if (
    status === 403 ||
    code === 'FORBIDDEN' ||
    code === 'USER_INACTIVE' ||
    code === 'TENANT_SUSPENDED'
  ) {
    return 'forbidden';
  }
  if (status === 404 || code === 'NOT_FOUND') {
    return 'not_found';
  }
  if (status >= 500) {
    return 'server';
  }
  return 'client';
}

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: ApiErrorPayload['error']['details'];
  public readonly kind: ApiErrorKind;
  public readonly isRetryable: boolean;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: ApiErrorPayload['error']['details']
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.kind = resolveApiErrorKind(status, code);
    this.isRetryable =
      this.kind === 'network' || this.kind === 'timeout' || this.kind === 'server';
  }
}

export function classifyApiError(error: unknown): ApiClientError {
  if (error instanceof ApiClientError) {
    return error;
  }

  if (error instanceof Error) {
    if (error.name === 'AbortError') {
      return new ApiClientError(
        0,
        'REQUEST_TIMEOUT',
        'O servidor demorou mais do que o esperado para responder.'
      );
    }

    return new ApiClientError(
      0,
      'NETWORK_ERROR',
      'Não foi possível conectar ao servidor. Verifique se a API está ativa e acessível.'
    );
  }

  return new ApiClientError(
    0,
    'NETWORK_ERROR',
    'Não foi possível conectar ao servidor no momento.'
  );
}

export function isRetryableApiError(error: unknown): boolean {
  return classifyApiError(error).isRetryable;
}

export function getApiBaseUrl(): string {
  return API_BASE_URL;
}

export interface ApiRequestOptions extends RequestInit {
  timeoutMs?: number;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, signal: externalSignal, ...fetchOptions } = options;

  const headers = new Headers(fetchOptions.headers);
  if (fetchOptions.body && !(fetchOptions.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const controller = new AbortController();
  let timedOut = false;

  const handleExternalAbort = () => {
    controller.abort();
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', handleExternalAbort, { once: true });
    }
  }

  const timeoutId =
    timeoutMs > 0
      ? globalThis.setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : null;

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...fetchOptions,
      headers,
      credentials: 'include',
      signal: controller.signal,
    });
  } catch (err) {
    if (timedOut) {
      throw new ApiClientError(
        0,
        'REQUEST_TIMEOUT',
        'O servidor demorou mais do que o esperado para responder. Tente novamente em instantes.'
      );
    }

    if (externalSignal?.aborted) {
      throw err;
    }

    throw new ApiClientError(
      0,
      'NETWORK_ERROR',
      'Não foi possível conectar ao servidor. Verifique se o serviço está em execução.'
    );
  } finally {
    if (timeoutId !== null) {
      globalThis.clearTimeout(timeoutId);
    }
    if (externalSignal) {
      externalSignal.removeEventListener('abort', handleExternalAbort);
    }
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get('content-type') ?? '';
  let data: unknown = null;
  if (contentType.includes('application/json')) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const errPayload = data as ApiErrorPayload | null;
    throw new ApiClientError(
      response.status,
      errPayload?.error?.code ?? 'HTTP_ERROR',
      errPayload?.error?.message ?? 'Não foi possível concluir a solicitação.',
      errPayload?.error?.details
    );
  }

  return data as T;
}
