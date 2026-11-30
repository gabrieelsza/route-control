import { useQuery } from '@tanstack/react-query';
import { ArrowRight, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DriverShell } from '../../components/layout/DriverShell';
import { Button } from '../../components/ui/Button';
import { MonoLabel } from '../../components/ui/MonoLabel';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { driverRoutesService } from '../../services/driverRoutesService';
import { formatDateBR, formatDistance, formatDuration, formatTimeBR } from '../../utils/formatters';

export function DriverHomePage() {
  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['driver', 'routes'],
    queryFn: () => driverRoutesService.listMyRoutes(),
    refetchInterval: 15000,
    refetchOnWindowFocus: true,
  });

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
          onClick={() => void refetch()}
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

      {isLoading && (
        <p className="py-8 font-mono-tech text-[12px] text-[var(--fg-muted)]">
          CARREGANDO SUAS ROTAS...
        </p>
      )}

      {isError && (
        <div className="ruled-box p-4 bg-[var(--bg-surface)] space-y-3">
          <p className="text-sm font-bold text-[#ff0000]">
            Não foi possível carregar suas rotas no momento.
          </p>
          <Button variant="outline" size="compact" onClick={() => void refetch()}>
            Tentar novamente
          </Button>
        </div>
      )}

      {!isLoading && !isError && routes.length === 0 && (
        <div className="ruled-box p-5 bg-[var(--bg-surface)]">
          <p className="font-bold text-base">Nenhuma rota liberada no momento</p>
          <p className="mt-1.5 text-sm text-[var(--fg-muted)]">
            Assim que o gestor publicar uma rota para você, ela aparecerá aqui automaticamente.
          </p>
        </div>
      )}

      {!isLoading && !isError && routes.length > 0 && (
        <div className="divide-y divide-[var(--border-rule)] ruled-top ruled-bottom">
          {routes.map((route) => {
            const doneCount = route.counts.completed + route.counts.failed;
            const progressPercent =
              route.counts.total > 0 ? Math.round((doneCount / route.counts.total) * 100) : 0;
            const isActive = route.status === 'IN_PROGRESS';

            return (
              <article key={route.id} className="py-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 font-mono-tech text-[12px] text-[var(--fg-muted)]">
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

                {/* Barra de progresso minimalista (hairline, 4px radius, sem sombra) */}
                <div className="space-y-1.5">
                  <div className="w-full h-[6px] rounded-[4px] bg-[var(--border-faint)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--fg-primary)] transition-all"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-tech text-[12px]">
                    <span>
                      [ {route.counts.completed}/{route.counts.total} CONCLUÍDAS ]
                    </span>
                    <span>[ {route.counts.pending} PENDENTES ]</span>
                    {route.counts.failed > 0 && (
                      <span className="text-[#ff0000]">[ {route.counts.failed} FALHAS ]</span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 font-mono-tech text-[12px] text-[var(--fg-muted)]">
                  <span>{formatDistance(route.estimatedDistanceMeters)}</span>
                  <span>•</span>
                  <span>{formatDuration(route.estimatedDurationSeconds)}</span>
                </div>

                <div className="pt-1">
                  <Link
                    to={`/app/rotas/${route.id}`}
                    className="font-mono-tech w-full h-[50px] px-5 text-[12px] rounded-[4px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] inline-flex items-center justify-center gap-2 hover:opacity-90"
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
