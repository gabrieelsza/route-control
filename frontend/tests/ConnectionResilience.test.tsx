import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../src/App';
import { ApiClientError } from '../src/services/apiClient';
import { authService } from '../src/services/authService';
import {
  clearConnectionState,
  isConnectionPaused,
  markOffline,
  markOnline,
} from '../src/services/connectionState';
import { createAppQueryClient, createPollingInterval } from '../src/services/queryClient';
import { subscribeLiveEvents, type SseConnectionState } from '../src/services/sseClient';

vi.mock('../src/services/authService', () => ({
  authService: {
    me: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
  },
}));

function renderAppWithPolicy(initialRoute = '/') {
  const queryClient = createAppQueryClient({
    maxAttempts: 3,
    retryDelaysMs: [15, 15],
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialRoute]}>
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('Resiliência de Conexão, Autenticação e Padrão de Telas de Erro', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearConnectionState();
  });

  it('realiza tentativas curtas e limitadas (3 no total), pausa novas requisições ao falhar e só reconecta quando o usuário solicita', async () => {
    vi.mocked(authService.me).mockRejectedValue(
      new ApiClientError(0, 'NETWORK_ERROR', 'Não foi possível conectar ao servidor.')
    );

    renderAppWithPolicy('/');

    // Exibe a nova tela de inicialização animada enquanto tenta conectar
    expect(screen.getByText(/INICIANDO PLATAFORMA/i)).toBeInTheDocument();

    // Após 3 tentativas (1 inicial + 2 retentativas), exibe a tela padronizada de erro e pausa
    await waitFor(() => {
      expect(screen.getByText(/NÃO FOI POSSÍVEL CONECTAR/i)).toBeInTheDocument();
    });

    expect(authService.me).toHaveBeenCalledTimes(3);
    expect(isConnectionPaused()).toBe(true);
    expect(screen.getByText(/3 TENTATIVAS REALIZADAS/i)).toBeInTheDocument();
    expect(
      screen.getByText(/REQUISIÇÕES AUTOMÁTICAS PAUSADAS ATÉ NOVA SOLICITAÇÃO/i)
    ).toBeInTheDocument();

    // Aguarda um intervalo para confirmar que NENHUMA requisição extra ocorre em segundo plano
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(authService.me).toHaveBeenCalledTimes(3);

    // Serviço volta (retornando 401 — sem sessão): usuário clica em "Tentar novamente"
    vi.mocked(authService.me).mockRejectedValueOnce(
      new ApiClientError(401, 'UNAUTHORIZED', 'Sessão não autenticada.')
    );

    fireEvent.click(screen.getByRole('button', { name: /Tentar novamente/i }));

    await waitFor(() => {
      expect(screen.getByText('CONTROLE DE ROTAS')).toBeInTheDocument();
    });

    expect(authService.me).toHaveBeenCalledTimes(4);
    expect(isConnectionPaused()).toBe(false);
  });

  it('não faz retentativas em erro de acesso bloqueado (403) e exibe tela padronizada com opção de ir ao login', async () => {
    vi.mocked(authService.me).mockRejectedValue(
      new ApiClientError(
        403,
        'USER_INACTIVE',
        'Seu usuário está desativado. Entre em contato com o gestor da sua empresa.'
      )
    );
    vi.mocked(authService.logout).mockResolvedValue(undefined);

    renderAppWithPolicy('/app');

    await waitFor(() => {
      expect(screen.getByText(/ACESSO TEMPORARIAMENTE RESTRITO/i)).toBeInTheDocument();
    });

    // Erro 403 nunca dispara retentativas automáticas
    expect(authService.me).toHaveBeenCalledTimes(1);
    expect(isConnectionPaused()).toBe(true);
    expect(
      screen.getByText(/Seu usuário está desativado\. Entre em contato com o gestor/i)
    ).toBeInTheDocument();

    // Usuário volta para o Login sem loop
    vi.mocked(authService.me).mockRejectedValueOnce(
      new ApiClientError(401, 'UNAUTHORIZED', 'Sessão não autenticada.')
    );
    fireEvent.click(screen.getByRole('button', { name: /Voltar para o Login/i }));

    await waitFor(() => {
      expect(screen.getByLabelText(/E-MAIL DE ACESSO/i)).toBeInTheDocument();
    });
  });

  it('encerra imediatamente o EventSource em erro e limita reconexões SSE sem loop infinito', async () => {
    const createdSources: Array<{
      closed: boolean;
      trigger: (eventName: string) => void;
    }> = [];

    class FakeEventSource {
      private listeners = new Map<string, Array<(ev: Event) => void>>();
      public closed = false;

      constructor(_url: string, _init?: EventSourceInit) {
        createdSources.push({
          get closed() {
            return instance.closed;
          },
          trigger: (eventName: string) => {
            for (const fn of instance.listeners.get(eventName) ?? []) {
              fn(new Event(eventName));
            }
          },
        });
        // eslint-disable-next-line @typescript-eslint/no-this-alias
        const instance = this;
      }

      addEventListener(type: string, listener: (ev: Event) => void) {
        const list = this.listeners.get(type) ?? [];
        list.push(listener);
        this.listeners.set(type, list);
      }

      removeEventListener(type: string, listener: (ev: Event) => void) {
        const list = this.listeners.get(type) ?? [];
        this.listeners.set(
          type,
          list.filter((fn) => fn !== listener)
        );
      }

      close() {
        this.closed = true;
      }
    }

    const originalEventSource = globalThis.EventSource;
    globalThis.EventSource = FakeEventSource as unknown as typeof EventSource;

    const states: SseConnectionState[] = [];
    try {
      const unsubscribe = subscribeLiveEvents({
        maxReconnectAttempts: 2,
        reconnectDelaysMs: [10, 10],
        onStateChange: (s) => states.push(s),
        onEvent: () => {},
      });

      // 1ª conexão falha -> fecha imediatamente e agenda tentativa 1
      expect(createdSources).toHaveLength(1);
      createdSources[0].trigger('error');
      expect(createdSources[0].closed).toBe(true);

      await waitFor(() => expect(createdSources).toHaveLength(2));
      createdSources[1].trigger('error');
      expect(createdSources[1].closed).toBe(true);

      await waitFor(() => expect(createdSources).toHaveLength(3));
      createdSources[2].trigger('error');
      expect(createdSources[2].closed).toBe(true);

      // Após 1 inicial + 2 retentativas, encerra definitivamente em 'disconnected'
      await new Promise((resolve) => setTimeout(resolve, 60));
      expect(createdSources).toHaveLength(3);
      expect(states[states.length - 1]).toBe('disconnected');

      unsubscribe();
    } finally {
      globalThis.EventSource = originalEventSource;
    }
  });

  it('createPollingInterval interrompe o polling imediatamente em erro ou quando o circuito está pausado', () => {
    const intervalFn = createPollingInterval(15_000);

    markOnline();
    expect(intervalFn({ state: { status: 'success' } } as never)).toBe(15_000);
    expect(intervalFn({ state: { status: 'error' } } as never)).toBe(false);

    markOffline(new ApiClientError(0, 'NETWORK_ERROR', 'Offline'));
    expect(intervalFn({ state: { status: 'success' } } as never)).toBe(false);
  });
});
