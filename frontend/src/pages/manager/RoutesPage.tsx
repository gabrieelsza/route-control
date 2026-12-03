import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Calendar,
  Copy,
  Plus,
  Route as RouteIcon,
  Search,
  Sparkles,
  Star,
  User,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/ErrorDisplay';
import { LoadingState } from '../../components/ui/LoadingScreen';
import { MonoLabel } from '../../components/ui/MonoLabel';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { driverManagementService } from '../../services/driverManagementService';
import { routeService } from '../../services/routeService';
import type { RouteStatus } from '../../types/api';
import { formatDateBR, formatDistance, formatDuration } from '../../utils/formatters';
import { MANAGER_NAV_ITEMS } from './managerNav';

const STATUS_TABS: Array<{ value: '' | RouteStatus; label: string }> = [
  { value: '', label: 'TODAS' },
  { value: 'DRAFT', label: 'RASCUNHO' },
  { value: 'PUBLISHED', label: 'LIBERADAS' },
  { value: 'IN_PROGRESS', label: 'EM ANDAMENTO' },
  { value: 'COMPLETED', label: 'CONCLUÍDAS' },
  { value: 'CANCELLED', label: 'CANCELADAS' },
];

export function RoutesPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<'' | RouteStatus>('');
  const [standardOnly, setStandardOnly] = useState(false);
  const [driverFilter, setDriverFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [search, setSearch] = useState('');

  const { data: driversData } = useQuery({
    queryKey: ['drivers', 'all'],
    queryFn: () => driverManagementService.listDrivers(),
  });

  const { data, isLoading, isError, error, isFetching, refetch } = useQuery({
    queryKey: ['routes', { statusFilter, standardOnly, driverFilter, dateFilter, search }],
    queryFn: () =>
      routeService.listRoutes({
        status: statusFilter || undefined,
        standardOnly: standardOnly || undefined,
        driverId: driverFilter || undefined,
        date: dateFilter || undefined,
        search: search.trim() || undefined,
      }),
  });

  const toggleStandardMutation = useMutation({
    mutationFn: ({ id, isStandard }: { id: string; isStandard: boolean }) =>
      routeService.updateRouteStandard(id, isStandard),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['routes'] });
      queryClient.invalidateQueries({ queryKey: ['history'] });
    },
  });

  const routes = data?.items ?? [];
  const drivers = driversData?.items ?? [];

  return (
    <AppShell
      contextLabel="PLANEJAMENTO"
      sectionTag="ROTAS E OTIMIZAÇÃO"
      title="ROTAS DE ENTREGA"
      subtitle="Monte rotas em rascunho, otimize a sequência de paradas, ajuste a ordem manualmente e libere para os motoristas."
      navItems={MANAGER_NAV_ITEMS}
      actions={
        <Button size="compact" onClick={() => navigate('/app/rotas/nova')}>
          <Plus className="w-4 h-4" />
          Nova Rota
        </Button>
      }
    >
      <div className="space-y-6">
        {/* Filtros em superfície elevada */}
        <section className="surface-panel p-4 space-y-3.5">
          <div className="flex flex-wrap items-center gap-2">
            {STATUS_TABS.map((tab) => {
              const active = statusFilter === tab.value;
              return (
                <button
                  key={tab.value || 'ALL'}
                  type="button"
                  onClick={() => setStatusFilter(tab.value)}
                  className={`font-mono-tech h-[34px] px-3.5 rounded-[4px] text-[11px] transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] font-semibold'
                      : 'bg-[var(--bg-surface-subtle)] text-[var(--fg-muted)] hover:text-[var(--fg-primary)] hover:bg-[var(--bg-surface-elevated)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setStandardOnly((prev) => !prev)}
              aria-pressed={standardOnly}
              className={`font-mono-tech h-[34px] px-3.5 rounded-[4px] text-[11px] inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                standardOnly
                  ? 'bg-[#c98a1a]/24 text-[#e0a236] font-semibold ring-1 ring-[#c98a1a]/50'
                  : 'bg-[var(--bg-surface-subtle)] text-[var(--fg-muted)] hover:text-[var(--fg-primary)] hover:bg-[var(--bg-surface-elevated)]'
              }`}
            >
              <Star className={`w-3.5 h-3.5 ${standardOnly ? 'fill-current' : ''}`} />
              ROTAS PADRÃO
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5 relative">
              <Search className="w-4 h-4 text-[var(--fg-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por título, motorista ou ponto de saída..."
                aria-label="Buscar rotas"
                className="w-full h-[40px] pl-10 pr-3.5 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] text-[var(--fg-primary)] text-sm focus:outline-none focus:border-[var(--fg-primary)]"
              />
            </div>

            <div className="md:col-span-4">
              <select
                value={driverFilter}
                onChange={(e) => setDriverFilter(e.target.value)}
                aria-label="Filtrar por motorista"
                className="w-full h-[40px] px-3 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] text-[var(--fg-primary)] text-sm focus:outline-none focus:border-[var(--fg-primary)]"
              >
                <option value="">Todos os motoristas</option>
                {drivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                    {!d.active ? ' (Inativo)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3 flex gap-2">
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                aria-label="Filtrar por data da rota"
                className="w-full h-[40px] px-3 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] text-[var(--fg-primary)] text-sm focus:outline-none focus:border-[var(--fg-primary)]"
              />
              {(statusFilter || standardOnly || driverFilter || dateFilter || search) && (
                <Button
                  variant="outline"
                  size="compact"
                  className="h-[40px] px-3 shrink-0"
                  onClick={() => {
                    setStatusFilter('');
                    setStandardOnly(false);
                    setDriverFilter('');
                    setDateFilter('');
                    setSearch('');
                  }}
                >
                  Limpar
                </Button>
              )}
            </div>
          </div>
        </section>

        {(isLoading || (isError && isFetching)) && (
          <LoadingState
            label="CARREGANDO ROTAS..."
            description="Consultando rotas planejadas, liberadas e em execução."
          />
        )}

        {isError && !isFetching && (
          <ErrorState error={error} onRetry={() => refetch()} isRetrying={isFetching} />
        )}

        {!isLoading && !isError && routes.length === 0 && (
          <div className="surface-panel p-10 text-center">
            <MonoLabel>NENHUMA ROTA ENCONTRADA</MonoLabel>
            <p className="mt-2 text-sm text-[var(--fg-muted)]">
              Crie uma nova rota em rascunho selecionando entregas disponíveis para otimizar e
              liberar ao motorista.
            </p>
            <div className="mt-5">
              <Button size="compact" onClick={() => navigate('/app/rotas/nova')}>
                <Plus className="w-4 h-4" />
                Criar Primeira Rota
              </Button>
            </div>
          </div>
        )}

        {!isLoading && !isError && routes.length > 0 && (
          <div className="space-y-3">
            {routes.map((route) => (
              <div
                key={route.id}
                className="surface-card-interactive p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Link
                      to={`/app/rotas/${route.id}`}
                      className="text-base font-bold uppercase tracking-[-0.02em] hover:underline truncate"
                    >
                      {route.title}
                    </Link>
                    <StatusBadge status={route.status} />
                    {route.isStandard && (
                      <span className="font-mono-tech text-[10px] inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[#c98a1a]/16 text-[#e0a236]">
                        <Star className="w-2.5 h-2.5 fill-current" />
                        ROTA PADRÃO
                      </span>
                    )}
                    {(route.status === 'PUBLISHED' || route.status === 'IN_PROGRESS') &&
                      !route.driver.active && (
                        <span className="font-mono-tech text-[10px] px-2 py-0.5 rounded-[4px] bg-[#c98a1a]/14 text-[#e0a236]">
                          MOTORISTA INATIVO
                        </span>
                      )}
                    {route.returnToBase && (
                      <span className="font-mono-tech text-[10px] px-2 py-0.5 rounded-[4px] bg-[var(--bg-surface-subtle)] text-[var(--fg-muted)]">
                        RETORNO À BASE
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[var(--fg-muted)]">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5" />
                      {formatDateBR(route.routeDate)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5" />
                      {route.driver.name}
                      {route.driver.vehicleInfo ? ` (${route.driver.vehicleInfo})` : ''}
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-mono-tech text-[11px] text-[var(--fg-primary)] tabular-nums">
                      <RouteIcon className="w-3.5 h-3.5 text-[var(--fg-muted)]" />
                      {route.counts.total} parada{route.counts.total === 1 ? '' : 's'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 font-mono-tech text-[11px] text-[var(--fg-muted)] tabular-nums">
                    <span className="surface-pill">
                      DIST: {formatDistance(route.estimatedDistanceMeters)}
                    </span>
                    <span className="surface-pill">
                      TEMPO: {formatDuration(route.estimatedDurationSeconds)}
                    </span>
                    {route.estimatedSavingsMeters !== null && route.estimatedSavingsMeters > 0 && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] bg-[#2f7d4c]/14 text-[#4caf71]">
                        <Sparkles className="w-3 h-3" />
                        ECONOMIA: {formatDistance(route.estimatedSavingsMeters)} (
                        {route.savingsPercent.toFixed(1).replace('.', ',')}%)
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button
                    variant="outline"
                    size="compact"
                    disabled={toggleStandardMutation.isPending}
                    title={
                      route.isStandard
                        ? 'Remover da lista de Rotas Padrão'
                        : 'Marcar como Rota Padrão para reutilização'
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
                    {route.isStandard ? 'Padrão' : 'Tornar Padrão'}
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
                    variant={route.status === 'DRAFT' ? 'primary' : 'outline'}
                    size="compact"
                    onClick={() => navigate(`/app/rotas/${route.id}`)}
                  >
                    {route.status === 'DRAFT'
                      ? 'Planejar / Otimizar'
                      : route.status === 'PUBLISHED' || route.status === 'IN_PROGRESS'
                        ? 'Gerenciar Rota'
                        : 'Ver Detalhes'}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
