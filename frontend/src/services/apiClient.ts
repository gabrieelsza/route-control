import type { ApiErrorPayload } from '../types/api';

const API_BASE_URL =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ??
  'http://localhost:3333/api';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: ApiErrorPayload['error']['details'];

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
  }
}

export function getApiBaseUrl(): string {
  return API_BASE_URL;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get('content-type') ?? '';
  const data = contentType.includes('application/json') ? await response.json() : null;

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
