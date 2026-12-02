import { QueryCache, QueryClient } from '@tanstack/react-query';
import { classifyApiError } from './apiClient';
import {
  CONNECTION_RETRY_DELAYS_MS,
  MAX_CONNECTION_ATTEMPTS,
  isConnectionPaused,
  markAuthError,
  markOffline,
  markOnline,
  markRetryAttempt,
  resetConnectionState,
} from './connectionState';

export interface AppQueryClientOptions {
  maxAttempts?: number;
  retryDelaysMs?: readonly number[];
}

/**
 * Cria o QueryClient padrão da aplicação com política de resiliência controlada:
 * - Erros 4xx / autenticação: 0 retentativas (falha imediata).
 * - Erros de rede, timeout ou 5xx: 1 requisição inicial + até 2 tentativas curtas
 *   (total de 3 tentativas em poucos segundos) enquanto a UI exibe animação.
 * - Ao esgotar as tentativas ou diante de falha de autenticação, pausa todas as
 *   requisições automáticas (polling, foco de aba, reconexão e SSE) até ação manual.
 */
export function createAppQueryClient(options: AppQueryClientOptions = {}): QueryClient {
  const maxAttempts = options.maxAttempts ?? MAX_CONNECTION_ATTEMPTS;
  const retryDelaysMs = options.retryDelaysMs ?? CONNECTION_RETRY_DELAYS_MS;
  const maxRetries = Math.max(0, maxAttempts - 1);

  return new QueryClient({
    queryCache: new QueryCache({
      onSuccess: () => {
        markOnline();
      },
      onError: (error) => {
        const classified = classifyApiError(error);
        if (classified.kind === 'auth' || classified.kind === 'forbidden') {
          markAuthError(classified);
          return;
        }
        if (classified.isRetryable) {
          markOffline(classified);
        }
      },
    }),
    defaultOptions: {
      queries: {
        retry: (failureCount, error) => {
          if (isConnectionPaused()) {
            return false;
          }

          const classified = classifyApiError(error);
          if (!classified.isRetryable) {
            return false;
          }

          if (failureCount < maxRetries) {
            markRetryAttempt(failureCount + 2, classified, maxAttempts);
            return true;
          }

          return false;
        },
        retryDelay: (attemptIndex) =>
          retryDelaysMs[attemptIndex] ?? retryDelaysMs[retryDelaysMs.length - 1] ?? 1_500,
        refetchOnWindowFocus: (query) =>
          query.state.status !== 'error' && !isConnectionPaused(),
        refetchOnReconnect: false,
        refetchOnMount: (query) =>
          !(query.state.status === 'error' && isConnectionPaused()),
      },
      mutations: {
        retry: false,
      },
    },
  });
}

/**
 * Intervalo de polling seguro: para imediatamente se a query entrou em erro
 * ou se o circuito de conexão foi pausado após falhas consecutivas.
 */
export function createPollingInterval(intervalMs = 15_000) {
  return (query: { state: { status: string } }): number | false => {
    if (query.state.status === 'error' || isConnectionPaused()) {
      return false;
    }
    return intervalMs;
  };
}

/**
 * Ação manual do usuário: reabre o circuito de conexão e dispara uma nova
 * tentativa controlada das queries ativas.
 */
export async function retryActiveQueries(queryClient: QueryClient): Promise<void> {
  resetConnectionState();
  await queryClient.refetchQueries({ type: 'active' });
}
