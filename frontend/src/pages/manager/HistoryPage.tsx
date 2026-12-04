import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Clock, Copy, Eye, FilterX, History, RotateCcw, Star } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/ErrorDisplay';
import { LoadingState } from '../../components/ui/LoadingScreen';
import { Modal } from '../../components/ui/Modal';
import { MonoLabel } from '../../components/ui/MonoLabel';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { companyService } from '../../services/companyService';
import { dashboardService } from '../../services/dashboardService';
import { routeService } from '../../services/routeService';
import {
  formatDateBR,
  formatDistance,
  formatDuration,
  formatFailureReason,
  formatTimeBR,
} from '../../utils/formatters';
import { MANAGER_NAV_ITEMS } from './managerNav';

export function HistoryPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [driverId, setDriverId] = useState('');
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);

  const toggleStandardMutation = useMutation({
    mutationFn: ({ id, isStandard }: { id: string; isStandard: boolean }) =>
      routeService.updateRouteStandard(id, isStandard),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['history'] });
      queryClient.invalidateQueries({ queryKey: ['routes'] });
    },
  });

  const companyQuery = useQuery({
    queryKey: ['company', 'summary'],
    queryFn: () => companyService.getCompanySummary(),
  });

  const historyQuery = useQuery({
    queryKey: ['history', 'routes', dateFrom, dateTo, driverId],
    queryFn: () =>
      dashboardService.listHistoryRoutes({
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        driverId: driverId || undefined,
      }),
  });

  const detailQuery = useQuery({
    queryKey: ['history', 'route-detail', selectedRouteId],
    queryFn: () => dashboardService.getHistoryRouteDetail(selectedRouteId!),
    enabled: Boolean(selectedRouteId),
  });

  const items = historyQuery.data?.items ?? [];
  const drivers = historyQuery.data?.drivers ?? [];
  const hasFilters = Boolean(dateFrom || dateTo || driverId);

  const detail = detailQuery.data;

  return (
    <AppShell
      contextLabel={companyQuery.data?.name ?? 'EMPRESA'}
      sectionTag="HISTÓRICO OPERACIONAL"
      title="HISTÓRICO DE ROTAS"
      subtitle="Consulte rotas encerradas por período e motorista, inspecione desfechos, horários e reagende entregas não realizadas."
      navItems={MANAGER_NAV_ITEMS}
    >
      {/* Filtros (RF-018) */}
      <section className="surface-panel p-4 mb-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <div>
            <label
              htmlFor="history-date-from"
              className="block font-mono-tech text-[11px] text-[var(--fg-muted)] mb-1.5"
            >
              DATA INICIAL
            </label>
            <input
              id="history-date-from"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full h-[40px] px-3 rounded-[4px] bg-[var(--input-bg)] text-[var(--fg-primary)] border border-[var(--border-rule)] font-mono-tech text-[12px] focus:outline-none focus:border-[var(--fg-primary)]"
            />
          </div>

          <div>
            <label
              htmlFor="history-date-to"
              className="block font-mono-tech text-[11px] text-[var(--fg-muted)] mb-1.5"
            >
              DATA FINAL
            </label>
            <input
              id="history-date-to"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full h-[40px] px-3 rounded-[4px] bg-[var(--input-bg)] text-[var(--fg-primary)] border border-[var(--border-rule)] font-mono-tech text-[12px] focus:outline-none focus:border-[var(--fg-primary)]"
            />
          </div>

          <div>
            <label
              htmlFor="history-driver"
              className="block font-mono-tech text-[11px] text-[var(--fg-muted)] mb-1.5"
            >
              MOTORISTA
            </label>
            <select
              id="history-driver"
              value={driverId}
              onChange={(e) => setDriverId(e.target.value)}
              className="w-full h-[40px] px-3 rounded-[4px] bg-[var(--input-bg)] text-[var(--fg-primary)] border border-[var(--border-rule)] text-sm focus:outline-none focus:border-[var(--fg-primary)]"
            >
              <option value="">Todos os motoristas</option>
              {drivers.map((driver) => (
                <option key={driver.id} value={driver.id}>
                  {driver.name}
                  {!driver.active ? ' (Inativo)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end">
            <Button
              variant="outline"
              size="compact"
              onClick={() => {
                setDateFrom('');
                setDateTo('');
                setDriverId('');
              }}
              disabled={!hasFilters}
              className="w-full lg:w-auto"
            >
              <FilterX className="w-3.5 h-3.5" />
              Limpar filtros
            </Button>
          </div>
        </div>
      </section>

      <div className="mb-4 flex items-center justify-between gap-2">
        <MonoLabel>{`${items.length} ROTA(S) ENCERRADA(S)`}</MonoLabel>
      </div>

      {(historyQuery.isLoading || (historyQuery.isError && historyQuery.isFetching)) && (
        <LoadingState
          label="CARREGANDO HISTÓRICO DE ROTAS..."
          description="Consultando rotas encerradas e registros de execução."
        />
      )}

      {historyQuery.isError && !historyQuery.isFetching && (
        <ErrorState
          error={historyQuery.error}
          onRetry={() => historyQuery.refetch()}
          isRetrying={historyQuery.isFetching}
        />
      )}

      {!historyQuery.isLoading && !historyQuery.isError && items.length === 0 && (
        <div className="surface-panel p-6 space-y-2">
          <p className="font-bold text-base">Nenhuma rota encerrada encontrada</p>
          <p className="text-sm text-[var(--fg-muted)]">
            {hasFilters
              ? 'Tente ampliar o período ou remover o filtro de motorista.'
              : 'As rotas aparecerão aqui assim que forem concluídas pelo motorista ou encerradas manualmente.'}
          </p>
        </div>
      )}

      {!historyQuery.isLoading && !historyQuery.isError && items.length > 0 && (
        <div className="surface-panel overflow-x-auto p-2 sm:p-3">
          <table className="w-full text-left border-separate border-spacing-y-2">
            <thead>
              <tr className="font-mono-tech text-[11px] text-[var(--fg-muted)]">
                <th className="py-2 px-3">DATA / ROTA</th>
                <th className="py-2 px-3">MOTORISTA</th>
                <th className="py-2 px-3 text-right">ENTREGAS</th>
                <th className="py-2 px-3 text-right">CONCLUÍDAS</th>
                <th className="py-2 px-3 text-right">NÃO REALIZADAS</th>
                <th className="py-2 px-3">INÍCIO / FIM</th>
                <th className="py-2 px-3 text-right">AÇÃO</th>
              </tr>
            </thead>
            <tbody>
              {items.map((route) => (
                <tr
                  key={route.id}
                  className="align-middle bg-[var(--bg-surface-subtle)] hover:bg-[var(--bg-surface-elevated)] transition-colors"
                >
                  <td className="py-4 px-3.5 rounded-l-[6px]">
                    <p className="font-mono-tech text-[11px] text-[var(--fg-muted)]">
                      {formatDateBR(route.routeDate)}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                      <p className="font-bold text-sm">{route.title}</p>
                      {route.isStandard && (
                        <span className="font-mono-tech text-[10px] inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[4px] bg-[#c98a1a]/16 text-[#e0a236]">
                          <Star className="w-2.5 h-2.5 fill-current" />
                          PADRÃO
                        </span>
                      )}
                    </div>
                    {route.reschedulableFailedCount > 0 && (
                      <span className="mt-1.5 inline-flex items-center gap-1 font-mono-tech text-[10px] px-2 py-0.5 rounded-[4px] bg-[#ff0000]/12 text-[#ff3b30]">
                        <AlertTriangle className="w-3 h-3" />
                        {route.reschedulableFailedCount} FALHA(S) PARA REAGENDAR
                      </span>
                    )}
                  </td>

                  <td className="py-4 px-3">
                    <p className="text-sm font-medium">{route.driver.name}</p>
                    <p className="font-mono-tech text-[11px] text-[var(--fg-muted)]">
                      {route.driver.vehicleInfo ?? '—'}
                      {!route.driver.active ? ' • INATIVO' : ''}
                    </p>
                  </td>

                  <td className="py-4 px-3 text-right font-mono-tech text-sm tabular-nums">
                    {route.counts.total}
                  </td>

                  <td className="py-4 px-3 text-right font-mono-tech text-sm tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-[6px] h-[6px] rounded-full bg-[#2f7d4c]" />
                      {route.counts.completed}
                    </span>
                  </td>

                  <td className="py-4 px-3 text-right font-mono-tech text-sm tabular-nums">
                    <span className={route.counts.failed > 0 ? 'text-[#ff3b30]' : ''}>
                      {route.counts.failed}
                    </span>
                  </td>

                  <td className="py-4 px-3 font-mono-tech text-[11px] text-[var(--fg-muted)] whitespace-nowrap tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {formatTimeBR(route.startedAt)} → {formatTimeBR(route.completedAt)}
                    </span>
                  </td>

                  <td className="py-4 px-3.5 text-right rounded-r-[6px]">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <Button
                        variant="outline"
                        size="compact"
                        disabled={toggleStandardMutation.isPending}
                        title={
                          route.isStandard
                            ? 'Remover da lista de Rotas Padrão'
                            : 'Tornar Rota Padrão para reutilização'
                        }
                        onClick={() =>
                          toggleStandardMutation.mutate({
                            id: route.id,
                            isStandard: !route.isStandard,
                          })
                        }
                      >
                        <Star
                          className={`w-3.5 h-3.5 ${
                            route.isStandard ? 'text-[#e0a236] fill-current' : ''
                          }`}
                        />
                      </Button>
                      <Button
                        variant="outline"
                        size="compact"
                        onClick={() => navigate(`/app/rotas/nova?reuseRoute=${route.id}`)}
                      >
                        <Copy className="w-3.5 h-3.5" />
                        Reutilizar
                      </Button>
                      <Button
                        variant="outline"
                        size="compact"
                        onClick={() => setSelectedRouteId(route.id)}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Detalhes
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal de Detalhamento da Rota Encerrada (RF-018) */}
      <Modal
        open={Boolean(selectedRouteId)}
        onClose={() => setSelectedRouteId(null)}
        tag={
          detail
            ? `HISTÓRICO • ${formatDateBR(detail.route.routeDate)} • ${detail.route.driver.name}`
            : 'HISTÓRICO DA ROTA'
        }
        title={detail?.route.title ?? 'Carregando detalhes...'}
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {detail && (
                <>
                  <Button
                    variant="outline"
                    size="compact"
                    disabled={toggleStandardMutation.isPending}
                    onClick={() =>
                      toggleStandardMutation.mutate({
                        id: detail.route.id,
                        isStandard: !detail.route.isStandard,
                      })
                    }
                  >
                    <Star
                      className={`w-3.5 h-3.5 ${
                        detail.route.isStandard ? 'text-[#e0a236] fill-current' : ''
                      }`}
                    />
                    {detail.route.isStandard ? 'Remover Padrão' : 'Tornar Rota Padrão'}
                  </Button>
                  <Button
                    size="compact"
                    onClick={() => {
                      setSelectedRouteId(null);
                      navigate(`/app/rotas/nova?reuseRoute=${detail.route.id}`);
                    }}
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Reutilizar Rota
                  </Button>
                </>
              )}
            </div>
            <Button variant="outline" size="compact" onClick={() => setSelectedRouteId(null)}>
              Fechar
            </Button>
          </div>
        }
      >
        {detailQuery.isLoading && (
          <p className="py-6 font-mono-tech text-xs text-[var(--fg-muted)]">
            CARREGANDO PARADAS E AUDITORIA...
          </p>
        )}

        {detailQuery.isError && (
          <p className="py-4 text-sm text-[#ff3b30]">
            Não foi possível carregar o detalhamento desta rota.
          </p>
        )}

        {detail && (
          <div className="space-y-5">
            {/* Resumo */}
            <div className="surface-inset p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusBadge status={detail.route.status} />
                <span className="font-mono-tech text-[11px] text-[var(--fg-muted)] tabular-nums">
                  INÍCIO {formatTimeBR(detail.route.startedAt)} • FIM{' '}
                  {formatTimeBR(detail.route.completedAt)}
                </span>
              </div>

              <div className="flex flex-wrap gap-2 font-mono-tech text-[11px] tabular-nums">
                <span className="px-2 py-0.5 rounded-[4px] bg-[var(--bg-surface)]">
                  {detail.route.counts.total} ENTREGAS
                </span>
                <span className="px-2 py-0.5 rounded-[4px] bg-[#2f7d4c]/14 text-[#4caf71]">
                  {detail.route.counts.completed} CONCLUÍDAS
                </span>
                <span
                  className={`px-2 py-0.5 rounded-[4px] ${
                    detail.route.counts.failed > 0
                      ? 'bg-[#ff0000]/14 text-[#ff3b30]'
                      : 'bg-[var(--bg-surface)] text-[var(--fg-muted)]'
                  }`}
                >
                  {detail.route.counts.failed} NÃO REALIZADAS
                </span>
                <span className="px-2 py-0.5 rounded-[4px] bg-[var(--bg-surface)] text-[var(--fg-muted)]">
                  {formatDistance(detail.route.estimatedDistanceMeters)} •{' '}
                  {formatDuration(detail.route.estimatedDurationSeconds)}
                </span>
              </div>

              {detail.route.notes && (
                <div className="pt-2 border-t border-[var(--border-subtle)]">
                  <span className="font-mono-tech text-[10px] text-[var(--fg-muted)] block mb-1">
                    OBSERVAÇÕES GERAIS DA ROTA
                  </span>
                  <p className="text-xs text-[var(--fg-primary)] whitespace-pre-line">
                    {detail.route.notes}
                  </p>
                </div>
              )}
            </div>

            {/* Paradas da rota */}
            <div className="space-y-2.5">
              <MonoLabel>{`PARADAS E DESFECHOS (${detail.stops.length})`}</MonoLabel>

              <ol className="space-y-2.5">
                {detail.stops.map((stop) => (
                  <li key={stop.id} className="surface-inset p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono-tech text-[11px] text-[var(--fg-muted)] tabular-nums">
                          #{String(stop.sequenceOrder).padStart(2, '0')}
                        </span>
                        <span className="font-bold text-sm">{stop.delivery.recipientName}</span>
                        {stop.delivery.orderCode && (
                          <span className="font-mono-tech text-[11px] text-[var(--fg-muted)]">
                            ({stop.delivery.orderCode})
                          </span>
                        )}
                        {stop.delivery.isStandard && (
                          <span className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded-[4px] bg-[var(--bg-surface)] text-[var(--fg-primary)]">
                            PADRÃO
                          </span>
                        )}
                      </div>
                      <StatusBadge status={stop.status} />
                    </div>

                    <p className="text-xs text-[var(--fg-muted)]">{stop.delivery.addressText}</p>

                    {stop.delivery.productNotes && (
                      <p className="text-xs text-[var(--fg-primary)]">
                        <span className="font-mono-tech text-[10px] text-[var(--fg-muted)] mr-1">
                          PRODUTO:
                        </span>
                        {stop.delivery.productNotes}
                      </p>
                    )}

                    {stop.status === 'COMPLETED' && (
                      <p className="font-mono-tech text-[11px] text-[#4caf71]">
                        ENTREGUE ÀS {formatTimeBR(stop.executedAt)}
                        {stop.completedByDriverName ? ` POR ${stop.completedByDriverName}` : ''}
                        {stop.receiverName ? ` • RECEBIDO POR ${stop.receiverName}` : ''}
                      </p>
                    )}

                    {stop.status === 'FAILED' && (
                      <div className="space-y-2">
                        <p className="font-mono-tech text-[11px] text-[#ff3b30]">
                          NÃO REALIZADA ÀS {formatTimeBR(stop.executedAt)} •{' '}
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

            {/* Trilha de auditoria (delivery_status_logs — RF-016 / RF-018) */}
            {detail.logs.length > 0 && (
              <div className="space-y-2.5">
                <div className="inline-flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-[var(--fg-muted)]" />
                  <MonoLabel>{`REGISTRO DE ALTERAÇÕES (${detail.logs.length})`}</MonoLabel>
                </div>

                <ul className="space-y-2">
                  {detail.logs.map((log) => (
                    <li key={log.id} className="surface-inset p-3 text-xs space-y-0.5">
                      <div className="flex items-center justify-between gap-2 font-mono-tech text-[11px]">
                        <span>
                          {log.recipientName}: {log.previousStatus} → {log.newStatus}
                        </span>
                        <span className="text-[var(--fg-muted)] tabular-nums">
                          {formatTimeBR(log.createdAt)}
                        </span>
                      </div>
                      <p className="text-[var(--fg-muted)]">
                        Por {log.changedByName}
                        {log.notes ? ` — ${log.notes}` : ''}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
