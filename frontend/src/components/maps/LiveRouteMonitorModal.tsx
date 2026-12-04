import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Radio, RefreshCw, ShieldAlert } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { isConnectionPaused, resetConnectionState } from '../../services/connectionState';
import { createPollingInterval } from '../../services/queryClient';
import { routeService } from '../../services/routeService';
import {
  createTrackingWsClient,
  type TrackingServerFrame,
  type TrackingWsState,
} from '../../services/trackingWsClient';
import type {
  TrackingLocationPoint,
  TrackingSignalState,
} from '../../types/api';
import { formatTimeBR } from '../../utils/formatters';
import { Button } from '../ui/Button';
import { ErrorState } from '../ui/ErrorDisplay';
import { LoadingState } from '../ui/LoadingScreen';
import { Modal } from '../ui/Modal';
import { MonoLabel } from '../ui/MonoLabel';
import { StatusBadge } from '../ui/StatusBadge';

const LazyRoutePreviewMap = lazy(() =>
  import('./RoutePreviewMap').then((mod) => ({ default: mod.RoutePreviewMap }))
);

interface LiveRouteMonitorModalProps {
  routeId: string | null;
  onClose: () => void;
}

function getSignalPresentation(
  signalState: TrackingSignalState,
  isInactiveAlert: boolean,
  inactiveMinutes: number | null,
  thresholdMinutes: number
): { label: string; dotColor: 'green' | 'amber' | 'red' | 'none'; toneClass: string } {
  if (signalState === 'NO_CONSENT') {
    return {
      label: 'LOCALIZAÇÃO NÃO AUTORIZADA',
      dotColor: 'none',
      toneClass: 'bg-[var(--bg-surface-subtle)] text-[var(--fg-muted)]',
    };
  }
  if (isInactiveAlert) {
    return {
      label: `INATIVO > ${thresholdMinutes} MIN (${inactiveMinutes ?? thresholdMinutes} MIN)`,
      dotColor: 'red',
      toneClass: 'bg-[#ff0000]/14 text-[#ff3b30]',
    };
  }
  if (signalState === 'ONLINE') {
    return {
      label: 'GPS ONLINE',
      dotColor: 'green',
      toneClass: 'bg-[#2f7d4c]/14 text-[#4caf71]',
    };
  }
  if (signalState === 'STALE') {
    return {
      label: `SEM SINAL RECENTE${inactiveMinutes !== null ? ` (${inactiveMinutes} MIN)` : ''}`,
      dotColor: 'amber',
      toneClass: 'bg-[#c98a1a]/14 text-[#e0a236]',
    };
  }
  return {
    label: 'AGUARDANDO PRIMEIRO SINAL',
    dotColor: 'amber',
    toneClass: 'bg-[#c98a1a]/14 text-[#e0a236]',
  };
}

/**
 * RF-019 / RN-017 / ADR-008:
 * Modal sob demanda "Acompanhar ao Vivo":
 * - Abre conexão WebSocket dedicada (`WS /api/ws/tracking`) apenas enquanto aberto.
 * - Carrega Leaflet via React.lazy mantendo o Dashboard inicial leve.
 * - Faz fallback transparente para polling 15s de `GET /api/routes/:id/live`.
 */
