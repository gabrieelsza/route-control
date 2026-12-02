import { useSyncExternalStore } from 'react';
import type { ApiClientError } from './apiClient';

/**
 * Política de tentativas curtas e limitadas:
 * 1 requisição inicial + até 2 novas tentativas rápidas (total de 3 tentativas).
 * Ao esgotar as tentativas ou diante de erro de autenticação, o circuito pausa
 * novas requisições automáticas até ação explícita do usuário.
 */
export const MAX_CONNECTION_ATTEMPTS = 3;
export const CONNECTION_RETRY_DELAYS_MS = [900, 1_500] as const;

export type ConnectionStatus = 'idle' | 'connecting' | 'online' | 'offline' | 'auth_error';

export interface ConnectionSnapshot {
  status: ConnectionStatus;
  attempt: number;
  maxAttempts: number;
  paused: boolean;
  lastError: ApiClientError | null;
  updatedAt: number;
}

const listeners = new Set<() => void>();

let snapshot: ConnectionSnapshot = {
  status: 'idle',
  attempt: 1,
  maxAttempts: MAX_CONNECTION_ATTEMPTS,
  paused: false,
  lastError: null,
  updatedAt: Date.now(),
};

function emit(next: ConnectionSnapshot): void {
  snapshot = next;
  for (const listener of listeners) {
    listener();
  }
}

export function getConnectionSnapshot(): ConnectionSnapshot {
  return snapshot;
}

export function subscribeConnectionState(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function isConnectionPaused(): boolean {
  return snapshot.paused;
}

export function markConnecting(
  attempt = 1,
  maxAttempts = MAX_CONNECTION_ATTEMPTS
): void {
  emit({
    status: 'connecting',
    attempt: Math.max(1, Math.min(attempt, maxAttempts)),
    maxAttempts,
    paused: false,
    lastError: null,
    updatedAt: Date.now(),
  });
}

export function markRetryAttempt(
  attempt: number,
  error: ApiClientError | null = null,
  maxAttempts = MAX_CONNECTION_ATTEMPTS
): void {
  emit({
    status: 'connecting',
    attempt: Math.max(1, Math.min(attempt, maxAttempts)),
    maxAttempts,
    paused: false,
    lastError: error,
    updatedAt: Date.now(),
  });
}

export function markOnline(): void {
  if (snapshot.status === 'online' && !snapshot.paused && snapshot.lastError === null) {
    return;
  }
  emit({
    status: 'online',
    attempt: 1,
    maxAttempts: MAX_CONNECTION_ATTEMPTS,
    paused: false,
    lastError: null,
    updatedAt: Date.now(),
  });
}

export function markOffline(error: ApiClientError): void {
  emit({
    status: 'offline',
    attempt: snapshot.maxAttempts,
    maxAttempts: snapshot.maxAttempts,
    paused: true,
    lastError: error,
    updatedAt: Date.now(),
  });
}

export function markAuthError(error: ApiClientError): void {
  emit({
    status: 'auth_error',
    attempt: 1,
    maxAttempts: MAX_CONNECTION_ATTEMPTS,
    paused: true,
    lastError: error,
    updatedAt: Date.now(),
  });
}

export function resetConnectionState(): void {
  emit({
    status: 'connecting',
    attempt: 1,
    maxAttempts: MAX_CONNECTION_ATTEMPTS,
    paused: false,
    lastError: null,
    updatedAt: Date.now(),
  });
}

export function clearConnectionState(): void {
  emit({
    status: 'idle',
    attempt: 1,
    maxAttempts: MAX_CONNECTION_ATTEMPTS,
    paused: false,
    lastError: null,
    updatedAt: Date.now(),
  });
}

export function useConnectionState(): ConnectionSnapshot {
  return useSyncExternalStore(
    subscribeConnectionState,
    getConnectionSnapshot,
    getConnectionSnapshot
  );
}
