import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Pencil, Plus, Power, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/ErrorDisplay';
import { Field } from '../../components/ui/Field';
import { LoadingState } from '../../components/ui/LoadingScreen';
import { Modal } from '../../components/ui/Modal';
import { MonoLabel } from '../../components/ui/MonoLabel';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useAuth } from '../../hooks/useAuth';
import { ApiClientError } from '../../services/apiClient';
import { driverManagementService } from '../../services/driverManagementService';
import type { ActiveRouteWarning, DriverUser } from '../../types/api';
import { MANAGER_NAV_ITEMS } from './managerNav';

type StatusFilter = 'ALL' | 'ACTIVE' | 'INACTIVE';

export function DriversPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [routesWarning, setRoutesWarning] = useState<{
    driverName: string;
    routes: ActiveRouteWarning[];
  } | null>(null);

  // Modal Novo Motorista
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [vehicleInfo, setVehicleInfo] = useState('');
  const [password, setPassword] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);

  // Modal Editar Motorista
  const [editingDriver, setEditingDriver] = useState<DriverUser | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editVehicle, setEditVehicle] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  // Modal Confirmar Desativação/Reativação
  const [statusTarget, setStatusTarget] = useState<DriverUser | null>(null);

  const activeParam =
    statusFilter === 'ALL' ? undefined : statusFilter === 'ACTIVE' ? true : false;

  const { data, isLoading, isError, error, isFetching, refetch } = useQuery({
    queryKey: ['drivers', { active: activeParam, search }],
    queryFn: () =>
      driverManagementService.listDrivers({
        active: activeParam,
        search,
      }),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      driverManagementService.createDriver({
        name,
        email,
        password,
        phone: phone || undefined,
        vehicleInfo: vehicleInfo || undefined,
      }),
    onSuccess: async (res) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['drivers'] }),
        queryClient.invalidateQueries({ queryKey: ['company', 'summary'] }),
      ]);
      setCreateOpen(false);
      resetCreateForm();
      setFeedback({
        type: 'success',
        text: `Motorista "${res.driver.name}" cadastrado com sucesso.`,
      });
    },
    onError: (err) => {
      setCreateError(
        err instanceof ApiClientError ? err.message : 'Não foi possível cadastrar o motorista.'
      );
    },
  });

  const editMutation = useMutation({
    mutationFn: (driverId: string) =>
      driverManagementService.updateDriver(driverId, {
        name: editName,
        phone: editPhone || null,
        vehicleInfo: editVehicle || null,
        ...(editPassword.trim() ? { password: editPassword } : {}),
      }),
    onSuccess: async (res) => {
      await queryClient.invalidateQueries({ queryKey: ['drivers'] });
      setEditingDriver(null);
      setFeedback({
        type: 'success',
        text: `Cadastro do motorista "${res.driver.name}" atualizado.`,
      });
    },
    onError: (err) => {
      setEditError(
        err instanceof ApiClientError ? err.message : 'Não foi possível atualizar o motorista.'
      );
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      driverManagementService.updateDriverStatus(id, active),
    onSuccess: async (res) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['drivers'] }),
        queryClient.invalidateQueries({ queryKey: ['company', 'summary'] }),
      ]);
      setStatusTarget(null);

      if (!res.driver.active && res.activeRoutesWarning.length > 0) {
        setRoutesWarning({
          driverName: res.driver.name,
          routes: res.activeRoutesWarning,
        });
      } else {
        setRoutesWarning(null);
      }

      setFeedback({
        type: 'success',
        text: res.driver.active
          ? `Motorista "${res.driver.name}" reativado e liberado para novas rotas.`
          : `Motorista "${res.driver.name}" desativado. Acesso revogado preservando histórico.`,
      });
    },
    onError: (err) => {
      setStatusTarget(null);
      setFeedback({
        type: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'Não foi possível alterar o status do motorista.',
      });
    },
  });

  function resetCreateForm() {
    setName('');
    setEmail('');
    setPhone('');
    setVehicleInfo('');
    setPassword('');
    setCreateError(null);
  }

  function openEditModal(driver: DriverUser) {
    setEditingDriver(driver);
    setEditName(driver.name);
    setEditPhone(driver.phone ?? '');
    setEditVehicle(driver.vehicleInfo ?? '');
    setEditPassword('');
    setEditError(null);
  }

  function handleCreateSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateError(null);
    createMutation.mutate();
  }

  function handleEditSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingDriver) return;
    setEditError(null);
    editMutation.mutate(editingDriver.id);
  }

  const drivers = data?.items ?? [];

  return (
    <AppShell
      contextLabel={user?.tenantName ?? 'EMPRESA'}
      sectionTag="EQUIPE DE CAMPO"
      title="MOTORISTAS"
      subtitle="Cadastre motoristas da operação, gerencie dados de veículo/contato e desative acessos sem perder o histórico de entregas."
      navItems={MANAGER_NAV_ITEMS}
      actions={
        <Button
          onClick={() => {
            resetCreateForm();
            setCreateOpen(true);
          }}
        >
          <Plus className="w-4 h-4" />
          Novo Motorista
        </Button>
      }
    >
      {routesWarning && (
        <div
          role="alert"
          className="mb-6 p-4 rounded-[8px] shadow-[var(--shadow-card)] bg-[#c98a1a]/14 text-[var(--fg-primary)]"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[#e0a236] shrink-0 mt-0.5" />
              <div>
                <p className="font-mono-tech text-[11px] text-[#e0a236]">
                  ATENÇÃO • ROTAS ATIVAS PENDENTES DE REATRIBUIÇÃO
                </p>
                <p className="mt-1 text-sm">
                  O motorista <strong>{routesWarning.driverName}</strong> foi desativado, mas ainda
                  possui {routesWarning.routes.length} rota(s) liberada(s) ou em andamento.
                  Reatribua ou encerre essas rotas para não travar a operação:
                </p>
                <ul className="mt-2.5 space-y-1.5 text-xs font-mono-tech text-[var(--fg-muted)]">
                  {routesWarning.routes.map((route) => (
                    <li key={route.id} className="flex flex-wrap items-center gap-2">
                      <span>
                        • {route.routeDate} — {route.title} •{' '}
                        {route.status === 'IN_PROGRESS' ? 'EM ANDAMENTO' : 'LIBERADA'}
                      </span>
                      <Link
                        to={`/app/rotas/${route.id}`}
                        className="text-[var(--fg-primary)] underline hover:opacity-80"
                      >
                        GERENCIAR ROTA →
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setRoutesWarning(null)}
              className="font-mono-tech text-[11px] text-[var(--fg-muted)] hover:text-[var(--fg-primary)] cursor-pointer shrink-0"
            >
              FECHAR
            </button>
          </div>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`mb-6 p-4 rounded-[8px] shadow-[var(--shadow-card)] text-sm flex items-center justify-between gap-3 ${
            feedback.type === 'success'
              ? 'bg-[#2f7d4c]/14'
              : 'bg-[#ff0000]/14'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="font-mono-tech text-[11px] text-[var(--fg-muted)] hover:text-[var(--fg-primary)] cursor-pointer"
          >
            FECHAR
          </button>
        </div>
      )}

      {/* Filtros em painel elevado */}
      <section className="surface-panel p-4 mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { key: 'ALL', label: 'TODOS' },
              { key: 'ACTIVE', label: 'ATIVOS' },
              { key: 'INACTIVE', label: 'INATIVOS' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`font-mono-tech text-[11px] h-[34px] px-3.5 rounded-[4px] cursor-pointer transition-colors ${
                statusFilter === tab.key
                  ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] font-semibold'
                  : 'bg-[var(--bg-surface-subtle)] text-[var(--fg-muted)] hover:text-[var(--fg-primary)] hover:bg-[var(--bg-surface-elevated)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-[var(--fg-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar nome, e-mail ou veículo..."
            className="w-full h-[40px] pl-9 pr-3 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] text-sm text-[var(--fg-primary)] focus:outline-none focus:border-[var(--fg-primary)]"
          />
        </div>
      </section>

      {(isLoading || (isError && isFetching)) && (
        <LoadingState
          label="CARREGANDO MOTORISTAS..."
          description="Buscando equipe de motoristas e status de acesso."
        />
      )}

      {isError && !isFetching && (
        <ErrorState error={error} onRetry={() => refetch()} isRetrying={isFetching} />
      )}

      {!isLoading && !isError && drivers.length === 0 && (
        <div className="surface-panel p-8 text-center">
          <p className="font-bold text-base">Nenhum motorista encontrado</p>
          <p className="mt-1.5 text-sm text-[var(--fg-muted)]">
            Cadastre motoristas ativos para atribuir entregas e rotas.
          </p>
        </div>
      )}

      {!isLoading && !isError && drivers.length > 0 && (
        <div className="space-y-3">
          {drivers.map((driver) => (
            <div
              key={driver.id}
              className="surface-card-interactive p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center"
            >
              <div className="lg:col-span-4 min-w-0">
                <p className="font-bold text-base truncate">{driver.name}</p>
                <p className="text-xs text-[var(--fg-muted)] mt-0.5 truncate">{driver.email}</p>
              </div>

              <div className="lg:col-span-3 min-w-0 surface-inset p-3">
                <MonoLabel className="mb-1 text-[10px]">CONTATO / VEÍCULO</MonoLabel>
                <p className="text-xs text-[var(--fg-primary)] truncate">
                  {driver.vehicleInfo ?? 'Veículo não informado'}
                </p>
                <p className="text-xs text-[var(--fg-muted)] mt-0.5">
                  {driver.phone ?? 'Sem telefone'}
                </p>
              </div>

              <div className="lg:col-span-2 font-mono-tech text-[11px] text-[var(--fg-muted)] tabular-nums">
                {driver.counts ? (
                  <span className="surface-pill inline-block">
                    <span
                      className={
                        driver.counts.activeRoutes > 0 ? 'text-[#e0a236]' : undefined
                      }
                    >
                      {driver.counts.activeRoutes} ATIVA(S)
                    </span>{' '}
                    • {driver.counts.totalRoutes} TOTAL
                  </span>
                ) : (
                  '—'
                )}
              </div>

              <div className="lg:col-span-3 flex flex-wrap items-center lg:justify-end gap-2">
                <StatusBadge status={driver.active ? 'ACTIVE' : 'INACTIVE'} />
                <Button
                  variant="outline"
                  size="compact"
                  onClick={() => openEditModal(driver)}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Editar
                </Button>
                <Button
                  variant={driver.active ? 'danger' : 'outline'}
                  size="compact"
                  onClick={() => setStatusTarget(driver)}
                >
                  <Power className="w-3.5 h-3.5" />
                  {driver.active ? 'Desativar' : 'Reativar'}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Novo Motorista */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        tag="CADASTRO DE MOTORISTA"
        title="NOVO MOTORISTA"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <Field
            id="driver-name"
            label="NOME COMPLETO *"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Carlos Henrique"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field
              id="driver-email"
              label="E-MAIL DE ACESSO *"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="motorista@empresa.com"
            />
            <Field
              id="driver-phone"
              label="TELEFONE / WHATSAPP"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="(61) 99999-0000"
            />
          </div>
          <Field
            id="driver-vehicle"
            label="VEÍCULO E PLACA (OPCIONAL)"
            value={vehicleInfo}
            onChange={(e) => setVehicleInfo(e.target.value)}
            placeholder="Ex.: Fiat Fiorino Branca • JHG-4D21"
          />
          <Field
            id="driver-password"
            label="SENHA DE ACESSO *"
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Mínimo 6 caracteres"
          />

          {createError && (
            <div
              role="alert"
              className="p-3 rounded-[6px] bg-[#ff0000]/12 text-sm text-[#ff3b30]"
            >
              {createError}
            </div>
          )}

          <div className="pt-2 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="compact"
              onClick={() => setCreateOpen(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" size="compact" disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Cadastrando...' : 'Cadastrar Motorista'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Editar Motorista */}
      <Modal
        open={Boolean(editingDriver)}
        onClose={() => setEditingDriver(null)}
        tag="CADASTRO DE MOTORISTA"
        title="EDITAR MOTORISTA"
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          <Field
            id="edit-driver-name"
            label="NOME COMPLETO *"
            required
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
          />
          <Field
            id="edit-driver-phone"
            label="TELEFONE / WHATSAPP"
            value={editPhone}
            onChange={(e) => setEditPhone(e.target.value)}
          />
          <Field
            id="edit-driver-vehicle"
            label="VEÍCULO E PLACA"
            value={editVehicle}
            onChange={(e) => setEditVehicle(e.target.value)}
          />
          <Field
            id="edit-driver-password"
            label="NOVA SENHA (OPCIONAL)"
            type="password"
            minLength={6}
            value={editPassword}
            onChange={(e) => setEditPassword(e.target.value)}
            placeholder="Deixe em branco para manter a senha atual"
          />

          {editError && (
            <div
              role="alert"
              className="p-3 rounded-[6px] bg-[#ff0000]/12 text-sm text-[#ff3b30]"
            >
              {editError}
            </div>
          )}

          <div className="pt-2 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="compact"
              onClick={() => setEditingDriver(null)}
            >
              Cancelar
            </Button>
            <Button type="submit" size="compact" disabled={editMutation.isPending}>
              {editMutation.isPending ? 'Salvando...' : 'Salvar Alterações'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Confirmar Desativação / Reativação */}
      <Modal
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        tag="ACESSO DO MOTORISTA"
        title={statusTarget?.active ? 'DESATIVAR MOTORISTA' : 'REATIVAR MOTORISTA'}
      >
        {statusTarget && (
          <div className="space-y-4">
            <p className="text-sm text-[var(--fg-muted)] leading-[1.5]">
              {statusTarget.active ? (
                <>
                  Ao desativar <strong className="text-[var(--fg-primary)]">{statusTarget.name}</strong>,
                  seu acesso será revogado imediatamente e ele deixará de aparecer para novas rotas.
                  Todo o histórico de rotas e entregas anteriores será preservado.
                </>
              ) : (
                <>
                  Ao reativar <strong className="text-[var(--fg-primary)]">{statusTarget.name}</strong>,
                  ele voltará a ter acesso pelo celular e poderá receber novas rotas.
                </>
              )}
            </p>

            {statusTarget.active && (statusTarget.counts?.activeRoutes ?? 0) > 0 && (
              <div className="p-3.5 rounded-[6px] bg-[#c98a1a]/14 text-xs text-[var(--fg-primary)]">
                Este motorista possui{' '}
                <strong>{statusTarget.counts?.activeRoutes} rota(s) ativa(s)</strong> no momento.
                Após desativar, reatribua ou encerre essas rotas.
              </div>
            )}

            <div className="pt-2 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="compact"
                onClick={() => setStatusTarget(null)}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant={statusTarget.active ? 'danger' : 'primary'}
                size="compact"
                disabled={statusMutation.isPending}
                onClick={() =>
                  statusMutation.mutate({
                    id: statusTarget.id,
                    active: !statusTarget.active,
                  })
                }
              >
                {statusMutation.isPending
                  ? 'Processando...'
                  : statusTarget.active
                    ? 'Confirmar Desativação'
                    : 'Confirmar Reativação'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
