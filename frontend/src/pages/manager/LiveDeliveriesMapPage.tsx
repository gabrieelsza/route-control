import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Calendar,
  MapPin,
  Navigation,
  Package,
  RefreshCw,
  Route as RouteIcon,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { DailyDeliveriesLiveMap } from '../../components/maps/DailyDeliveriesLiveMap';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/ErrorDisplay';
import { LoadingState } from '../../components/ui/LoadingScreen';
import { MonoLabel } from '../../components/ui/MonoLabel';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useLiveEventsStatus } from '../../hooks/useLiveEvents';
import { companyService } from '../../services/companyService';
import { isConnectionPaused, resetConnectionState } from '../../services/connectionState';
import { dashboardService } from '../../services/dashboardService';
import { createPollingInterval } from '../../services/queryClient';
import type { LiveMapDeliveryItem, LiveMapDeliveryStatus } from '../../types/api';
import {
  formatDateBR,
  formatDuration,
  formatFailureReason,
  formatTimeBR,
  getTodayDateInput,
} from '../../utils/formatters';
import { MANAGER_NAV_ITEMS } from './managerNav';

type StatusFilter = 'ALL' | LiveMapDeliveryStatus;

const MAP_STATUS_META: Record<
  LiveMapDeliveryStatus,
  { label: string; dotClass: string; badgeClass: string; pinBgClass: string }
> = {
  COMPLETED: {
    label: 'Concluída',
    dotClass: 'bg-[#22c55e]',
    badgeClass: 'bg-[#22c55e]/15 text-[#4ade80]',
    pinBgClass: 'bg-[#22c55e] text-[#071a0e]',
  },
  PENDING: {
    label: 'Pendente',
    dotClass: 'bg-[#eab308]',
    badgeClass: 'bg-[#eab308]/16 text-[#facc15]',
    pinBgClass: 'bg-[#eab308] text-[#1a1402]',
  },
  ISSUE: {
    label: 'Pendências',
    dotClass: 'bg-[#ef4444]',
    badgeClass: 'bg-[#ef4444]/16 text-[#f87171]',
    pinBgClass: 'bg-[#ef4444] text-white',
  },
};

function formatKm(km: number | null): string {
  if (km == null) return '—';
  return `${km.toFixed(1).replace('.', ',')} km`;
}

