import { apiRequest, getApiBaseUrl } from './apiClient';
import { isConnectionPaused } from './connectionState';

export type TrackingWsState = 'connecting' | 'live' | 'reconnecting' | 'disconnected';

export type TrackingServerFrame =
  | {
      type: 'location.ack';
      routeId: string;
      recordedAt: string;
    }
  | {
      type: 'location.error';
      routeId: string | null;
      code: string;
      message: string;
    }
  | {
      type: 'driver.location';
      routeId: string;
      driverId: string;
      lat: number;
      lng: number;
      accuracyMeters: number | null;
      heading: number | null;
      speedMps: number | null;
      recordedAt: string;
    }
  | {
      type: 'driver.tracking_status';
      routeId: string;
      driverId: string;
      consentStatus: string;
      signalState: 'ONLINE' | 'STALE' | 'NO_SIGNAL' | 'NO_CONSENT';
      timestamp: string;
    };

export type TrackingClientFrame =
  | {
      type: 'location.ping';
      routeId: string;
      lat: number;
      lng: number;
      accuracyMeters?: number | null;
      heading?: number | null;
      speedMps?: number | null;
      recordedAt?: string;
    }
  | {
      type: 'tracking.subscribe';
      routeId: string;
    }
  | {
      type: 'tracking.unsubscribe';
      routeId: string;
    };

export interface TrackingWsOptions {
  onStateChange?: (state: TrackingWsState) => void;
  onMessage?: (frame: TrackingServerFrame) => void;
  onOpen?: () => void;
  maxReconnectAttempts?: number;
  reconnectDelaysMs?: readonly number[];
}

export interface TrackingWsConnection {
  send: (frame: TrackingClientFrame) => boolean;
  getState: () => TrackingWsState;
  close: () => void;
}

const DEFAULT_MAX_RECONNECT_ATTEMPTS = 2; // DEC-021
const DEFAULT_RECONNECT_DELAYS_MS = [1_500, 3_000] as const;

export function getTrackingWsUrl(): string {
  const explicit = (import.meta.env.VITE_WS_URL as string | undefined)?.trim();
  if (explicit) {
    return explicit;
  }

  const apiBase = getApiBaseUrl().replace(/\/$/, '');
  if (apiBase.startsWith('https://')) {
    return `wss://${apiBase.slice('https://'.length)}/ws/tracking`;
  }
  if (apiBase.startsWith('http://')) {
    return `ws://${apiBase.slice('http://'.length)}/ws/tracking`;
  }

  const proto = typeof window !== 'undefined' && window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const host = typeof window !== 'undefined' ? window.location.host : 'localhost:3333';
  return `${proto}//${host}${apiBase}/ws/tracking`;
}

/**
 * TRD §5.3 / DEC-021:
 * Cliente WebSocket dedicado para telemetria GPS (`WS /api/ws/tracking`).
 * - Reaproveita o cookie HttpOnly no handshake HTTP upgrade.
 * - Respeita o circuit breaker global (`isConnectionPaused`) e limita reconexões
 *   a no máximo 2 tentativas curtas (1500ms, 3000ms), encerrando limpo sem loops infinitos.
 */
export function createTrackingWsClient(options: TrackingWsOptions): TrackingWsConnection {
  if (typeof window === 'undefined' || typeof WebSocket === 'undefined') {
    return {
      send: () => false,
      getState: () => 'disconnected',
      close: () => {},
    };
  }

  const maxReconnectAttempts = options.maxReconnectAttempts ?? DEFAULT_MAX_RECONNECT_ATTEMPTS;
  const reconnectDelaysMs = options.reconnectDelaysMs ?? DEFAULT_RECONNECT_DELAYS_MS;

  let disposed = false;
  let state: TrackingWsState = 'disconnected';
  let consecutiveErrors = 0;
  let socket: WebSocket | null = null;
  let reconnectTimer: ReturnType<typeof globalThis.setTimeout> | null = null;

  const setState = (next: TrackingWsState) => {
    state = next;
    options.onStateChange?.(next);
  };

  const clearReconnectTimer = () => {
    if (reconnectTimer !== null) {
      globalThis.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  };

  const open = (isRetry: boolean) => {
    if (disposed) return;

    if (isConnectionPaused()) {
      setState('disconnected');
      return;
    }

    setState(isRetry ? 'reconnecting' : 'connecting');

    const explicitWsUrl = (import.meta.env.VITE_WS_URL as string | undefined)?.trim();

    const connectWithUrl = (wsUrl: string) => {
      if (disposed || isConnectionPaused()) {
        setState('disconnected');
        return;
      }

      let ws: WebSocket;
      try {
        ws = new WebSocket(wsUrl);
      } catch {
        setState('disconnected');
        return;
      }

      socket = ws;

      ws.onopen = () => {
        if (disposed || socket !== ws) return;
        consecutiveErrors = 0;
        setState('live');
        options.onOpen?.();
      };

      ws.onmessage = (event) => {
        if (disposed || socket !== ws) return;
        try {
          const parsed = JSON.parse(String(event.data)) as TrackingServerFrame;
          options.onMessage?.(parsed);
        } catch {
          // Ignora frames malformados
        }
      };

      ws.onclose = (event) => {
        if (socket === ws) {
          socket = null;
        }

        if (disposed || isConnectionPaused()) {
          setState('disconnected');
          return;
        }

        // Não reconecta em erro de autenticação/autorização (4401/4403)
        if (event.code === 4401 || event.code === 4403) {
          setState('disconnected');
          return;
        }

        if (consecutiveErrors < maxReconnectAttempts) {
          const delayMs =
            reconnectDelaysMs[consecutiveErrors] ??
            reconnectDelaysMs[reconnectDelaysMs.length - 1] ??
            3_000;
          consecutiveErrors += 1;
          setState('reconnecting');

          clearReconnectTimer();
          reconnectTimer = globalThis.setTimeout(() => {
            reconnectTimer = null;
            open(true);
          }, delayMs);
          return;
        }

        setState('disconnected');
      };

      ws.onerror = () => {
        // onclose tratará o encerramento/retentativa controlada
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          try {
            ws.close();
          } catch {
            // ignore
          }
        }
      };
    };

    const baseWsUrl = getTrackingWsUrl();

    // Quando o WebSocket aponta diretamente para outro host (ex.: Render) enquanto a API usa proxy same-origin (/api na Vercel),
    // solicita um ticket efêmero de 60s autenticado pelo cookie HttpOnly first-party.
    if (explicitWsUrl) {
      apiRequest<{ ticket: string }>('/auth/ws-ticket', { method: 'POST', timeoutMs: 5_000 })
        .then(({ ticket }) => {
          const sep = baseWsUrl.includes('?') ? '&' : '?';
          connectWithUrl(`${baseWsUrl}${sep}ticket=${encodeURIComponent(ticket)}`);
        })
        .catch(() => {
          connectWithUrl(baseWsUrl);
        });
      return;
    }

    connectWithUrl(baseWsUrl);
  };

  open(false);

  return {
    send(frame: TrackingClientFrame): boolean {
      if (!socket || socket.readyState !== WebSocket.OPEN) {
        return false;
      }
      try {
        socket.send(JSON.stringify(frame));
        return true;
      } catch {
        return false;
      }
    },
    getState() {
      return state;
    },
    close() {
      disposed = true;
      clearReconnectTimer();
      if (socket) {
        const active = socket;
        socket = null;
        try {
          active.close(1000, 'Client closed');
        } catch {
          // ignore
        }
      }
      setState('disconnected');
    },
  };
}