export function LiveRouteMonitorModal({ routeId, onClose }: LiveRouteMonitorModalProps) {
  const isOpen = Boolean(routeId);
  const [wsState, setWsState] = useState<TrackingWsState>('disconnected');
  const [liveLocationOverride, setLiveLocationOverride] =
    useState<TrackingLocationPoint | null>(null);
  const [liveTrailAdditions, setLiveTrailAdditions] = useState<TrackingLocationPoint[]>([]);
  const [liveStatusOverride, setLiveStatusOverride] = useState<{
    consentStatus: string;
    signalState: TrackingSignalState;
    timestamp: string;
  } | null>(null);

  // Limpa overrides locais quando muda o routeId ou fecha modal
  useEffect(() => {
    setLiveLocationOverride(null);
    setLiveTrailAdditions([]);
    setLiveStatusOverride(null);
    setWsState('disconnected');
  }, [routeId]);

  const liveQuery = useQuery({
    queryKey: ['route-live', routeId],
    queryFn: () => routeService.getRouteLive(routeId!),
    enabled: isOpen,
    refetchInterval: createPollingInterval(15_000),
    refetchOnWindowFocus: (query) =>
      query.state.status !== 'error' && !isConnectionPaused(),
  });

  // Canal WebSocket dedicado aberto sob demanda enquanto o modal está aberto (TRD §5.3)
  useEffect(() => {
    if (!isOpen || !routeId) return;

    const client = createTrackingWsClient({
      onStateChange: (next) => setWsState(next),
      onOpen: () => {
        client.send({ type: 'tracking.subscribe', routeId });
      },
      onMessage: (frame: TrackingServerFrame) => {
        if (frame.type === 'driver.location' && frame.routeId === routeId) {
          const point: TrackingLocationPoint = {
            lat: frame.lat,
            lng: frame.lng,
            accuracyMeters: frame.accuracyMeters,
            heading: frame.heading,
            speedMps: frame.speedMps,
            recordedAt: frame.recordedAt,
          };
          setLiveLocationOverride(point);
          setLiveStatusOverride((prev) => ({
            consentStatus: prev?.consentStatus ?? 'GRANTED',
            signalState: 'ONLINE',
            timestamp: frame.recordedAt,
          }));
          setLiveTrailAdditions((prev) => [...prev.slice(-99), point]);
        } else if (frame.type === 'driver.tracking_status' && frame.routeId === routeId) {
          setLiveStatusOverride({
            consentStatus: frame.consentStatus,
            signalState: frame.signalState,
            timestamp: frame.timestamp,
          });
        }
      },
    });

    return () => {
      client.send({ type: 'tracking.unsubscribe', routeId });
      client.close();
    };
  }, [isOpen, routeId]);

  const data = liveQuery.data;

  const effectiveLocation = useMemo<TrackingLocationPoint | null>(() => {
    if (!data) return liveLocationOverride;
    if (!liveLocationOverride) return data.tracking.lastLocation;
    if (!data.tracking.lastLocation) return liveLocationOverride;
    return new Date(liveLocationOverride.recordedAt).getTime() >=
      new Date(data.tracking.lastLocation.recordedAt).getTime()
      ? liveLocationOverride
      : data.tracking.lastLocation;
  }, [data, liveLocationOverride]);

  const effectiveTrail = useMemo<Array<{ lat: number; lng: number }>>(() => {
    const base = data?.tracking.recentTrail ?? [];
    const combined = [...base, ...liveTrailAdditions];
    const deduped: Array<{ lat: number; lng: number }> = [];
    const seen = new Set<string>();
    for (const pt of combined) {
      const key = `${pt.recordedAt}|${pt.lat.toFixed(5)}|${pt.lng.toFixed(5)}`;
      if (!seen.has(key)) {
        seen.add(key);
        deduped.push({ lat: pt.lat, lng: pt.lng });
      }
    }
    return deduped.slice(-100);
  }, [data?.tracking.recentTrail, liveTrailAdditions]);

  const effectiveConsent =
    liveStatusOverride?.consentStatus ?? data?.tracking.consentStatus ?? 'NOT_ASKED';
  const effectiveSignal: TrackingSignalState =
    liveStatusOverride?.signalState ?? data?.tracking.signalState ?? 'NO_CONSENT';
  const isInactiveAlert =
    effectiveSignal === 'ONLINE'
      ? false
      : Boolean(data?.tracking.isInactiveAlert && effectiveConsent === 'GRANTED');
  const thresholdMinutes = data?.tracking.inactivityThresholdMinutes ?? 5;

  const signalBadge = getSignalPresentation(
    effectiveSignal,
    isInactiveAlert,
    data?.tracking.inactiveMinutes ?? null,
    thresholdMinutes
  );

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      size="wide"
      tag={
        data
          ? `ACOMPANHAMENTO AO VIVO • ${data.route.driver.name}`
          : 'ACOMPANHAMENTO EM TEMPO REAL'
      }
      title={data?.route.title ?? 'Carregando acompanhamento...'}
      footer={
        <div className="flex justify-end">
          <Button variant="outline" size="compact" onClick={onClose}>
            Fechar
          </Button>
        </div>
      }
    >
      {(liveQuery.isLoading || (liveQuery.isError && liveQuery.isFetching)) && !data && (
        <LoadingState
          label="CONECTANDO AO ACOMPANHAMENTO AO VIVO..."
          description="Buscando última posição GPS, trilha recente e feed de entregas."
          compact
        />
      )}

      {liveQuery.isError && !data && !liveQuery.isFetching && (
        <ErrorState
          error={liveQuery.error}
          onRetry={() => {
            resetConnectionState();
            void liveQuery.refetch();
          }}
          isRetrying={liveQuery.isFetching}
          compact
        />
      )}

      {data && (
        <div className="space-y-5">
          {/* Barra superior de status GPS, consentimento e progresso */}
          <div className="surface-inset p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <StatusBadge status={data.route.status} />
              <span
                className={`font-mono-tech text-[11px] px-2.5 py-1 rounded-[4px] inline-flex items-center gap-1.5 ${signalBadge.toneClass}`}
              >
                <Radio className="w-3.5 h-3.5" />
                {signalBadge.label}
              </span>
              <span className="font-mono-tech text-[10px] px-2 py-1 rounded-[4px] bg-[var(--bg-surface)] text-[var(--fg-muted)]">
                {wsState === 'live' ? 'WS TEMPO REAL' : 'SINCRONIZAÇÃO PERIÓDICA'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono-tech text-[11px] text-[var(--fg-muted)] tabular-nums">
                {effectiveLocation
                  ? `ÚLTIMA POSIÇÃO: ${formatTimeBR(effectiveLocation.recordedAt)}`
                  : 'SEM POSIÇÃO GPS REGISTRADA'}
              </span>
              <Button
                variant="outline"
                size="compact"
                onClick={() => {
                  resetConnectionState();
                  void liveQuery.refetch();
                }}
                disabled={liveQuery.isFetching}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${liveQuery.isFetching ? 'animate-spin' : ''}`} />
                Atualizar
              </Button>
            </div>
          </div>

          {/* Alerta explícito se motorista não autorizou ou se houve inatividade > 5 min */}
          {effectiveConsent !== 'GRANTED' && (
            <div className="p-3.5 rounded-[6px] bg-[var(--bg-surface-subtle)] flex items-start gap-3 text-xs text-[var(--fg-muted)]">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[var(--fg-primary)]" />
              <div>
                <p className="font-semibold text-[var(--fg-primary)]">
                  Localização GPS não compartilhada pelo motorista
                </p>
                <p className="mt-0.5">
                  O motorista optou por executar a rota sem compartilhar GPS (ou ainda não autorizou).
                  O acompanhamento das confirmações de entrega e ocorrências continua ativo normalmente.
                </p>
              </div>
            </div>
          )}

          {isInactiveAlert && (
            <div
              role="alert"
              className="p-3.5 rounded-[6px] bg-[#ff0000]/12 flex items-start gap-3 text-xs"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#ff3b30]" />
              <div>
                <p className="font-mono-tech text-[11px] text-[#ff3b30]">
                  ALERTA DE INATIVIDADE / PERDA DE SINAL
                </p>
                <p className="mt-0.5 text-[var(--fg-primary)]">
                  Nenhuma atualização de localização ou de entrega foi recebida nos últimos{' '}
                  <strong>{data.tracking.inactiveMinutes ?? thresholdMinutes} minuto(s)</strong>{' '}
                  (limite configurado: {thresholdMinutes} min).
                </p>
              </div>
            </div>
          )}

          {/* Resumo de progresso */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="surface-card p-3.5">
              <MonoLabel>CONCLUÍDAS</MonoLabel>
              <p className="mt-1.5 text-xl font-bold tabular-nums">
                {data.progress.completed}/{data.progress.total}
              </p>
            </div>
            <div className="surface-card p-3.5">
              <MonoLabel dotColor="amber">PENDENTES</MonoLabel>
              <p className="mt-1.5 text-xl font-bold tabular-nums">{data.progress.pending}</p>
            </div>
            <div className="surface-card p-3.5">
              <MonoLabel dotColor={data.progress.failed > 0 ? 'red' : 'none'}>OCORRÊNCIAS</MonoLabel>
              <p className="mt-1.5 text-xl font-bold tabular-nums">{data.progress.failed}</p>
            </div>
            <div className="surface-card p-3.5">
              <MonoLabel dotColor="green">PROGRESSO</MonoLabel>
              <p className="mt-1.5 text-xl font-bold tabular-nums">{data.progress.completionRate}%</p>
            </div>
          </div>

          {/* Mapa + Feed Cronológico */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-7">
              <Suspense
                fallback={
                  <LoadingState
                    label="CARREGANDO MAPA EM TEMPO REAL..."
                    description="Preparando visualização das paradas e posição do motorista."
                    compact
                  />
                }
              >
                <LazyRoutePreviewMap
                  originAddress={data.route.originAddress}
                  originLat={data.route.originLat}
                  originLng={data.route.originLng}
                  stops={data.stops}
                  returnToBase={data.route.returnToBase}
                  driverLocation={effectiveConsent === 'GRANTED' ? effectiveLocation : null}
                  recentTrail={effectiveConsent === 'GRANTED' ? effectiveTrail : []}
                  driverName={data.route.driver.name}
                />
              </Suspense>
            </div>

            <div className="lg:col-span-5 space-y-3">
              <MonoLabel>{`FEED DE PROGRESSO E ALERTAS (${data.feed.length})`}</MonoLabel>

              {data.feed.length === 0 ? (
                <div className="surface-inset p-4 text-xs text-[var(--fg-muted)]">
                  Nenhum evento operacional registrado ainda nesta rota.
                </div>
              ) : (
                <ul className="space-y-2 max-h-[420px] overflow-y-auto modal-scroll pr-1.5">
                  {data.feed.map((ev) => (
                    <li
                      key={ev.id}
                      className={`surface-inset p-3 text-xs space-y-1 border-l-2 ${
                        ev.severity === 'danger'
                          ? 'border-[#ff3b30]'
                          : ev.severity === 'warning'
                            ? 'border-[#c98a1a]'
                            : ev.severity === 'success'
                              ? 'border-[#2f7d4c]'
                              : 'border-[var(--border-rule)]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-[var(--fg-primary)]">{ev.title}</span>
                        <span className="font-mono-tech text-[10px] text-[var(--fg-muted)] shrink-0 tabular-nums">
                          {formatTimeBR(ev.timestamp)}
                        </span>
                      </div>
                      {ev.detail && <p className="text-[var(--fg-muted)]">{ev.detail}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
