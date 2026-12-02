import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { useConnectionState } from '../services/connectionState';
import {
  subscribeLiveEvents,
  type LiveEventPayload,
  type LiveEventType,
  type SseConnectionState,
} from '../services/sseClient';

export interface LiveEventsStatus {
  connectionState: SseConnectionState;
  lastEventAt: string | null;
  reconnect: () => void;
}

const LiveEventsContext = createContext<LiveEventsStatus | null>(null);

/**
 * TRD §5.2:
 * Escuta eventos SSE do tenant (1 conexão por aba) e invalida seletivamente as chaves
 * do TanStack Query. Pausa automaticamente se a conexão global estiver pausada/offline
 * ou com erro de autenticação, evitando reconexões contínuas em erro.
 */
export function useLiveEvents(enabled = true): LiveEventsStatus {
  const queryClient = useQueryClient();
  const connection = useConnectionState();
  const [connectionState, setConnectionState] = useState<SseConnectionState>('connecting');
  const [lastEventAt, setLastEventAt] = useState<string | null>(null);
  const [reconnectNonce, setReconnectNonce] = useState(0);

  const shouldConnect = enabled && !connection.paused;

  const reconnect = useCallback(() => {
    setReconnectNonce((prev) => prev + 1);
  }, []);

  useEffect(() => {
    if (!shouldConnect) {
      setConnectionState('disconnected');
      return;
    }

    const unsubscribe = subscribeLiveEvents({
      onStateChange: (nextState) => {
        setConnectionState(nextState);
      },
      onEvent: (eventType: LiveEventType, payload: LiveEventPayload) => {
        setLastEventAt(new Date().toISOString());

        void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
        void queryClient.invalidateQueries({ queryKey: ['company', 'summary'] });
        void queryClient.invalidateQueries({ queryKey: ['routes'] });
        void queryClient.invalidateQueries({ queryKey: ['driver', 'routes'] });

        if (payload.routeId) {
          void queryClient.invalidateQueries({ queryKey: ['route', payload.routeId] });
          void queryClient.invalidateQueries({ queryKey: ['route-live', payload.routeId] });
          void queryClient.invalidateQueries({ queryKey: ['driver', 'route', payload.routeId] });
        }

        if (
          eventType === 'stop.updated' ||
          eventType === 'route.completed' ||
          eventType === 'route.updated' ||
          eventType === 'route.published'
        ) {
          void queryClient.invalidateQueries({ queryKey: ['deliveries'] });
        }

        if (eventType === 'route.completed') {
          void queryClient.invalidateQueries({ queryKey: ['history'] });
        }
      },
    });

    return unsubscribe;
  }, [shouldConnect, queryClient, reconnectNonce]);

  return { connectionState, lastEventAt, reconnect };
}

export function LiveEventsProvider({ children }: { children: ReactNode }) {
  const status = useLiveEvents(true);
  return <LiveEventsContext.Provider value={status}>{children}</LiveEventsContext.Provider>;
}

export function useLiveEventsStatus(): LiveEventsStatus {
  const ctx = useContext(LiveEventsContext);
  if (ctx) {
    return ctx;
  }
  return { connectionState: 'live', lastEventAt: null, reconnect: () => {} };
}
