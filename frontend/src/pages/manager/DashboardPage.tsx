import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { LiveRouteMonitorModal } from '../../components/maps/LiveRouteMonitorModal';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/ErrorDisplay';
import { LoadingState } from '../../components/ui/LoadingScreen';
import { Modal } from '../../components/ui/Modal';
import { MonoLabel } from '../../components/ui/MonoLabel';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useLiveEventsStatus } from '../../hooks/useLiveEvents';
import { companyService } from '../../services/companyService';
import { isConnectionPaused, resetConnectionState } from '../../services/connectionState';
import { dashboardService } from '../../services/dashboardService';
import { createPollingInterval } from '../../services/queryClient';
import type { DashboardActiveRoute } from '../../types/api';
import {
  formatDateBR,
  formatDistance,
  formatDuration,
  formatFailureReason,
  formatTimeBR,
  getTodayDateInput,
} from '../../utils/formatters';
import { MANAGER_NAV_ITEMS } from './managerNav';

export function DashboardPage() {
  const [selectedDate, setSelectedDate] = useState(getTodayDateInput());
  const [expandedDriverId, setExpandedDriverId] = useState<string | null>(null);
  const [inspectRouteId, setInspectRouteId] = useState<string | null>(null);
  const [liveRouteId, setLiveRouteId] = useState<string | null>(null);

  const { connectionState, lastEventAt, reconnect } = useLiveEventsStatus();

  const companyQuery = useQuery({
    queryKey: ['company', 'summary'],
    queryFn: () => companyService.getCompanySummary(),
  });

  const dashboardQuery = useQuery({
    queryKey: ['dashboard', 'today', selectedDate],
    queryFn: () => dashboardService.getToday(selectedDate),
    refetchInterval: createPollingInterval(15_000),
    refetchOnWindowFocus: (query) =>
      query.state.status !== 'error' && !isConnectionPaused(),
  });

  const dashboard = dashboardQuery.data;
  const company = companyQuery.data;

  const inspectedRoute: DashboardActiveRoute | null =
    inspectRouteId && dashboard
      ? dashboard.activeRoutes.find((r) => r.id === inspectRouteId) ?? null
      : null;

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
    void dashboardQuery.refetch();
    void companyQuery.refetch();
  };

  return (
    <AppShell
      contextLabel={company?.name ?? 'EMPRESA'}
      sectionTag="PAINEL OPERACIONAL DO DIA"
      title={company?.name ?? 'OPERAÇÃO DO DIA'}
      subtitle="Acompanhe em tempo real o andamento das entregas por motorista, inspecione paradas e reaja a ocorrências sem cobranças manuais."
      navItems={MANAGER_NAV_ITEMS}
      actions={
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="h-[38px] px-3 rounded-[4px] bg-[var(--bg-surface)] shadow-[var(--shadow-card)] inline-flex items-center gap-2"
            title={
              lastEventAt
                ? `Última atualização em tempo real às ${formatTimeBR(lastEventAt)}`
                : 'Atualização automática via SSE + sincronização periódica'
            }
          >
            <MonoLabel
              dotColor={
                connectionState === 'live'
                  ? 'red'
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
            <span className="sr-only">Data do painel</span>
            <input
              type="date"
              aria-label="Data do painel"
              value={selectedDate}
              onChange={(e) => {
                setSelectedDate(e.target.value || getTodayDateInput());
                setExpandedDriverId(null);
                setInspectRouteId(null);
              }}
              className="bg-transparent text-[var(--fg-primary)] font-mono-tech text-[11px] focus:outline-none"
            />
          </label>

          <Button
            variant="outline"
            size="compact"
            onClick={handleManualRefresh}
            disabled={dashboardQuery.isFetching}
            aria-label="Atualizar painel"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${dashboardQuery.isFetching ? 'animate-spin' : ''}`} />
            Atualizar
          </Button>

          <Link
            to="/app/rotas/nova"
            className="font-mono-tech h-[38px] px-4 text-[11px] rounded-[4px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] shadow-[var(--shadow-card)] inline-flex items-center gap-2 hover:opacity-90 transition-opacity"
          >
            <Plus className="w-3.5 h-3.5" />
            Nova Rota
          </Link>
        </div>
      }
    >
      {(dashboardQuery.isLoading || (dashboardQuery.isError && dashboardQuery.isFetching)) && (
        <LoadingState
          label="CARREGANDO PAINEL DO DIA..."
          description="Buscando indicadores consolidados e rotas ativas da operação."
        />
      )}

      {dashboardQuery.isError && !dashboardQuery.isFetching && (
        <ErrorState
          error={dashboardQuery.error}
          onRetry={handleManualRefresh}
          isRetrying={dashboardQuery.isFetching}
        />
      )}

      {dashboard && (
        <div className="space-y-9">
          {/* Totais consolidados do dia (RF-017) */}
          <section aria-label="Totais consolidados do dia" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <MonoLabel dotColor="red">
                {`CONSOLIDADO • ${formatDateBR(dashboard.date)}`}
              </MonoLabel>
              <div className="flex flex-wrap items-center gap-2 font-mono-tech text-[11px] text-[var(--fg-muted)]">
                <span className="surface-pill tabular-nums">
                  {dashboard.totals.inProgressRoutesCount} EM ANDAMENTO
                </span>
                <span className="surface-pill tabular-nums">
                  {dashboard.totals.publishedRoutesCount} LIBERADAS
                </span>
                <span className="surface-pill tabular-nums">
                  {dashboard.totals.completedRoutesCount} ENCERRADAS
                </span>
                {dashboard.totals.draftRoutesCount > 0 && (
                  <span className="surface-pill tabular-nums">
                    {dashboard.totals.draftRoutesCount} RASCUNHO(S)
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="surface-card p-5">
                <MonoLabel>TOTAL DE ENTREGAS</MonoLabel>
                <p className="mt-3 text-3xl font-bold tabular-nums">
                  {dashboard.totals.totalDeliveries}
                </p>
                <p className="mt-1.5 font-mono-tech text-[11px] text-[var(--fg-muted)]">
                  {dashboard.totals.routesCount} ROTA(S) NO DIA
                </p>
              </div>

              <div className="surface-card p-5">
                <MonoLabel dotColor="green">CONCLUÍDAS</MonoLabel>
                <p className="mt-3 text-3xl font-bold tabular-nums">
                  {dashboard.totals.completed}
                </p>
                <p className="mt-1.5 font-mono-tech text-[11px] text-[var(--fg-muted)]">
                  TAXA DE {dashboard.totals.completionRate}%
                </p>
              </div>

              <div className="surface-card p-5">
                <MonoLabel dotColor="amber">PENDENTES</MonoLabel>
                <p className="mt-3 text-3xl font-bold tabular-nums">
                  {dashboard.totals.pending}
                </p>
                <p className="mt-1.5 font-mono-tech text-[11px] text-[var(--fg-muted)]">
                  AGUARDANDO EXECUÇÃO
                </p>
              </div>

              <div className="surface-card p-5">
                <MonoLabel dotColor="red">OCORRÊNCIAS</MonoLabel>
                <p className="mt-3 text-3xl font-bold tabular-nums">
                  {dashboard.totals.failed}
                </p>
                <p className="mt-1.5 font-mono-tech text-[11px] text-[var(--fg-muted)]">
                  NÃO REALIZADAS NO DIA
                </p>
              </div>
            </div>

            {/* Alertas operacionais automáticos (inatividade GPS > 5 min e ocorrências — RF-019) */}
            {dashboard.alerts && dashboard.alerts.length > 0 && (
              <div
                aria-label="Alertas operacionais"
                className="surface-panel p-4 space-y-2.5"
              >
                <MonoLabel dotColor="red">
                  {`ALERTAS OPERACIONAIS (${dashboard.alerts.length})`}
                </MonoLabel>
                <div className="space-y-2">
                  {dashboard.alerts.slice(0, 5).map((alert) => (
                    <div
                      key={alert.id}
                      className={`p-3 rounded-[6px] flex flex-wrap items-center justify-between gap-3 text-xs ${
                        alert.severity === 'warning'
                          ? 'bg-[#c98a1a]/14'
                          : 'bg-[#ff0000]/12'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[var(--fg-primary)]">{alert.title}</p>
                        {alert.detail && (
                          <p className="text-[var(--fg-muted)] mt-0.5">{alert.detail}</p>
                        )}
                      </div>
                      <Button
                        variant="outline"
                        size="compact"
                        onClick={() => setLiveRouteId(alert.routeId)}
                      >
                        <Radio className="w-3.5 h-3.5" />
                        Acompanhar ao Vivo
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Resumo por Motorista (RF-017) */}
          <section aria-label="Resumo por motorista" className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <MonoLabel dotColor="green">ACOMPANHAMENTO POR MOTORISTA</MonoLabel>
                <p className="mt-1 text-sm text-[var(--fg-muted)]">
                  Inspecione o progresso individual por motorista ou abra o detalhamento das paradas.
                </p>
              </div>
              <Link
                to="/app/historico"
                className="font-mono-tech text-[11px] text-[var(--fg-muted)] hover:text-[var(--fg-primary)] inline-flex items-center gap-1.5 transition-colors"
              >
                CONSULTAR HISTÓRICO COMPLETO
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {dashboard.byDriver.length === 0 ? (
              <div className="surface-panel p-6 space-y-3">
                <p className="font-bold text-base">
                  Nenhuma rota publicada ou executada em {formatDateBR(dashboard.date)}
                </p>
                <p className="text-sm text-[var(--fg-muted)]">
                  Crie ou publique uma rota em Planejamento de Rotas para iniciar o acompanhamento
                  em tempo real.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Link
                    to="/app/rotas"
                    className="font-mono-tech h-[38px] px-4 text-[11px] rounded-[4px] bg-[var(--bg-surface-elevated)] border border-[var(--border-rule)] inline-flex items-center gap-2 hover:bg-[var(--border-faint)] transition-colors"
                  >
                    Ver Rotas
                  </Link>
                  <Link
                    to="/app/entregas"
                    className="font-mono-tech h-[38px] px-4 text-[11px] rounded-[4px] bg-[var(--bg-surface-elevated)] border border-[var(--border-rule)] inline-flex items-center gap-2 hover:bg-[var(--border-faint)] transition-colors"
                  >
                    Carteira de Entregas
                  </Link>
                </div>
              </div>
            ) : (
              <div className="surface-panel overflow-x-auto p-2 sm:p-3">
                <table className="w-full text-left border-separate border-spacing-y-2">
                  <thead>
                    <tr className="font-mono-tech text-[11px] text-[var(--fg-muted)]">
                      <th className="py-2 px-3">MOTORISTA</th>
                      <th className="py-2 px-3 text-right">TOTAL DE ENTREGAS</th>
                      <th className="py-2 px-3 text-right">CONCLUÍDAS</th>
                      <th className="py-2 px-3 text-right">PENDENTES</th>
                      <th className="py-2 px-3 text-right">COM FALHA</th>
                      <th className="py-2 px-3 text-right">DETALHES</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dashboard.byDriver.map((driver) => {
                      const isExpanded = expandedDriverId === driver.driverId;
                      return (
                        <tr
                          key={driver.driverId}
                          className="align-top bg-[var(--bg-surface-subtle)] hover:bg-[var(--bg-surface-elevated)] transition-colors"
                        >
                          <td className="py-4 px-3.5 rounded-l-[6px]">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-base">{driver.driverName}</span>
                              {!driver.driverActive && (
                                <span className="font-mono-tech text-[10px] px-2 py-0.5 rounded-[4px] bg-[#ff0000]/12 text-[#ff3b30]">
                                  INATIVO
                                </span>
                              )}
                            </div>
                            <p className="mt-1 font-mono-tech text-[11px] text-[var(--fg-muted)]">
                              {driver.vehicleInfo ?? 'VEÍCULO NÃO INFORMADO'} • {driver.routesCount}{' '}
                              ROTA(S) • {driver.completionRate}%
                            </p>

                            {isExpanded && (
                              <div className="mt-3.5 space-y-2.5">
                                {driver.routes.map((routeRef) => (
                                  <div
                                    key={routeRef.id}
                                    className="surface-card p-3.5 flex flex-wrap items-center justify-between gap-3"
                                  >
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <span className="font-bold text-sm">{routeRef.title}</span>
                                        <StatusBadge status={routeRef.status} />
                                      </div>
                                      <p className="mt-1 font-mono-tech text-[11px] text-[var(--fg-muted)] tabular-nums">
                                        {routeRef.counts.completed}/{routeRef.counts.total}{' '}
                                        CONCLUÍDAS • {routeRef.counts.pending} PENDENTES •{' '}
                                        {routeRef.counts.failed} FALHAS
                                        {routeRef.startedAt
                                          ? ` • INÍCIO ${formatTimeBR(routeRef.startedAt)}`
                                          : ''}
                                      </p>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2">
                                      {routeRef.status === 'IN_PROGRESS' && (
                                        <Button
                                          size="compact"
                                          onClick={() => setLiveRouteId(routeRef.id)}
                                        >
                                          <Radio className="w-3.5 h-3.5" />
                                          Ao Vivo
                                        </Button>
                                      )}
                                      <Button
                                        variant="outline"
                                        size="compact"
                                        onClick={() => setInspectRouteId(routeRef.id)}
                                      >
                                        <Eye className="w-3.5 h-3.5" />
                                        Paradas
                                      </Button>
                                      {routeRef.status !== 'COMPLETED' && (
                                        <Link
                                          to={`/app/rotas/${routeRef.id}`}
                                          className="font-mono-tech h-[38px] px-3 text-[11px] rounded-[4px] bg-[var(--bg-surface-elevated)] border border-[var(--border-rule)] inline-flex items-center hover:bg-[var(--border-faint)] transition-colors"
                                        >
                                          Gerenciar
                                        </Link>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </td>

                          <td className="py-4 px-3 text-right font-mono-tech text-sm tabular-nums">
                            {driver.total}
                          </td>
                          <td className="py-4 px-3 text-right font-mono-tech text-sm tabular-nums">
                            <span className="inline-flex items-center gap-1.5">
                              <span className="w-[6px] h-[6px] rounded-full bg-[#2f7d4c]" />
                              {driver.completed}
                            </span>
                          </td>
                          <td className="py-4 px-3 text-right font-mono-tech text-sm tabular-nums">
                            <span className="inline-flex items-center gap-1.5">
                              <span className="w-[6px] h-[6px] rounded-full bg-[#c98a1a]" />
                              {driver.pending}
                            </span>
                          </td>
                          <td className="py-4 px-3 text-right font-mono-tech text-sm tabular-nums">
                            <span
                              className={`inline-flex items-center gap-1.5 ${
                                driver.failed > 0 ? 'text-[#ff3b30]' : ''
                              }`}
                            >
                              {driver.failed > 0 && (
                                <span className="w-[6px] h-[6px] rounded-full bg-[#ff0000]" />
                              )}
                              {driver.failed}
                            </span>
                          </td>
                          <td className="py-4 px-3.5 text-right rounded-r-[6px]">
                            <Button
                              variant="outline"
                              size="compact"
                              onClick={() =>
                                setExpandedDriverId(isExpanded ? null : driver.driverId)
                              }
                            >
                              {isExpanded ? (
                                <>
                                  Recolher
                                  <ChevronUp className="w-3.5 h-3.5" />
                                </>
                              ) : (
                                <>
                                  Inspecionar
                                  <ChevronDown className="w-3.5 h-3.5" />
                                </>
                              )}
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Rotas operacionais do dia em cards elevados com sombra suave */}
          {dashboard.activeRoutes.length > 0 && (
            <section aria-label="Rotas do dia" className="space-y-4">
              <MonoLabel>{`ROTAS DO DIA (${dashboard.activeRoutes.length})`}</MonoLabel>

              <div className="space-y-3">
                {dashboard.activeRoutes.map((route) => (
                  <div
                    key={route.id}
                    className="surface-card-interactive p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="text-base font-bold">{route.title}</h3>
                        <StatusBadge status={route.status} />
                        {route.status === 'IN_PROGRESS' && route.tracking && (
                          <span
                            className={`font-mono-tech text-[10px] px-2 py-0.5 rounded-[4px] inline-flex items-center gap-1 ${
                              route.tracking.isInactiveAlert
                                ? 'bg-[#ff0000]/14 text-[#ff3b30]'
                                : route.tracking.signalState === 'ONLINE'
                                  ? 'bg-[#2f7d4c]/14 text-[#4caf71]'
                                  : 'bg-[var(--bg-surface-subtle)] text-[var(--fg-muted)]'
                            }`}
                          >
                            <Radio className="w-3 h-3" />
                            {route.tracking.isInactiveAlert
                              ? `INATIVO (${route.tracking.inactiveMinutes ?? 5} MIN)`
                              : route.tracking.signalState === 'ONLINE'
                                ? 'GPS ONLINE'
                                : route.tracking.signalState === 'NO_CONSENT'
                                  ? 'SEM GPS'
                                  : 'AGUARDANDO GPS'}
                          </span>
                        )}
                        {route.counts.failed > 0 && (
                          <span className="font-mono-tech text-[11px] px-2 py-0.5 rounded-[4px] bg-[#ff0000]/12 text-[#ff3b30] inline-flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            {route.counts.failed} OCORRÊNCIA(S)
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-tech text-[11px] text-[var(--fg-muted)] tabular-nums">
                        <span>MOTORISTA: {route.driver.name}</span>
                        <span>•</span>
                        <span>
                          {route.counts.completed}/{route.counts.total} CONCLUÍDAS
                        </span>
                        <span>•</span>
                        <span>{route.counts.pending} PENDENTES</span>
                        {route.startedAt && (
                          <>
                            <span>•</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              INÍCIO {formatTimeBR(route.startedAt)}
                            </span>
                          </>
                        )}
                        {route.completedAt && (
                          <>
                            <span>•</span>
                            <span>FIM {formatTimeBR(route.completedAt)}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {route.status === 'IN_PROGRESS' && (
                        <Button
                          size="compact"
                          onClick={() => setLiveRouteId(route.id)}
                        >
                          <Radio className="w-3.5 h-3.5" />
                          Acompanhar ao Vivo
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        size="compact"
                        onClick={() => setInspectRouteId(route.id)}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Ver Paradas
                      </Button>

                      {route.status !== 'COMPLETED' && (
                        <Link
                          to={`/app/rotas/${route.id}`}
                          className="font-mono-tech h-[38px] px-3.5 text-[11px] rounded-[4px] bg-[var(--bg-surface-elevated)] border border-[var(--border-rule)] inline-flex items-center gap-1.5 hover:bg-[var(--border-faint)] transition-colors"
                        >
                          Gerenciar Rota
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Atalhos rápidos e base operacional */}
          {company && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <MonoLabel>BASE OPERACIONAL & ATALHOS</MonoLabel>
                <span className="font-mono-tech text-[11px] text-[var(--fg-muted)] surface-pill">
                  BASE: {company.defaultOriginAddress ?? 'NÃO CONFIGURADA'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <Link
                  to="/app/rotas"
                  className="surface-card-interactive p-5 flex items-center justify-between gap-3"
                >
                  <div>
                    <MonoLabel dotColor="green">PLANEJAMENTO</MonoLabel>
                    <p className="mt-2 font-bold text-base uppercase">Planejar Rotas</p>
                  </div>
                  <ArrowRight className="w-4 h-4 shrink-0 text-[var(--fg-muted)]" />
                </Link>

                <Link
                  to="/app/entregas"
                  className="surface-card-interactive p-5 flex items-center justify-between gap-3"
                >
                  <div>
                    <MonoLabel dotColor="amber">CARTEIRA</MonoLabel>
                    <p className="mt-2 font-bold text-base uppercase tabular-nums">
                      Entregas ({company.stats.pendingDeliveriesCount})
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 shrink-0 text-[var(--fg-muted)]" />
                </Link>

                <Link
                  to="/app/historico"
                  className="surface-card-interactive p-5 flex items-center justify-between gap-3"
                >
                  <div>
                    <MonoLabel>CONSULTA</MonoLabel>
                    <p className="mt-2 font-bold text-base uppercase">Histórico de Rotas</p>
                  </div>
                  <ArrowRight className="w-4 h-4 shrink-0 text-[var(--fg-muted)]" />
                </Link>

                <Link
                  to="/app/motoristas"
                  className="surface-card-interactive p-5 flex items-center justify-between gap-3"
                >
                  <div>
                    <MonoLabel>EQUIPE</MonoLabel>
                    <p className="mt-2 font-bold text-base uppercase tabular-nums">
                      Motoristas ({company.stats.driversCount})
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 shrink-0 text-[var(--fg-muted)]" />
                </Link>
              </div>
            </section>
          )}
        </div>
      )}

      {/* Modal de Drill-down de Paradas da Rota (RF-017) */}
      <Modal
        open={Boolean(inspectedRoute)}
        onClose={() => setInspectRouteId(null)}
        tag={inspectedRoute ? `DRILL-DOWN • ${inspectedRoute.driver.name}` : undefined}
        title={inspectedRoute?.title ?? 'Paradas da Rota'}
        footer={
          inspectedRoute ? (
            <div className="flex justify-end gap-2">
              {inspectedRoute.status !== 'COMPLETED' && (
                <Link
                  to={`/app/rotas/${inspectedRoute.id}`}
                  className="font-mono-tech h-[38px] px-4 text-[11px] rounded-[4px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity"
                >
                  Gerenciar Rota
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              )}
              <Button variant="outline" size="compact" onClick={() => setInspectRouteId(null)}>
                Fechar
              </Button>
            </div>
          ) : undefined
        }
      >
        {inspectedRoute && (
          <div className="space-y-4">
            <div className="surface-inset p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusBadge status={inspectedRoute.status} />
                <span className="font-mono-tech text-[11px] text-[var(--fg-muted)] tabular-nums">
                  {formatDistance(inspectedRoute.estimatedDistanceMeters)} •{' '}
                  {formatDuration(inspectedRoute.estimatedDurationSeconds)}
                </span>
              </div>

              <div className="flex flex-wrap gap-2 font-mono-tech text-[11px] tabular-nums">
                <span className="px-2 py-0.5 rounded-[4px] bg-[var(--bg-surface)] text-[var(--fg-primary)]">
                  {inspectedRoute.counts.completed}/{inspectedRoute.counts.total} CONCLUÍDAS
                </span>
                <span className="px-2 py-0.5 rounded-[4px] bg-[var(--bg-surface)] text-[var(--fg-muted)]">
                  {inspectedRoute.counts.pending} PENDENTES
                </span>
                {inspectedRoute.counts.failed > 0 && (
                  <span className="px-2 py-0.5 rounded-[4px] bg-[#ff0000]/14 text-[#ff3b30]">
                    {inspectedRoute.counts.failed} FALHAS
                  </span>
                )}
              </div>
            </div>

            <ol className="space-y-2.5">
              {inspectedRoute.stops.map((stop) => (
                <li key={stop.id} className="surface-inset p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tech text-[11px] text-[var(--fg-muted)] tabular-nums">
                        #{String(stop.sequenceOrder).padStart(2, '0')}
                      </span>
                      <span className="font-bold text-sm">{stop.delivery.recipientName}</span>
                    </div>
                    <StatusBadge status={stop.status} />
                  </div>

                  <p className="text-xs text-[var(--fg-muted)]">{stop.delivery.addressText}</p>

                  {stop.status === 'COMPLETED' && (
                    <p className="font-mono-tech text-[11px] text-[#2f7d4c]">
                      CONCLUÍDA ÀS {formatTimeBR(stop.executedAt)}
                      {stop.completedByDriverName ? ` POR ${stop.completedByDriverName}` : ''}
                      {stop.receiverName ? ` • RECEBIDO POR ${stop.receiverName}` : ''}
                    </p>
                  )}

                  {stop.status === 'FAILED' && (
                    <div className="space-y-2 pt-1">
                      <p className="font-mono-tech text-[11px] text-[#ff3b30]">
                        OCORRÊNCIA ÀS {formatTimeBR(stop.executedAt)} •{' '}
                        {formatFailureReason(stop.failureReason)}
                      </p>
                      {stop.executionNotes && (
                        <p className="text-xs text-[var(--fg-primary)]">{stop.executionNotes}</p>
                      )}
                      {stop.delivery.canBeScheduled && (
                        <Link
                          to={`/app/rotas/nova?preselectDelivery=${stop.delivery.id}`}
                          className="font-mono-tech inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1.5 rounded-[4px] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-elevated)] transition-colors"
                        >
                          <RotateCcw className="w-3 h-3" />
                          REAGENDAR EM NOVA ROTA
                        </Link>
                      )}
                    </div>
                  )}

                  {stop.executionNotes && stop.status === 'COMPLETED' && (
                    <p className="text-xs text-[var(--fg-muted)]">Obs.: {stop.executionNotes}</p>
                  )}
                </li>
              ))}
            </ol>
          </div>
        )}
      </Modal>
      {/* Modal de Acompanhamento em Tempo Real via WebSocket (RF-019 / ADR-008) */}
      <LiveRouteMonitorModal routeId={liveRouteId} onClose={() => setLiveRouteId(null)} />
    </AppShell>
  );
}
