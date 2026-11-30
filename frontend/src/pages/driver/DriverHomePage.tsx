import { useQuery } from '@tanstack/react-query';
import { DriverShell } from '../../components/layout/DriverShell';
import { MonoLabel } from '../../components/ui/MonoLabel';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { driverRoutesService } from '../../services/driverRoutesService';

function formatKm(meters: number | null): string {
  if (!meters) return '—';
  return `${(meters / 1000).toFixed(1)} km`;
}

function formatMinutes(seconds: number | null): string {
  if (!seconds) return '—';
  return `${Math.round(seconds / 60)} min`;
}

export function DriverHomePage() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['driver', 'routes'],
    queryFn: () => driverRoutesService.listMyRoutes(),
  });

  const routes = data?.items ?? [];

  return (
    <DriverShell title="MINHAS ROTAS DO DIA">
      <div className="mb-4 flex items-center justify-between">
        <MonoLabel dotColor="amber">{`${routes.length} ROTA(S) LIBERADA(S)`}</MonoLabel>
      </div>

      {isLoading && (
        <p className="py-6 font-mono-tech text-xs text-[var(--fg-muted)]">
          CARREGANDO SUAS ROTAS...
        </p>
      )}

      {isError && (
        <p className="py-6 text-sm text-[#ff0000]">
          Não foi possível carregar suas rotas no momento.
        </p>
      )}

      {!isLoading && !isError && routes.length === 0 && (
        <div className="ruled-box p-5 bg-[var(--bg-surface)]">
          <p className="font-bold text-base">Nenhuma rota liberada no momento</p>
          <p className="mt-1 text-sm text-[var(--fg-muted)]">
            Assim que o gestor publicar uma rota para você, ela aparecerá aqui automaticamente.
          </p>
        </div>
      )}

      {!isLoading && !isError && routes.length > 0 && (
        <div className="divide-y divide-[var(--border-rule)] ruled-top ruled-bottom">
          {routes.map((route) => (
            <article key={route.id} className="py-4 space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono-tech text-[12px] text-[var(--fg-muted)]">
                    {route.routeDate}
                  </p>
                  <h2 className="text-lg font-bold leading-tight mt-0.5">{route.title}</h2>
                </div>
                <StatusBadge status={route.status} />
              </div>

              <p className="text-sm text-[var(--fg-muted)]">Saída: {route.originAddress}</p>

              <div className="flex flex-wrap items-center gap-3 pt-1 font-mono-tech text-[12px]">
                <span>[ {route.counts.total} PARADAS ]</span>
                <span>[ {formatKm(route.estimatedDistanceMeters)} ]</span>
                <span>[ {formatMinutes(route.estimatedDurationSeconds)} ]</span>
              </div>
            </article>
          ))}
        </div>
      )}
    </DriverShell>
  );
}
