import { getApiBaseUrl } from './apiClient';
import { isConnectionPaused } from './connectionState';

export type LiveEventType =
  | 'route.published'
  | 'route.updated'
  | 'route.started'
  | 'stop.updated'
  | 'route.completed';

export interface LiveEventPayload {
  routeId?: string;
  stopId?: string;
  deliveryId?: string;
  driverId?: string;
  previousDriverId?: string;
  status?: string;
  changeType?: string;
  timestamp?: string;
  startedAt?: string;
  completedAt?: string;
}

export type SseConnectionState = 'connecting' | 'live' | 'reconnecting' | 'disconnected';

export interface SseSubscriptionHandlers {
  onStateChange?: (state: SseConnectionState) => void;
  onEvent: (eventType: LiveEventType, payload: LiveEventPayload) => void;
  maxReconnectAttempts?: number;
  reconnectDelaysMs?: readonly number[];
}

const LIVE_EVENT_TYPES: LiveEventType[] = [
  'route.published',
  'route.updated',
  'route.started',
  'stop.updated',
  'route.completed',
];

const DEFAULT_MAX_RECONNECT_ATTEMPTS = 2;
const DEFAULT_RECONNECT_DELAYS_MS = [1_500, 3_000] as const;

/**
 * TRD §5.2:
 * Cliente SSE nativo HTTP com autenticação via cookie HttpOnly (withCredentials: true)
 * e reconexão controlada/limitada — encerra imediatamente o EventSource em erro e
 * realiza no máximo `maxReconnectAttempts` tentativas curtas, evitando loops infinitos.
 */
export function subscribeLiveEvents(handlers: SseSubscriptionHandlers): () => void {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') {
    return () => {};
  }

  const maxReconnectAttempts = handlers.maxReconnectAttempts ?? DEFAULT_MAX_RECONNECT_ATTEMPTS;
  const reconnectDelaysMs = handlers.reconnectDelaysMs ?? DEFAULT_RECONNECT_DELAYS_MS;

  let disposed = false;
  let consecutiveErrors = 0;
  let reconnectTimer: ReturnType<typeof globalThis.setTimeout> | null = null;
  let activeCleanup: (() => void) | null = null;

  const clearReconnectTimer = () => {
    if (reconnectTimer !== null) {
      globalThis.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  };

  const closeActiveSource = () => {
    if (activeCleanup) {
      const cleanup = activeCleanup;
      activeCleanup = null;
      cleanup();
    }
  };

  const openConnection = (isRetry: boolean) => {
    if (disposed) return;

    if (isConnectionPaused()) {
      handlers.onStateChange?.('disconnected');
      return;
    }

    handlers.onStateChange?.(isRetry ? 'reconnecting' : 'connecting');

    const streamUrl = `${getApiBaseUrl()}/events/stream`;
    const source = new EventSource(streamUrl, { withCredentials: true });

    const handleOpen = () => {
      if (disposed) return;
      consecutiveErrors = 0;
      handlers.onStateChange?.('live');
    };

    const handleConnected = () => {
      if (disposed) return;
      consecutiveErrors = 0;
      handlers.onStateChange?.('live');
    };

    const handleError = () => {
      // Fecha imediatamente o EventSource nativo para impedir o navegador de reconectar em loop infinito
      closeActiveSource();

      if (disposed || isConnectionPaused()) {
        handlers.onStateChange?.('disconnected');
        return;
      }

      if (consecutiveErrors < maxReconnectAttempts) {
        const delayMs =
          reconnectDelaysMs[consecutiveErrors] ??
          reconnectDelaysMs[reconnectDelaysMs.length - 1] ??
          3_000;
        consecutiveErrors += 1;
        handlers.onStateChange?.('reconnecting');

        clearReconnectTimer();
        reconnectTimer = globalThis.setTimeout(() => {
          reconnectTimer = null;
          openConnection(true);
        }, delayMs);
        return;
      }

      // Esgotou as tentativas limitadas: para totalmente até ação manual do usuário
      handlers.onStateChange?.('disconnected');
    };

    source.addEventListener('open', handleOpen);
    source.addEventListener('connected', handleConnected);
    source.addEventListener('error', handleError);

    const listeners = LIVE_EVENT_TYPES.map((eventType) => {
      const listener = (event: MessageEvent<string>) => {
        try {
          const parsed = event.data ? (JSON.parse(event.data) as LiveEventPayload) : {};
          handlers.onEvent(eventType, parsed);
        } catch {
          handlers.onEvent(eventType, {});
        }
      };
      source.addEventListener(eventType, listener as EventListener);
      return { eventType, listener };
    });

    activeCleanup = () => {
      source.removeEventListener('open', handleOpen);
      source.removeEventListener('connected', handleConnected);
      source.removeEventListener('error', handleError);
      for (const { eventType, listener } of listeners) {
        source.removeEventListener(eventType, listener as EventListener);
      }
      source.close();
    };
  };

  openConnection(false);

  return () => {
    disposed = true;
    clearReconnectTimer();
    closeActiveSource();
  };
}
