import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Flag,
  MapPin,
  Navigation,
  Phone,
  Play,
  Radio,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { DriverShell } from '../../components/layout/DriverShell';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/ErrorDisplay';
import { LoadingState } from '../../components/ui/LoadingScreen';
import { MonoLabel } from '../../components/ui/MonoLabel';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useDriverLocationTracker } from '../../hooks/useDriverLocationTracker';
import { ApiClientError } from '../../services/apiClient';
import { isConnectionPaused, resetConnectionState } from '../../services/connectionState';
import { driverRoutesService } from '../../services/driverRoutesService';
import type {
  CompleteStopPayload,
  DriverRouteDetailResponse,
  DriverRouteStop,
  FailStopPayload,
  FinishDriverRouteResponse,
  RevertStopPayload,
} from '../../types/api';
import {
  formatDateBR,
  formatDistance,
  formatDuration,
  formatFailureReason,
  formatTimeBR,
} from '../../utils/formatters';
import { buildRouteMapsLegs, buildSingleStopMapsUrl } from '../../utils/mapsLinks';
import { StopActionSheet, type StopActionMode } from './StopActionSheet';

type StopFilter = 'ALL' | 'PENDING' | 'COMPLETED' | 'FAILED';

function recalculateDetailCounts(detail: DriverRouteDetailResponse): DriverRouteDetailResponse {
  let completed = 0;
  let failed = 0;
  let pending = 0;
  for (const s of detail.stops) {
    if (s.status === 'COMPLETED') completed += 1;
    else if (s.status === 'FAILED') failed += 1;
    else if (s.status === 'PENDING') pending += 1;
  }
  return {
    ...detail,
    route: {
      ...detail.route,
      counts: {
        total: detail.stops.length,
        completed,
        failed,
        pending,
      },
    },
    allStopsResolved: detail.stops.length > 0 && pending === 0,
  };
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) {
    return error.message;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export function DriverRoutePage() {
  const { id: routeId } = useParams<{ id: string }>();
  const queryClient = useQueryClient();

  const [filter, setFilter] = useState<StopFilter>('ALL');
  const [sheetStop, setSheetStop] = useState<DriverRouteStop | null>(null);
  const [sheetMode, setSheetMode] = useState<StopActionMode | null>(null);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [pageBanner, setPageBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [copiedStopId, setCopiedStopId] = useState<string | null>(null);
  const [finishedSnapshot, setFinishedSnapshot] = useState<FinishDriverRouteResponse | null>(null);
  const [shareGpsOnStart, setShareGpsOnStart] = useState(true);

  const queryKey = ['driver', 'route', routeId];

  const { data, isLoading, isError, error, isFetching, refetch } = useQuery({
    queryKey,
    queryFn: () => driverRoutesService.getRoute(routeId!),
    enabled: Boolean(routeId) && !finishedSnapshot,
    refetchInterval: (query) =>
      finishedSnapshot || query.state.status === 'error' || isConnectionPaused() ? false : 15_000,
    refetchOnWindowFocus: (query) =>
      !finishedSnapshot && query.state.status !== 'error' && !isConnectionPaused(),
  });

  const activeData: DriverRouteDetailResponse | undefined = finishedSnapshot ?? data;

  const tracker = useDriverLocationTracker({
    routeId,
    isRouteInProgress: activeData?.route.status === 'IN_PROGRESS',
    consentStatus: activeData?.route.trackingConsentStatus,
  });

  const startMutation = useMutation({
    mutationFn: () =>
      driverRoutesService.startRoute(routeId!, {
        trackingConsent: shareGpsOnStart ? 'GRANTED' : 'DENIED',
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKey, updated);
      void queryClient.invalidateQueries({ queryKey: ['driver', 'routes'] });
      setPageBanner({
        type: 'success',
        message:
          updated.route.trackingConsentStatus === 'GRANTED'
            ? 'Rota iniciada com compartilhamento de localização ativo. Você já pode confirmar entregas.'
            : 'Rota iniciada sem compartilhamento de localização. Você já pode confirmar entregas.',
      });
    },
    onError: (err) => {
      setPageBanner({
        type: 'error',
        message: getErrorMessage(err, 'Não foi possível iniciar a rota.'),
      });
    },
  });

  const consentMutation = useMutation({
    mutationFn: (status: 'GRANTED' | 'REVOKED') =>
      driverRoutesService.updateTrackingConsent(routeId!, { status }),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKey, updated);
      void queryClient.invalidateQueries({ queryKey: ['driver', 'routes'] });
      setPageBanner({
        type: 'success',
        message:
          updated.route.trackingConsentStatus === 'GRANTED'
            ? 'Compartilhamento de localização GPS ativado para esta rota.'
            : 'Compartilhamento de localização GPS pausado. Sua rota continua normalmente.',
      });
    },
    onError: (err) => {
      setPageBanner({
        type: 'error',
        message: getErrorMessage(err, 'Não foi possível atualizar o compartilhamento de localização.'),
      });
    },
  });

  const completeMutation = useMutation({
    mutationFn: ({ stopId, payload }: { stopId: string; payload: CompleteStopPayload }) =>
      driverRoutesService.completeStop(routeId!, stopId, payload),
    onMutate: async ({ stopId, payload }) => {
      setSheetError(null);
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<DriverRouteDetailResponse>(queryKey);
      if (previous) {
        const nowIso = new Date().toISOString();
        const optimistic: DriverRouteDetailResponse = recalculateDetailCounts({
          ...previous,
          stops: previous.stops.map((s) =>
            s.id === stopId
              ? {
                  ...s,
                  status: 'COMPLETED',
                  executedAt: nowIso,
                  receiverName: payload.receiverName ?? null,
                  executionNotes: payload.executionNotes ?? null,
                  failureReason: null,
                  delivery: { ...s.delivery, status: 'COMPLETED' },
                }
              : s
          ),
        });
        queryClient.setQueryData(queryKey, optimistic);
      }
      return { previous };
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKey, updated);
      void queryClient.invalidateQueries({ queryKey: ['driver', 'routes'] });
      tracker.triggerImmediatePing();
      setSheetStop(null);
      setSheetMode(null);
      setPageBanner({
        type: 'success',
        message: updated.allStopsResolved
          ? 'Entrega confirmada. Todas as paradas foram finalizadas — você já pode encerrar a rota.'
          : 'Entrega confirmada com sucesso.',
      });
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.previous) {
        queryClient.setQueryData(queryKey, ctx.previous);
      }
      setSheetError(getErrorMessage(err, 'Não foi possível confirmar a entrega.'));
    },
  });

  const failMutation = useMutation({
    mutationFn: ({ stopId, payload }: { stopId: string; payload: FailStopPayload }) =>
      driverRoutesService.failStop(routeId!, stopId, payload),
    onMutate: async ({ stopId, payload }) => {
      setSheetError(null);
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<DriverRouteDetailResponse>(queryKey);
      if (previous) {
        const nowIso = new Date().toISOString();
        const optimistic: DriverRouteDetailResponse = recalculateDetailCounts({
          ...previous,
          stops: previous.stops.map((s) =>
            s.id === stopId
              ? {
                  ...s,
                  status: 'FAILED',
                  executedAt: nowIso,
                  receiverName: null,
                  failureReason: payload.failureReason,
                  executionNotes: payload.executionNotes ?? null,
                  delivery: { ...s.delivery, status: 'FAILED' },
                }
              : s
          ),
        });
        queryClient.setQueryData(queryKey, optimistic);
      }
      return { previous };
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKey, updated);
      void queryClient.invalidateQueries({ queryKey: ['driver', 'routes'] });
      setSheetStop(null);
      setSheetMode(null);
      setPageBanner({
        type: 'success',
        message: 'Ocorrência registrada. Você ainda pode tentar novamente antes de encerrar a rota.',
      });
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.previous) {
        queryClient.setQueryData(queryKey, ctx.previous);
      }
      setSheetError(getErrorMessage(err, 'Não foi possível registrar a ocorrência.'));
    },
  });

  const revertMutation = useMutation({
    mutationFn: ({ stopId, payload }: { stopId: string; payload: RevertStopPayload }) =>
      driverRoutesService.revertStop(routeId!, stopId, payload),
    onMutate: async ({ stopId, payload }) => {
      setSheetError(null);
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<DriverRouteDetailResponse>(queryKey);
      if (previous) {
        const nowIso = new Date().toISOString();
        const optimistic: DriverRouteDetailResponse = recalculateDetailCounts({
          ...previous,
          stops: previous.stops.map((s) => {
            if (s.id !== stopId) return s;
            if (payload.targetStatus === 'PENDING') {
              return {
                ...s,
                status: 'PENDING',
                executedAt: null,
                receiverName: null,
                failureReason: null,
                executionNotes: null,
                delivery: { ...s.delivery, status: 'IN_ROUTE' },
              };
            }
            if (payload.targetStatus === 'COMPLETED') {
              return {
                ...s,
                status: 'COMPLETED',
                executedAt: nowIso,
                receiverName: payload.receiverName ?? null,
                failureReason: null,
                executionNotes: payload.executionNotes ?? null,
                delivery: { ...s.delivery, status: 'COMPLETED' },
              };
            }
            return {
              ...s,
              status: 'FAILED',
              executedAt: nowIso,
              receiverName: null,
              failureReason: payload.failureReason ?? null,
              executionNotes: payload.executionNotes ?? null,
              delivery: { ...s.delivery, status: 'FAILED' },
            };
          }),
        });
        queryClient.setQueryData(queryKey, optimistic);
      }
      return { previous };
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKey, updated);
      void queryClient.invalidateQueries({ queryKey: ['driver', 'routes'] });
      setSheetStop(null);
      setSheetMode(null);
      setPageBanner({
        type: 'success',
        message: 'Status da parada corrigido e registrado no histórico de auditoria.',
      });
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.previous) {
        queryClient.setQueryData(queryKey, ctx.previous);
      }
      setSheetError(getErrorMessage(err, 'Não foi possível corrigir o status da parada.'));
    },
  });

  const finishMutation = useMutation({
    mutationFn: () => driverRoutesService.finishRoute(routeId!),
    onSuccess: (result) => {
      setFinishedSnapshot(result);
      queryClient.setQueryData(queryKey, result);
      void queryClient.invalidateQueries({ queryKey: ['driver', 'routes'] });
      setPageBanner({
        type: 'success',
        message: 'Rota encerrada com sucesso e enviada para o histórico operacional.',
      });
    },
    onError: (err) => {
      setPageBanner({
        type: 'error',
        message: getErrorMessage(err, 'Não foi possível encerrar a rota.'),
      });
    },
  });

  const route = activeData?.route;
  const stops = activeData?.stops ?? [];

  const pendingStopsForMaps = useMemo(
    () =>
      stops
        .filter((s) => s.status === 'PENDING')
        .map((s) => ({
          sequenceOrder: s.sequenceOrder,
          addressText: s.delivery.addressText,
          lat: s.delivery.lat,
          lng: s.delivery.lng,
        })),
    [stops]
  );

  const mapsLegs = useMemo(
    () =>
      buildRouteMapsLegs(pendingStopsForMaps, {
        originAddress: route?.originAddress,
        returnToBase: route?.returnToBase,
      }),
    [pendingStopsForMaps, route?.originAddress, route?.returnToBase]
  );

  const filteredStops = useMemo(() => {
    if (filter === 'ALL') return stops;
    return stops.filter((s) => s.status === filter);
  }, [stops, filter]);

  async function handleCopyAddress(stop: DriverRouteStop) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(stop.delivery.addressText);
      }
      setCopiedStopId(stop.id);
      window.setTimeout(() => {
        setCopiedStopId((current) => (current === stop.id ? null : current));
      }, 2000);
    } catch {
      setPageBanner({
        type: 'error',
        message: 'Não foi possível copiar automaticamente. Selecione o endereço manualmente.',
      });
    }
  }

  function openSheet(stop: DriverRouteStop, mode: StopActionMode) {
    setSheetError(null);
    setSheetStop(stop);
    setSheetMode(mode);
  }

  const isSheetSubmitting =
    completeMutation.isPending || failMutation.isPending || revertMutation.isPending;

  if ((isLoading || (isError && isFetching)) && !activeData) {
    return (
      <DriverShell title="CARREGANDO ROTA" backTo="/app">
        <LoadingState
          label="BUSCANDO PARADAS DA ROTA..."
          description="Preparando sequência de entregas e endereços."
        />
      </DriverShell>
    );
  }

  if ((isError || !route) && !activeData) {
    return (
      <DriverShell title="ROTA INDISPONÍVEL" backTo="/app">
        <ErrorState
          error={error}
          variant={isError ? undefined : 'not_found'}
          title={!isError ? 'ROTA INDISPONÍVEL' : undefined}
          description={
            !isError
              ? 'Ela pode ter sido encerrada, reatribuída ou ainda estar em rascunho.'
              : undefined
          }
          onRetry={
            isError
              ? () => {
                  resetConnectionState();
                  return refetch();
                }
              : undefined
          }
          isRetrying={isFetching}
          secondaryAction={
            <Link
              to="/app"
              className="font-mono-tech h-[38px] px-4 text-[11px] rounded-[4px] bg-[var(--bg-surface-elevated)] border border-[var(--border-rule)] text-[var(--fg-primary)] inline-flex items-center justify-center"
            >
              Minhas rotas
            </Link>
          }
        />
      </DriverShell>
    );
  }

  const isPublished = route!.status === 'PUBLISHED';
  const isInProgress = route!.status === 'IN_PROGRESS';
  const isCompleted = route!.status === 'COMPLETED';
  const counts = route!.counts;
  const doneCount = counts.completed + counts.failed;
  const progressPercent = counts.total > 0 ? Math.round((doneCount / counts.total) * 100) : 0;

  return (
    <DriverShell
      title={route!.title}
      subtitle={`${formatDateBR(route!.routeDate)} • Saída: ${route!.originAddress}${
        route!.returnToBase ? ' • Retorno à base' : ''
      }`}
      backTo="/app"
      headerRight={
        !isCompleted ? (
          <Button
            variant="outline"
            size="compact"
            onClick={() => void refetch()}
            disabled={isFetching}
            aria-label="Sincronizar rota"
          >
            <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`} />
          </Button>
        ) : undefined
      }
    >
      {/* Status + métricas */}
      <section className="surface-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StatusBadge status={route!.status} />
          <div className="font-mono-tech text-[12px] text-[var(--fg-muted)] flex items-center gap-2 tabular-nums">
            <span>{formatDistance(route!.estimatedDistanceMeters)}</span>
            <span>•</span>
            <span>{formatDuration(route!.estimatedDurationSeconds)}</span>
          </div>
        </div>

        <div className="w-full h-[6px] rounded-[4px] bg-[var(--bg-surface-subtle)] overflow-hidden">
          <div
            className="h-full bg-[var(--fg-primary)] transition-all"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono-tech text-[11px] tabular-nums">
          <span className="surface-pill text-[var(--fg-primary)]">
            {counts.completed}/{counts.total} CONCLUÍDAS
          </span>
          <span className="surface-pill text-[var(--fg-muted)]">
            {counts.pending} PENDENTES
          </span>
          {counts.failed > 0 && (
            <span className="px-2.5 py-1 rounded-[4px] bg-[#ff0000]/12 text-[#d32f2f]">
              {counts.failed} FALHAS
            </span>
          )}
          {route!.startedAt && (
            <span className="text-[var(--fg-muted)]">
              • INÍCIO {formatTimeBR(route!.startedAt)}
            </span>
          )}
        </div>
      </section>

      {/* Observações Gerais da Rota em destaque (RF-012 / RN-018) */}
      {route!.notes && (
        <section
          aria-label="Observações gerais da rota"
          className="mt-4 surface-card p-4 border-l-4 border-[var(--fg-primary)] space-y-1.5"
        >
          <MonoLabel dotColor="amber" className="text-[12px]">
            OBSERVAÇÕES GERAIS DA ROTA
          </MonoLabel>
          <p className="text-sm leading-relaxed text-[var(--fg-primary)] whitespace-pre-line break-words">
            {route!.notes}
          </p>
        </section>
      )}

      {/* Feedback banner */}
      {pageBanner && (
        <div
          role={pageBanner.type === 'error' ? 'alert' : 'status'}
          className={`mt-4 p-4 rounded-[8px] shadow-[var(--shadow-card)] text-sm flex items-start justify-between gap-3 ${
            pageBanner.type === 'error'
              ? 'bg-[#ff0000]/12 text-[#b71c1c]'
              : 'bg-[#2f7d4c]/12 text-[var(--fg-primary)]'
          }`}
        >
          <div className="flex items-start gap-2">
            {pageBanner.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#d32f2f]" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#2f7d4c]" />
            )}
            <span>{pageBanner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setPageBanner(null)}
            className="font-mono-tech text-[11px] text-[var(--fg-muted)] hover:text-[var(--fg-primary)] cursor-pointer shrink-0"
          >
            FECHAR
          </button>
        </div>
      )}

      {/* Ação principal de ciclo de vida: INICIAR ROTA (RF-013 / RN-017) */}
      {isPublished && (
        <section className="mt-4 surface-card p-5 space-y-3.5">
          <MonoLabel dotColor="amber" className="text-[12px]">
            PRONTO PARA SAIR
          </MonoLabel>
          <p className="text-sm text-[var(--fg-muted)]">
            Confira a sequência abaixo e toque em Iniciar Rota para registrar o horário de saída e habilitar a confirmação das entregas.
          </p>

          <label className="surface-inset p-3.5 flex items-start gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={shareGpsOnStart}
              onChange={(e) => setShareGpsOnStart(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[#010101]"
            />
            <span className="text-xs leading-relaxed">
              <strong className="block text-[var(--fg-primary)]">
                Compartilhar minha localização GPS com o gestor durante esta rota
              </strong>
              <span className="text-[var(--fg-muted)]">
                Opcional. Fica ativo somente enquanto esta rota estiver Em Andamento e é encerrado
                automaticamente ao finalizar. Você pode pausar a qualquer momento.
              </span>
            </span>
          </label>

          <Button
            variant="primary"
            className="w-full"
            onClick={() => {
              setPageBanner(null);
              startMutation.mutate();
            }}
            disabled={startMutation.isPending}
          >
            <Play className="w-4 h-4" />
            {startMutation.isPending ? 'INICIANDO ROTA...' : 'INICIAR ROTA'}
          </Button>
        </section>
      )}

      {/* Controle explícito de compartilhamento GPS em rota ativa (RF-013 / RN-017) */}
      {isInProgress && (
        <section className="mt-4 surface-card p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0">
              <MonoLabel
                dotColor={route!.trackingConsentStatus === 'GRANTED' ? 'green' : 'none'}
                className="text-[11px]"
              >
                {route!.trackingConsentStatus === 'GRANTED'
                  ? 'LOCALIZAÇÃO GPS ATIVA'
                  : 'LOCALIZAÇÃO GPS DESATIVADA'}
              </MonoLabel>
              <p className="mt-1 text-xs text-[var(--fg-muted)]">
                {route!.trackingConsentStatus === 'GRANTED'
                  ? tracker.lastSentAt
                    ? `Enviada às ${formatTimeBR(tracker.lastSentAt)} (${
                        tracker.transport === 'ws' ? 'tempo real' : 'sincronização periódica'
                      }). Encerra automaticamente ao finalizar a rota.`
                    : 'Compartilhando localização periodicamente (~15s) somente durante esta rota.'
                  : 'Você está executando a rota sem compartilhar localização. Ative se desejar.'}
              </p>
            </div>

            <Button
              type="button"
              variant="outline"
              size="compact"
              disabled={consentMutation.isPending}
              onClick={() => {
                setPageBanner(null);
                consentMutation.mutate(
                  route!.trackingConsentStatus === 'GRANTED' ? 'REVOKED' : 'GRANTED'
                );
              }}
            >
              <Radio className="w-3.5 h-3.5" />
              {route!.trackingConsentStatus === 'GRANTED'
                ? 'Pausar Localização'
                : 'Ativar Localização'}
            </Button>
          </div>

          {tracker.geoError && (
            <p className="text-xs text-[#b71c1c] bg-[#ff0000]/10 px-3 py-2 rounded-[4px]">
              {tracker.geoError}
            </p>
          )}
        </section>
      )}

      {/* Ação de encerramento quando todas as paradas têm desfecho (RN-016) */}
      {isInProgress && activeData?.allStopsResolved && (
        <section className="mt-4 surface-card p-5 ring-1 ring-[var(--fg-primary)]/25 space-y-3">
          <MonoLabel dotColor="green" className="text-[12px]">
            TODAS AS PARADAS FINALIZADAS
          </MonoLabel>
          <p className="text-sm">
            Todas as {counts.total} paradas já possuem desfecho ({counts.completed} concluídas e{' '}
            {counts.failed} não realizadas). Revise se precisa corrigir alguma parada ou encerre a rota.
          </p>
          <Button
            variant="primary"
            className="w-full"
            onClick={() => {
              setPageBanner(null);
              finishMutation.mutate();
            }}
            disabled={finishMutation.isPending}
          >
            <Flag className="w-4 h-4" />
            {finishMutation.isPending ? 'ENCERRANDO ROTA...' : 'ENCERRAR ROTA'}
          </Button>
        </section>
      )}

      {/* Confirmação pós-encerramento (RN-015: somente leitura) */}
      {isCompleted && (
        <section className="mt-4 surface-card p-5 space-y-3">
          <MonoLabel dotColor="green" className="text-[12px]">
            ROTA CONCLUÍDA • SOMENTE LEITURA
          </MonoLabel>
          <p className="text-sm text-[var(--fg-muted)]">
            Encerrada às {formatTimeBR(route!.completedAt)}. Alterações em paradas ficam bloqueadas após o encerramento.
          </p>
          <Link
            to="/app"
            className="font-mono-tech w-full h-[50px] px-5 text-[12px] rounded-[4px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] inline-flex items-center justify-center"
          >
            VOLTAR PARA MINHAS ROTAS
          </Link>
        </section>
      )}

      {/* Navegação completa no Google Maps (RF-013 / TRD §6 — blocos de até 9 paradas) */}
      {!isCompleted && mapsLegs.length > 0 && (
        <section className="mt-4 surface-card p-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <MonoLabel dotColor="green" className="text-[12px]">
              NAVEGAÇÃO GOOGLE MAPS
            </MonoLabel>
            <span className="font-mono-tech text-[11px] text-[var(--fg-muted)] tabular-nums">
              {pendingStopsForMaps.length} PENDENTE(S)
            </span>
          </div>

          {mapsLegs.length > 1 && (
            <p className="text-xs text-[var(--fg-muted)]">
              O Google Maps suporta até 9 paradas por trajeto. Dividimos sua rota em{' '}
              <strong>{mapsLegs.length} trechos sequenciais</strong>:
            </p>
          )}

          <div className="space-y-2">
            {mapsLegs.map((leg) => (
              <a
                key={leg.legNumber}
                href={leg.url}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono-tech w-full min-h-[50px] px-4 py-2 text-[12px] rounded-[4px] bg-[var(--bg-surface-subtle)] text-[var(--fg-primary)] inline-flex items-center justify-center gap-2 hover:opacity-85 transition-opacity text-center font-semibold"
              >
                <Navigation className="w-4 h-4 shrink-0" />
                <span>{leg.label}</span>
              </a>
            ))}
          </div>
        </section>
      )}

      {/* Filtros de parada */}
      <section className="mt-6 space-y-4">
        <div
          className="flex flex-wrap gap-2"
          role="tablist"
          aria-label="Filtrar paradas da rota"
        >
          {(
            [
              { id: 'ALL' as const, label: `Todas (${counts.total})` },
              { id: 'PENDING' as const, label: `Pendentes (${counts.pending})` },
              { id: 'COMPLETED' as const, label: `Concluídas (${counts.completed})` },
              { id: 'FAILED' as const, label: `Falhas (${counts.failed})` },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`font-mono-tech h-[38px] px-3.5 rounded-[4px] text-[12px] cursor-pointer transition-colors ${
                  active
                    ? 'bg-[var(--fg-primary)] text-[var(--bg-canvas)] shadow-[var(--shadow-card)]'
                    : 'bg-[var(--bg-surface)] text-[var(--fg-primary)] shadow-[var(--shadow-card)] hover:bg-[var(--bg-surface-subtle)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Lista de paradas em cards elevados */}
        {filteredStops.length === 0 ? (
          <div className="surface-card py-8 text-center">
            <p className="font-mono-tech text-[12px] text-[var(--fg-muted)]">
              NENHUMA PARADA NESTE FILTRO.
            </p>
          </div>
        ) : (
          <ol className="space-y-3.5">
            {filteredStops.map((stop) => {
              const singleMapsUrl = buildSingleStopMapsUrl({
                addressText: stop.delivery.addressText,
                lat: stop.delivery.lat,
                lng: stop.delivery.lng,
              });
              const isStopPending = stop.status === 'PENDING';
              const isStopCompleted = stop.status === 'COMPLETED';
              const isStopFailed = stop.status === 'FAILED';
              const isCopied = copiedStopId === stop.id;

              return (
                <li
                  key={stop.id}
                  data-testid={`driver-stop-${stop.sequenceOrder}`}
                  className="surface-card p-5 space-y-3.5"
                >
                  {/* Cabeçalho da parada */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono-tech text-[12px] px-2 py-1 rounded-[4px] bg-[var(--fg-primary)] text-[var(--bg-canvas)] tabular-nums">
                        #{String(stop.sequenceOrder).padStart(2, '0')}
                      </span>
                      <StatusBadge status={stop.status} />
                      {stop.delivery.orderCode && (
                        <span className="font-mono-tech text-[12px] text-[var(--fg-muted)]">
                          PED. {stop.delivery.orderCode}
                        </span>
                      )}
                      {stop.delivery.isStandard && (
                        <span className="font-mono-tech text-[11px] px-2 py-0.5 rounded-[4px] bg-[var(--bg-surface-subtle)] text-[var(--fg-primary)]">
                          ENTREGA PADRÃO
                        </span>
                      )}
                    </div>

                    {stop.executedAt && (
                      <span className="font-mono-tech text-[12px] text-[var(--fg-muted)] shrink-0 tabular-nums">
                        {formatTimeBR(stop.executedAt)}
                      </span>
                    )}
                  </div>

                  {/* Dados do destinatário e endereço */}
                  <div className="space-y-1.5">
                    <h3 className="text-lg font-bold leading-snug break-words">
                      {stop.delivery.recipientName}
                    </h3>

                    <p className="text-base leading-snug flex items-start gap-2 break-words">
                      <MapPin className="w-4 h-4 shrink-0 mt-1 text-[var(--fg-muted)]" />
                      <span>{stop.delivery.addressText}</span>
                    </p>

                    {stop.delivery.recipientPhone && (
                      <a
                        href={`tel:${stop.delivery.recipientPhone.replace(/[^\d+]/g, '')}`}
                        className="inline-flex items-center gap-2 font-mono-tech text-[12px] text-[var(--fg-primary)] underline underline-offset-4 py-1"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        {stop.delivery.recipientPhone}
                      </a>
                    )}

                    {stop.delivery.productNotes && (
                      <div className="surface-inset p-3 text-sm">
                        <span className="font-mono-tech text-[11px] text-[var(--fg-muted)] block mb-0.5">
                          OBSERVAÇÃO DO PRODUTO
                        </span>
                        <span className="break-words">{stop.delivery.productNotes}</span>
                      </div>
                    )}

                    {stop.delivery.notes && (
                      <div className="surface-inset p-3 text-sm">
                        <span className="font-mono-tech text-[11px] text-[var(--fg-muted)] block mb-0.5">
                          OBSERVAÇÃO DO PEDIDO
                        </span>
                        <span className="break-words">{stop.delivery.notes}</span>
                      </div>
                    )}
                  </div>

                  {/* Detalhes do desfecho registrado */}
                  {isStopCompleted && (
                    <div className="p-3 rounded-[6px] bg-[#2f7d4c]/12 text-sm space-y-1">
                      <p className="font-mono-tech text-[11px] text-[#2f7d4c]">
                        ENTREGUE ÀS {formatTimeBR(stop.executedAt)}
                      </p>
                      {stop.receiverName && (
                        <p className="text-sm">
                          <strong>Recebido por:</strong> {stop.receiverName}
                        </p>
                      )}
                      {stop.executionNotes && (
                        <p className="text-sm text-[var(--fg-muted)] break-words">
                          {stop.executionNotes}
                        </p>
                      )}
                    </div>
                  )}

                  {isStopFailed && (
                    <div className="p-3 rounded-[6px] bg-[#ff0000]/10 text-sm space-y-1">
                      <p className="font-mono-tech text-[11px] text-[#d32f2f]">
                        OCORRÊNCIA ÀS {formatTimeBR(stop.executedAt)} •{' '}
                        {formatFailureReason(stop.failureReason)}
                      </p>
                      {stop.executionNotes && (
                        <p className="text-sm break-words">{stop.executionNotes}</p>
                      )}
                    </div>
                  )}

                  {/* Utilitários de navegação da parada (alvos táteis 50px — RNF-005) */}
                  {!isCompleted && (
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={singleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono-tech h-[50px] px-3.5 text-[12px] rounded-[4px] bg-[var(--bg-surface-subtle)] text-[var(--fg-primary)] inline-flex items-center justify-center gap-2 hover:opacity-85 transition-opacity flex-1 min-w-[140px]"
                      >
                        <Navigation className="w-4 h-4 shrink-0" />
                        NAVEGAR
                      </a>

                      <button
                        type="button"
                        onClick={() => void handleCopyAddress(stop)}
                        className="font-mono-tech h-[50px] px-3.5 text-[12px] rounded-[4px] bg-[var(--bg-surface-subtle)] text-[var(--fg-primary)] inline-flex items-center justify-center gap-2 hover:opacity-85 transition-opacity cursor-pointer"
                      >
                        <Copy className="w-4 h-4 shrink-0" />
                        {isCopied ? 'COPIADO' : 'COPIAR'}
                      </button>
                    </div>
                  )}

                  {/* Ações operacionais em campo (somente IN_PROGRESS — RN-012..RN-015) */}
                  {isInProgress && isStopPending && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      <Button
                        type="button"
                        variant="primary"
                        className="w-full"
                        onClick={() => openSheet(stop, 'complete')}
                      >
                        <Check className="w-4 h-4" />
                        ENTREGUE
                      </Button>

                      <Button
                        type="button"
                        variant="danger"
                        className="w-full bg-[var(--bg-surface)]"
                        onClick={() => openSheet(stop, 'fail')}
                      >
                        <AlertTriangle className="w-4 h-4" />
                        NÃO REALIZADA
                      </Button>
                    </div>
                  )}

                  {isInProgress && isStopFailed && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      <Button
                        type="button"
                        variant="primary"
                        className="w-full"
                        onClick={() => openSheet(stop, 'complete')}
                      >
                        <Check className="w-4 h-4" />
                        TENTAR NOVAMENTE
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        className="w-full"
                        onClick={() => openSheet(stop, 'revert')}
                      >
                        <RotateCcw className="w-4 h-4" />
                        CORRIGIR STATUS
                      </Button>
                    </div>
                  )}

                  {isInProgress && isStopCompleted && (
                    <div className="pt-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="compact"
                        className="w-full sm:w-auto"
                        onClick={() => openSheet(stop, 'revert')}
                      >
                        <RotateCcw className="w-4 h-4" />
                        CORRIGIR / DESFAZER
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <StopActionSheet
        stop={sheetStop}
        mode={sheetMode}
        isSubmitting={isSheetSubmitting}
        errorMessage={sheetError}
        onClose={() => {
          if (!isSheetSubmitting) {
            setSheetStop(null);
            setSheetMode(null);
            setSheetError(null);
          }
        }}
        onConfirmComplete={(stopId, payload) =>
          completeMutation.mutate({ stopId, payload })
        }
        onConfirmFail={(stopId, payload) => failMutation.mutate({ stopId, payload })}
        onConfirmRevert={(stopId, payload) => revertMutation.mutate({ stopId, payload })}
      />
    </DriverShell>
  );
}
