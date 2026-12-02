import { useCallback, useEffect, useRef, useState } from 'react';
import { driverRoutesService } from '../services/driverRoutesService';
import {
  createTrackingWsClient,
  type TrackingWsConnection,
  type TrackingWsState,
} from '../services/trackingWsClient';
import type { TrackingConsentStatus } from '../types/api';

export interface DriverLocationTrackerState {
  isTracking: boolean;
  transport: 'ws' | 'rest' | 'idle';
  wsState: TrackingWsState;
  lastSentAt: string | null;
  geoError: string | null;
  triggerImmediatePing: () => void;
}

export interface UseDriverLocationTrackerOptions {
  routeId: string | undefined;
  isRouteInProgress: boolean;
  consentStatus: TrackingConsentStatus | string | undefined;
  minIntervalMs?: number;
}

const DEFAULT_MIN_INTERVAL_MS = 15_000; // TRD §5.3 / ADR-008

/**
 * RNF-002 / RN-017 / TRD §5.3:
 * Único módulo autorizado no frontend a acionar `navigator.geolocation`.
 * - Ativo EXCLUSIVAMENTE quando `isRouteInProgress === true` e `consentStatus === 'GRANTED'`.
 * - Envia pings throttled (~15s) via WebSocket dedicado (`WS /api/ws/tracking`) com fallback
 *   transparente para REST (`POST /api/driver/routes/:id/location`) e envio imediato no
 *   retorno à aba (`visibilitychange`).
 * - Interrompe imediatamente `clearWatch` e fecha o WebSocket ao encerrar rota, revogar
 *   consentimento ou desmontar o componente.
 */
export function useDriverLocationTracker({
  routeId,
  isRouteInProgress,
  consentStatus,
  minIntervalMs = DEFAULT_MIN_INTERVAL_MS,
}: UseDriverLocationTrackerOptions): DriverLocationTrackerState {
  const shouldTrack = Boolean(routeId && isRouteInProgress && consentStatus === 'GRANTED');

  const [wsState, setWsState] = useState<TrackingWsState>('disconnected');
  const [transport, setTransport] = useState<'ws' | 'rest' | 'idle'>('idle');
  const [lastSentAt, setLastSentAt] = useState<string | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);

  const wsRef = useRef<TrackingWsConnection | null>(null);
  const lastSentMsRef = useRef<number>(0);
  const latestCoordsRef = useRef<{
    lat: number;
    lng: number;
    accuracyMeters: number | null;
    heading: number | null;
    speedMps: number | null;
  } | null>(null);

  const sendCoordinates = useCallback(
    async (
      coords: {
        lat: number;
        lng: number;
        accuracyMeters: number | null;
        heading: number | null;
        speedMps: number | null;
      },
      force = false
    ) => {
      if (!shouldTrack || !routeId) return;

      const nowMs = Date.now();
      if (!force && nowMs - lastSentMsRef.current < minIntervalMs) {
        return;
      }

      lastSentMsRef.current = nowMs;
      const recordedAt = new Date(nowMs).toISOString();

      const sentViaWs = wsRef.current?.send({
        type: 'location.ping',
        routeId,
        lat: coords.lat,
        lng: coords.lng,
        accuracyMeters: coords.accuracyMeters,
        heading: coords.heading,
        speedMps: coords.speedMps,
        recordedAt,
      });

      if (sentViaWs) {
        setTransport('ws');
        setLastSentAt(recordedAt);
        setGeoError(null);
        return;
      }

      // Fallback REST transparente quando WS estiver indisponível ou reconectando
      try {
        await driverRoutesService.postLocation(routeId, {
          lat: coords.lat,
          lng: coords.lng,
          accuracyMeters: coords.accuracyMeters,
          heading: coords.heading,
          speedMps: coords.speedMps,
          recordedAt,
        });
        setTransport('rest');
        setLastSentAt(recordedAt);
        setGeoError(null);
      } catch {
        // Falha silenciosa transitória: execução das entregas nunca é bloqueada (RN-017)
      }
    },
    [shouldTrack, routeId, minIntervalMs]
  );

  const triggerImmediatePing = useCallback(() => {
    if (!shouldTrack) return;
    if (latestCoordsRef.current) {
      void sendCoordinates(latestCoordsRef.current, true);
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracyMeters: Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null,
            heading:
              typeof pos.coords.heading === 'number' && Number.isFinite(pos.coords.heading) && pos.coords.heading >= 0
                ? pos.coords.heading
                : null,
            speedMps:
              typeof pos.coords.speed === 'number' && Number.isFinite(pos.coords.speed) && pos.coords.speed >= 0
                ? pos.coords.speed
                : null,
          };
          latestCoordsRef.current = coords;
          void sendCoordinates(coords, true);
        },
        () => {
          // Erro capturado pelo watchPosition
        },
        { enableHighAccuracy: true, maximumAge: 10_000, timeout: 10_000 }
      );
    }
  }, [shouldTrack, sendCoordinates]);

  useEffect(() => {
    if (!shouldTrack || !routeId) {
      wsRef.current?.close();
      wsRef.current = null;
      latestCoordsRef.current = null;
      lastSentMsRef.current = 0;
      setWsState('disconnected');
      setTransport('idle');
      setGeoError(null);
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoError('Geolocalização não suportada neste navegador.');
      return;
    }

    const wsClient = createTrackingWsClient({
      onStateChange: (nextState) => {
        setWsState(nextState);
      },
      onMessage: (frame) => {
        if (frame.type === 'location.ack') {
          setLastSentAt(frame.recordedAt);
          setTransport('ws');
        }
      },
    });
    wsRef.current = wsClient;

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const coords = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracyMeters: Number.isFinite(position.coords.accuracy)
            ? position.coords.accuracy
            : null,
          heading:
            typeof position.coords.heading === 'number' &&
            Number.isFinite(position.coords.heading) &&
            position.coords.heading >= 0
              ? position.coords.heading
              : null,
          speedMps:
            typeof position.coords.speed === 'number' &&
            Number.isFinite(position.coords.speed) &&
            position.coords.speed >= 0
              ? position.coords.speed
              : null,
        };
        latestCoordsRef.current = coords;
        setGeoError(null);
        void sendCoordinates(coords, false);
      },
      (err) => {
        if (err.code === 1) {
          setGeoError(
            'Permissão de GPS bloqueada no navegador. Você pode seguir normalmente com as entregas.'
          );
        } else if (err.code === 2) {
          setGeoError('Sinal GPS temporariamente indisponível.');
        } else {
          setGeoError('Aguardando leitura do GPS do dispositivo.');
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 10_000,
        timeout: 15_000,
      }
    );

    // Envio imediato ao retornar do app Google Maps para a aba (TRD §5.3)
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && latestCoordsRef.current) {
        void sendCoordinates(latestCoordsRef.current, true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      navigator.geolocation.clearWatch(watchId);
      wsClient.close();
      if (wsRef.current === wsClient) {
        wsRef.current = null;
      }
      setWsState('disconnected');
      setTransport('idle');
    };
  }, [shouldTrack, routeId, sendCoordinates]);

  return {
    isTracking: shouldTrack,
    transport,
    wsState,
    lastSentAt,
    geoError,
    triggerImmediatePing,
  };
}
