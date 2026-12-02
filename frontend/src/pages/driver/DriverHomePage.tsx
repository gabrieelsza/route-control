import { useQuery } from '@tanstack/react-query';
import { ArrowRight, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DriverShell } from '../../components/layout/DriverShell';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/ErrorDisplay';
import { LoadingState } from '../../components/ui/LoadingScreen';
import { MonoLabel } from '../../components/ui/MonoLabel';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { isConnectionPaused, resetConnectionState } from '../../services/connectionState';
import { driverRoutesService } from '../../services/driverRoutesService';
import { createPollingInterval } from '../../services/queryClient';
import { formatDateBR, formatDistance, formatDuration, formatTimeBR } from '../../utils/formatters';

export function DriverHomePage() {
  const { data, isLoading, isError, error, isFetching, refetch } = useQuery({
    queryKey: ['driver', 'routes'],
    queryFn: () => driverRoutesService.listMyRoutes(),
    refetchInterval: createPollingInterval(15_000),
    refetchOnWindowFocus: (query) =>
      query.state.status !== 'error' && !isConnectionPaused(),
  });

  const handleManualRefresh = () => {
    resetConnectionState();
    void refetch();
  };

  const routes = data?.items ?? [];
  const inProgressCount = routes.filter((r) => r.status === 'IN_PROGRESS').length;

  return (
    <DriverShell
      title="MINHAS ROTAS"
      subtitle="Selecione uma rota liberada para iniciar ou continuar suas entregas."
      headerRight={
        <Button
          variant="outline"
          size="compact"
          onClick={handleManualRefresh}
          disabled={isFetching}
          aria-label="Atualizar lista de rotas"
        >
          <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`} />
          Atualizar
        </Button>
      }
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <MonoLabel dotColor={inProgressCount > 0 ? 'red' : 'amber'} className="text-[12px]">
          {`${routes.length} ROTA(S) DISPONÍVEL(IS)`}
        </MonoLabel>
        {inProgressCount > 0 && (
          <MonoLabel dotColor="red" className="text-[12px]">
            {`${inProgressCount} EM ANDAMENTO`}
          </MonoLabel>
        )}
      </div>

      {(isLoading || (isError && isFetching)) && (
        <LoadingState
          label="CARREGANDO SUAS ROTAS..."
          description="Buscando rotas liberadas e em andamento para hoje."
        />
      )}

      {isError && !isFetching && (
        <ErrorState
          error={error}
          onRetry={handleManualRefresh}
          isRetrying={isFetching}
        />
      )}

      {!isLoading && !isError && routes.length === 0 && (
        <div className="surface-card p-5">
          <p className="font-bold text-base">Nenhuma rota liberada no momento</p>
          <p className="mt-1.5 text-sm text-[var(--fg-muted)]">
            Assim que o gestor publicar uma rota para você, ela aparecerá aqui automaticamente.
          </p>
        </div>
      )}

      {!isLoading && !isError && routes.length > 0 && (
        <div className="space-y-4">
          {routes.map((route) => {
            const doneCount = route.counts.completed + route.counts.failed;
            const progressPercent =
              route.counts.total > 0 ? Math.round((doneCount / route.counts.total) * 100) : 0;
            const isActive = route.status === 'IN_PROGRESS';

            return (
              <article key={route.id} className="surface-card p-5 space-y-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 font-mono-tech text-[11px] text-[var(--fg-muted)]">
                      <span>{formatDateBR(route.routeDate)}</span>
                      {route.startedAt && <span>• INÍCIO {formatTimeBR(route.startedAt)}</span>}
                      {!route.startedAt && route.publishedAt && (
                        <span>• LIBERADA {formatTimeBR(route.publishedAt)}</span>
                      )}
                    </div>
                    <h2 className="text-xl font-bold leading-tight mt-1 break-words">
                      {route.title}
                    </h2>
                  </div>
                  <div className="shrink-0">
                    <StatusBadge status={route.status} />
                  </div>
                </div>

                <p className="text-sm text-[var(--fg-muted)] break-words">
                  <span className="font-mono-tech text-[11px] text-[var(--fg-primary)] mr-1.5">
                    SAÍDA:
                  </span>
                  {route.originAddress}
                  {route.returnToBase ? ' • Retorno à base' : ''}
                </p>

                {route.notes && (
                  <div className="surface-inset p-3 border-l-2 border-[var(--fg-primary)] text-sm">
                    <span className="font-mono-tech text-[10px] text-[var(--fg-muted)] block mb-0.5">
                      OBSERVAÇÕES DA ROTA
                    </span>
                    <p className="text-[var(--fg-primary)] break-words line-clamp-2">
                      {route.notes}
                    </p>
                  </div>
                )}

                {/* Barra de progresso */}
                <div className="space-y-2">
                  <div className="w-full h-[6px] rounded-[4px] bg-[var(--bg-surface-subtle)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--fg-primary)] transition-all"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 font-mono-tech text-[11px] tabular-nums">
                    <span className="surface-pill text-[var(--fg-primary)]">
                      {route.counts.completed}/{route.counts.total} CONCLUÍDAS
                    </span>
                    <span className="surface-pill text-[var(--fg-muted)]">
                      {route.counts.pending} PENDENTES
                    </span>
                    {route.counts.failed > 0 && (
                      <span className="px-2.5 py-1 rounded-[4px] bg-[#ff0000]/12 text-[#d32f2f]">
                        {route.counts.failed} FALHAS
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 font-mono-tech text-[12px] text-[var(--fg-muted)] tabular-nums">
                  <span>{formatDistance(route.estimatedDistanceMeters)}</span>
                  <span>•</span>
                  <span>{formatDuration(route.estimatedDurationSeconds)}</span>
                </div>

                <div className="pt-1">
                  <Link
                    to={`/app/rotas/${route.id}`}
                    className="font-mono-tech w-full h-[50px] px-5 text-[12px] rounded-[4px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] shadow-[var(--shadow-card)] inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity"
                  >
                    {isActive ? 'CONTINUAR ROTA' : 'ABRIR ROTA'}
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </DriverShell>
  );
}
