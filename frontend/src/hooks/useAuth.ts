import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { classifyApiError, type ApiClientError } from '../services/apiClient';
import { authService } from '../services/authService';
import {
  clearConnectionState,
  markOnline,
  resetConnectionState,
} from '../services/connectionState';

export const AUTH_QUERY_KEY = ['auth', 'me'] as const;

export function useAuth() {
  const queryClient = useQueryClient();

  const sessionQuery = useQuery({
    queryKey: AUTH_QUERY_KEY,
    queryFn: async () => {
      try {
        const session = await authService.me();
        markOnline();
        return session;
      } catch (err) {
        const classified = classifyApiError(err);
        if (classified.status === 401) {
          // Resposta 401 em /auth/me significa ausência de sessão ativa (serviço saudável)
          markOnline();
          return null;
        }
        throw classified;
      }
    },
    staleTime: 60_000,
  });

  const loginMutation = useMutation({
    mutationFn: ({ email, password }: { email: string; password: string }) =>
      authService.login(email, password),
    onSuccess: async () => {
      markOnline();
      await queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY });
      await queryClient.refetchQueries({ queryKey: AUTH_QUERY_KEY });
    },
  });

  const logoutMutation = useMutation({
    mutationFn: async () => {
      try {
        await authService.logout();
      } catch {
        // Mesmo se a API estiver indisponível, encerra a sessão local com segurança
      }
    },
    onSettled: () => {
      clearConnectionState();
      queryClient.setQueryData(AUTH_QUERY_KEY, null);
      queryClient.clear();
    },
  });

  const retrySession = useCallback(async () => {
    resetConnectionState();
    await sessionQuery.refetch();
  }, [sessionQuery]);

  const clearSessionForLogin = useCallback(async () => {
    try {
      await authService.logout();
    } catch {
      // Ignora erro ao limpar cookie se o serviço estiver fora do ar
    }
    clearConnectionState();
    queryClient.clear();
    queryClient.setQueryData(AUTH_QUERY_KEY, null);
  }, [queryClient]);

  const sessionError: ApiClientError | null = sessionQuery.isError
    ? classifyApiError(sessionQuery.error)
    : null;

  const isCheckingSession =
    sessionQuery.isLoading || (sessionQuery.isError && sessionQuery.isFetching);

  return {
    session: sessionQuery.data ?? null,
    user: sessionQuery.data?.user ?? null,
    tenant: sessionQuery.data?.tenant ?? null,
    isLoading: sessionQuery.isLoading,
    isFetching: sessionQuery.isFetching,
    isCheckingSession,
    isError: sessionQuery.isError,
    error: sessionError,
    retrySession,
    clearSessionForLogin,
    login: loginMutation.mutateAsync,
    isLoggingIn: loginMutation.isPending,
    logout: logoutMutation.mutateAsync,
    isLoggingOut: logoutMutation.isPending,
  };
}