export function LiveDeliveriesMapPage() {
  const [selectedDate, setSelectedDate] = useState(getTodayDateInput());
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [selectedDeliveryId, setSelectedDeliveryId] = useState<string | null>(null);

  const { connectionState, lastEventAt, reconnect } = useLiveEventsStatus();

  const companyQuery = useQuery({
    queryKey: ['company', 'summary'],
    queryFn: () => companyService.getCompanySummary(),
  });

  const liveMapQuery = useQuery({
    queryKey: ['dashboard', 'live-map', selectedDate],
    queryFn: () => dashboardService.getLiveMap(selectedDate),
    refetchInterval: createPollingInterval(15_000),
    refetchOnWindowFocus: (query) =>
      query.state.status !== 'error' && !isConnectionPaused(),
  });

  const data = liveMapQuery.data;
  const company = companyQuery.data;

  const filteredDeliveries = useMemo<LiveMapDeliveryItem[]>(() => {
    if (!data) return [];
    if (statusFilter === 'ALL') return data.deliveries;
    return data.deliveries.filter((item) => item.mapStatus === statusFilter);
  }, [data, statusFilter]);

  const selectedDelivery = useMemo<LiveMapDeliveryItem | null>(() => {
    if (!data || !selectedDeliveryId) return null;
    return data.deliveries.find((item) => item.id === selectedDeliveryId) ?? null;
  }, [data, selectedDeliveryId]);

  const liveLabel =
    connectionState === 'live'
      ? 'AO VIVO'
      : connectionState === 'reconnecting'
        ? 'RECONECTANDO'
        : connectionState === 'disconnected'
          ? 'PAUSADO'
          : 'CONECTANDO';

  const handleManualRefresh = () => {
    resetConnectionState();
    reconnect();
    void liveMapQuery.refetch();
  };

  return (
    <AppShell
      contextLabel={company?.name ?? 'EMPRESA'}
      sectionTag="ACOMPANHAMENTO EM TEMPO REAL"
      title="MAPA DE ENTREGAS DO DIA"
      subtitle="Visualize todas as unidades de entrega do dia numeradas em um único mapa e clique em qualquer entrega para ver descrição, distância e rota."
      navItems={MANAGER_NAV_ITEMS}
      actions={
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="h-[38px] px-3 rounded-[4px] bg-[var(--bg-surface)] shadow-[var(--shadow-card)] inline-flex items-center gap-2"
            title={
              lastEventAt
                ? `Última atualização em tempo real às ${formatTimeBR(lastEventAt)}`
                : 'Atualização automática em tempo real via SSE + sincronização periódica'
            }
          >
            <MonoLabel
              dotColor={
                connectionState === 'live'
                  ? 'green'
                  : connectionState === 'disconnected'
                    ? 'none'
                    : 'amber'
              }
              className="text-[11px]"
            >
              {liveLabel}
            </MonoLabel>
          </div>

          <label className="h-[38px] px-3 rounded-[4px] bg-[var(--bg-surface)] shadow-[var(--shadow-card)] border border-[var(--border-subtle)] inline-flex items-center gap-2">
            <Calendar className="w-3.5 h-3.5 text-[var(--fg-muted)]" />
            <span className="sr-only">Data do mapa</span>
            <input
              type="date"
              aria-label="Data do mapa"
              value={selectedDate}
              onChange={(e) => {
                setSelectedDate(e.target.value || getTodayDateInput());
                setSelectedDeliveryId(null);
              }}
              className="bg-transparent text-[var(--fg-primary)] font-mono-tech text-[11px] focus:outline-none"
            />
          </label>

          <Button
            variant="outline"
            size="compact"
            onClick={handleManualRefresh}
            disabled={liveMapQuery.isFetching}
            aria-label="Atualizar mapa"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${liveMapQuery.isFetching ? 'animate-spin' : ''}`} />
            Atualizar
          </Button>
        </div>
      }
    >
      {(liveMapQuery.isLoading || (liveMapQuery.isError && liveMapQuery.isFetching)) && (
        <LoadingState
          label="CARREGANDO MAPA DE ENTREGAS DO DIA..."
          description="Buscando todas as unidades de entrega, status atual e rotas ativas."
        />
      )}

      {liveMapQuery.isError && !liveMapQuery.isFetching && (
        <ErrorState
          error={liveMapQuery.error}
          onRetry={handleManualRefresh}
          isRetrying={liveMapQuery.isFetching}
        />
      )}

      {data && (
        <div className="space-y-5">
          {/* Barra compacta de filtros por status (Verde / Amarelo / Vermelho) */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <MonoLabel dotColor="green">
              {`${formatDateBR(data.date)} • ${data.summary.total} UNIDADE(S) DE ENTREGA`}
            </MonoLabel>

            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtrar por status">
              <button
                type="button"
                onClick={() => setStatusFilter('ALL')}
                className={`font-mono-tech text-[11px] h-[34px] px-3 rounded-[4px] inline-flex items-center gap-2 transition-colors cursor-pointer ${
                  statusFilter === 'ALL'
                    ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] font-semibold'
                    : 'bg-[var(--bg-surface)] text-[var(--fg-muted)] hover:text-[var(--fg-primary)]'
                }`}
              >
                Todas ({data.summary.total})
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('COMPLETED')}
                className={`font-mono-tech text-[11px] h-[34px] px-3 rounded-[4px] inline-flex items-center gap-2 transition-colors cursor-pointer ${
                  statusFilter === 'COMPLETED'
                    ? 'bg-[#22c55e] text-[#071a0e] font-semibold'
                    : 'bg-[var(--bg-surface)] text-[var(--fg-muted)] hover:text-[var(--fg-primary)]'
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-full bg-[#22c55e] border border-black/20" />
                Concluída ({data.summary.completed})
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('PENDING')}
                className={`font-mono-tech text-[11px] h-[34px] px-3 rounded-[4px] inline-flex items-center gap-2 transition-colors cursor-pointer ${
                  statusFilter === 'PENDING'
                    ? 'bg-[#eab308] text-[#1a1402] font-semibold'
                    : 'bg-[var(--bg-surface)] text-[var(--fg-muted)] hover:text-[var(--fg-primary)]'
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-full bg-[#eab308] border border-black/20" />
                Pendente ({data.summary.pending})
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('ISSUE')}
                className={`font-mono-tech text-[11px] h-[34px] px-3 rounded-[4px] inline-flex items-center gap-2 transition-colors cursor-pointer ${
                  statusFilter === 'ISSUE'
                    ? 'bg-[#ef4444] text-white font-semibold'
                    : 'bg-[var(--bg-surface)] text-[var(--fg-muted)] hover:text-[var(--fg-primary)]'
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-full bg-[#ef4444] border border-black/20" />
                Pendências ({data.summary.issues})
              </button>
            </div>
          </div>

          {/* Layout principal: Mapa Único (esquerda) + Unidades do Dia (direita: só status atual e nome) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-8 space-y-4">
              <DailyDeliveriesLiveMap
                base={data.base}
                deliveries={filteredDeliveries}
                routes={data.routes}
                selectedDeliveryId={selectedDeliveryId}
                onSelectDelivery={(id) => setSelectedDeliveryId(id)}
              />

              {/* Painel de detalhes exibido ao clicar em qualquer entrega no mapa ou na lista */}
              {selectedDelivery ? (
                <section
                  aria-label="Detalhes da entrega selecionada"
                  className="surface-panel p-5 space-y-4 surface-enter"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`font-mono-tech text-[11px] font-bold px-2 py-0.5 rounded-full tabular-nums ${
                            MAP_STATUS_META[selectedDelivery.mapStatus].pinBgClass
                          }`}
                        >
                          #{String(selectedDelivery.mapNumber).padStart(2, '0')}
                        </span>
                        <span
                          className={`font-mono-tech text-[11px] px-2.5 py-0.5 rounded-[4px] inline-flex items-center gap-1.5 ${
                            MAP_STATUS_META[selectedDelivery.mapStatus].badgeClass
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${
                              MAP_STATUS_META[selectedDelivery.mapStatus].dotClass
                            }`}
                          />
                          {MAP_STATUS_META[selectedDelivery.mapStatus].label}
                        </span>
                      </div>

                      <h2 className="text-lg sm:text-xl font-bold leading-tight">
                        {selectedDelivery.recipientName}
                      </h2>
                    </div>

                    <Button
                      variant="ghost"
                      size="compact"
                      onClick={() => setSelectedDeliveryId(null)}
                      aria-label="Fechar detalhes da entrega"
                    >
                      <X className="w-4 h-4" />
                      Fechar
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {/* Descrição da entrega */}
                    <div className="surface-inset p-3.5 space-y-1.5 md:col-span-1">
                      <div className="flex items-center gap-1.5 font-mono-tech text-[10px] text-[var(--fg-muted)]">
                        <Package className="w-3.5 h-3.5" />
                        DESCRIÇÃO DA ENTREGA
                      </div>
                      <div className="text-xs space-y-1 text-[var(--fg-primary)]">
                        {selectedDelivery.description.orderCode && (
                          <p className="font-mono-tech text-[11px] text-[var(--fg-muted)]">
                            CÓDIGO: {selectedDelivery.description.orderCode}
                          </p>
                        )}
                        {selectedDelivery.description.productNotes && (
                          <p className="font-medium">{selectedDelivery.description.productNotes}</p>
                        )}
                        {selectedDelivery.description.notes && (
                          <p className="text-[var(--fg-muted)]">{selectedDelivery.description.notes}</p>
                        )}
                        <p className="text-[var(--fg-muted)] inline-flex items-start gap-1 pt-0.5">
                          <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{selectedDelivery.description.addressText}</span>
                        </p>
                        {selectedDelivery.mapStatus === 'COMPLETED' &&
                          selectedDelivery.description.executedAt && (
                            <p className="font-mono-tech text-[10px] text-[#4ade80] pt-1">
                              ENTREGUE ÀS {formatTimeBR(selectedDelivery.description.executedAt)}
                              {selectedDelivery.description.receiverName
                                ? ` • ${selectedDelivery.description.receiverName}`
                                : ''}
                            </p>
                          )}
                        {selectedDelivery.mapStatus === 'ISSUE' && (
                          <p className="font-mono-tech text-[10px] text-[#f87171] pt-1">
                            PENDÊNCIA:{' '}
                            {formatFailureReason(selectedDelivery.description.failureReason)}
                            {selectedDelivery.description.executionNotes
                              ? ` — ${selectedDelivery.description.executionNotes}`
                              : ''}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Km de distância */}
                    <div className="surface-inset p-3.5 space-y-1.5">
                      <div className="flex items-center gap-1.5 font-mono-tech text-[10px] text-[var(--fg-muted)]">
                        <Navigation className="w-3.5 h-3.5" />
                        DISTÂNCIA
                      </div>
                      <p className="text-2xl font-bold tabular-nums">
                        {formatKm(selectedDelivery.distanceKm)}
                      </p>
                      <p className="font-mono-tech text-[10px] text-[var(--fg-muted)]">
                        DISTÂNCIA ESTIMADA DA BASE
                      </p>
                      {selectedDelivery.legDistanceKm != null &&
                        selectedDelivery.route &&
                        selectedDelivery.route.sequenceOrder > 1 && (
                          <p className="text-xs text-[var(--fg-muted)] pt-1 tabular-nums">
                            Trecho anterior:{' '}
                            <strong className="text-[var(--fg-primary)]">
                              {formatKm(selectedDelivery.legDistanceKm)}
                            </strong>
                          </p>
                        )}
                      {selectedDelivery.route?.estimatedDistanceKm != null && (
                        <p className="text-xs text-[var(--fg-muted)] tabular-nums">
                          Total da rota:{' '}
                          <strong className="text-[var(--fg-primary)]">
                            {formatKm(selectedDelivery.route.estimatedDistanceKm)}
                          </strong>
                          {selectedDelivery.route.estimatedDurationSeconds
                            ? ` (${formatDuration(selectedDelivery.route.estimatedDurationSeconds)})`
                            : ''}
                        </p>
                      )}
                    </div>

                    {/* Rota */}
                    <div className="surface-inset p-3.5 space-y-2 flex flex-col justify-between">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5 font-mono-tech text-[10px] text-[var(--fg-muted)]">
                          <RouteIcon className="w-3.5 h-3.5" />
                          ROTA
                        </div>
                        {selectedDelivery.route ? (
                          <>
                            <p className="text-sm font-bold leading-snug">
                              {selectedDelivery.route.title}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <StatusBadge status={selectedDelivery.route.status} />
                              <span className="font-mono-tech text-[10px] text-[var(--fg-muted)] tabular-nums">
                                PARADA #{selectedDelivery.route.sequenceOrder}/
                                {selectedDelivery.route.totalStops}
                              </span>
                            </div>
                            <p className="text-xs text-[var(--fg-muted)]">
                              Motorista:{' '}
                              <strong className="text-[var(--fg-primary)]">
                                {selectedDelivery.route.driverName}
                              </strong>
                            </p>
                          </>
                        ) : (
                          <p className="text-xs text-[var(--fg-muted)]">
                            Entrega avulsa do dia ainda sem rota vinculada.
                          </p>
                        )}
                      </div>

                      {selectedDelivery.route && selectedDelivery.route.status !== 'COMPLETED' && (
                        <Link
                          to={`/app/rotas/${selectedDelivery.route.id}`}
                          className="font-mono-tech h-[34px] px-3 text-[11px] rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-rule)] inline-flex items-center justify-center gap-1.5 hover:bg-[var(--bg-surface-elevated)] transition-colors"
                        >
                          Abrir Rota
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      )}
                    </div>
                  </div>
                </section>
              ) : (
                <div className="surface-inset px-4 py-3 text-xs text-[var(--fg-muted)] flex items-center justify-between gap-2">
                  <span>
                    Clique em qualquer número no mapa ou unidade na lista para ver{' '}
                    <strong className="text-[var(--fg-primary)]">
                      nome, descrição da entrega, km de distância e rota
                    </strong>
                    .
                  </span>
                </div>
              )}
            </div>

            {/* Coluna Direita: Lista limpa das Unidades de Entrega do Dia — SÓ status atual e nome */}
            <aside
              aria-label="Unidades de entrega do dia"
              className="lg:col-span-4 surface-panel overflow-hidden flex flex-col"
            >
              <div className="px-4 py-3 bg-[var(--bg-surface-subtle)] flex items-center justify-between gap-2">
                <MonoLabel>{`UNIDADES DO DIA (${filteredDeliveries.length})`}</MonoLabel>
                <span className="font-mono-tech text-[10px] text-[var(--fg-muted)]">
                  STATUS E NOME
                </span>
              </div>

              {filteredDeliveries.length === 0 ? (
                <div className="p-6 text-center text-xs text-[var(--fg-muted)]">
                  Nenhuma entrega encontrada para o filtro selecionado.
                </div>
              ) : (
                <ul className="divide-y divide-[var(--border-subtle)] max-h-[580px] overflow-y-auto modal-scroll">
                  {filteredDeliveries.map((item) => {
                    const meta = MAP_STATUS_META[item.mapStatus];
                    const isSelected = item.id === selectedDeliveryId;

                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedDeliveryId(item.id)}
                          aria-pressed={isSelected}
                          className={`w-full text-left px-3.5 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[var(--bg-surface-elevated)] ring-1 ring-inset ring-[var(--fg-primary)]/40'
                              : 'hover:bg-[var(--bg-surface-subtle)]'
                          }`}
                        >
                          <div className="min-w-0 flex items-center gap-2.5">
                            <span
                              className={`w-6 h-6 rounded-full font-mono-tech text-[10px] font-bold inline-flex items-center justify-center shrink-0 tabular-nums ${meta.pinBgClass}`}
                            >
                              {item.mapNumber}
                            </span>
                            <span className="text-sm font-medium text-[var(--fg-primary)] truncate">
                              {item.recipientName}
                            </span>
                          </div>

                          <span
                            className={`font-mono-tech text-[10px] px-2 py-0.5 rounded-[4px] inline-flex items-center gap-1.5 shrink-0 ${meta.badgeClass}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                            {meta.label}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </aside>
          </div>
        </div>
      )}
    </AppShell>
  );
}
