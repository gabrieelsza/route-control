import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Power, Search } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/ErrorDisplay';
import { Field } from '../../components/ui/Field';
import { LoadingState } from '../../components/ui/LoadingScreen';
import { Modal } from '../../components/ui/Modal';
import { MonoLabel } from '../../components/ui/MonoLabel';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { adminService } from '../../services/adminService';
import { ApiClientError } from '../../services/apiClient';
import type { TenantSummaryItem } from '../../types/api';

type StatusFilter = 'ALL' | 'ACTIVE' | 'SUSPENDED';

export function TenantsPage() {
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Modal Criar Empresa + Gestor Inicial
  const [createOpen, setCreateOpen] = useState(false);
  const [companyName, setCompanyName] = useState('');
  const [companyDoc, setCompanyDoc] = useState('');
  const [companyAddress, setCompanyAddress] = useState('');
  const [managerName, setManagerName] = useState('');
  const [managerEmail, setManagerEmail] = useState('');
  const [managerPhone, setManagerPhone] = useState('');
  const [managerPassword, setManagerPassword] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);

  // Modal Editar Empresa
  const [editingTenant, setEditingTenant] = useState<TenantSummaryItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editDoc, setEditDoc] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  // Modal Confirmar Suspensão / Reativação
  const [statusTarget, setStatusTarget] = useState<TenantSummaryItem | null>(null);

  const { data, isLoading, isError, error, isFetching, refetch } = useQuery({
    queryKey: ['platform', 'tenants'],
    queryFn: () => adminService.listTenants(),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      adminService.createTenant({
        name: companyName,
        document: companyDoc || undefined,
        defaultOriginAddress: companyAddress || undefined,
        manager: {
          name: managerName,
          email: managerEmail,
          password: managerPassword,
          phone: managerPhone || undefined,
        },
      }),
    onSuccess: async (res) => {
      await queryClient.invalidateQueries({ queryKey: ['platform', 'tenants'] });
      setCreateOpen(false);
      resetCreateForm();
      setFeedback({
        type: 'success',
        text: `Empresa "${res.tenant.name}" cadastrada com gestor inicial (${res.manager.email}).`,
      });
    },
    onError: (err) => {
      setCreateError(
        err instanceof ApiClientError ? err.message : 'Não foi possível cadastrar a empresa.'
      );
    },
  });

  const editMutation = useMutation({
    mutationFn: (tenantId: string) =>
      adminService.updateTenant(tenantId, {
        name: editName,
        document: editDoc || null,
        defaultOriginAddress: editAddress || null,
      }),
    onSuccess: async (res) => {
      await queryClient.invalidateQueries({ queryKey: ['platform', 'tenants'] });
      setEditingTenant(null);
      setFeedback({
        type: 'success',
        text: `Dados da empresa "${res.tenant.name}" atualizados com sucesso.`,
      });
    },
    onError: (err) => {
      setEditError(
        err instanceof ApiClientError ? err.message : 'Não foi possível atualizar a empresa.'
      );
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'ACTIVE' | 'SUSPENDED' }) =>
      adminService.updateTenantStatus(id, status),
    onSuccess: async (res) => {
      await queryClient.invalidateQueries({ queryKey: ['platform', 'tenants'] });
      const actionLabel = res.tenant.status === 'SUSPENDED' ? 'suspensa' : 'reativada';
      setStatusTarget(null);
      setFeedback({
        type: 'success',
        text: `Empresa "${res.tenant.name}" foi ${actionLabel}.`,
      });
    },
    onError: (err) => {
      setStatusTarget(null);
      setFeedback({
        type: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'Não foi possível alterar o status da empresa.',
      });
    },
  });

  function resetCreateForm() {
    setCompanyName('');
    setCompanyDoc('');
    setCompanyAddress('');
    setManagerName('');
    setManagerEmail('');
    setManagerPhone('');
    setManagerPassword('');
    setCreateError(null);
  }

  function openEditModal(tenant: TenantSummaryItem) {
    setEditingTenant(tenant);
    setEditName(tenant.name);
    setEditDoc(tenant.document ?? '');
    setEditAddress(tenant.defaultOriginAddress ?? '');
    setEditError(null);
  }

  function handleCreateSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateError(null);
    createMutation.mutate();
  }

  function handleEditSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingTenant) return;
    setEditError(null);
    editMutation.mutate(editingTenant.id);
  }

  const allTenants = data?.items ?? [];
  const filteredTenants = allTenants.filter((tenant) => {
    if (statusFilter !== 'ALL' && tenant.status !== statusFilter) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      tenant.name.toLowerCase().includes(q) ||
      (tenant.document?.toLowerCase().includes(q) ?? false) ||
      tenant.managers.some(
        (m) => m.name.toLowerCase().includes(q) || m.email.toLowerCase().includes(q)
      )
    );
  });

  const activeCount = allTenants.filter((t) => t.status === 'ACTIVE').length;
  const suspendedCount = allTenants.filter((t) => t.status === 'SUSPENDED').length;

  return (
    <AppShell
      contextLabel="OPERAÇÕES"
      sectionTag="GOVERNANÇA • EMPRESAS"
      title="EMPRESAS CLIENTES"
      subtitle="Cadastre novas empresas com seu gestor inicial, atualize informações cadastrais e gerencie o status de acesso com isolamento total de dados."
      actions={
        <Button
          onClick={() => {
            resetCreateForm();
            setCreateOpen(true);
          }}
        >
          <Plus className="w-4 h-4" />
          Nova Empresa
        </Button>
      }
    >
      {feedback && (
        <div
          role="status"
          className={`mb-6 p-4 rounded-[8px] shadow-[var(--shadow-card)] text-sm flex items-center justify-between gap-3 ${
            feedback.type === 'success'
              ? 'bg-[#2f7d4c]/14 text-[var(--fg-primary)]'
              : 'bg-[#ff0000]/14 text-[var(--fg-primary)]'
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

      {/* Barra de filtros e contadores */}
      <section className="surface-panel p-4 mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { key: 'ALL', label: `TODAS (${allTenants.length})` },
              { key: 'ACTIVE', label: `ATIVAS (${activeCount})` },
              { key: 'SUSPENDED', label: `SUSPENSAS (${suspendedCount})` },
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
            placeholder="Buscar empresa, CNPJ ou gestor..."
            className="w-full h-[40px] pl-9 pr-3 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] text-sm text-[var(--fg-primary)] focus:outline-none focus:border-[var(--fg-primary)]"
          />
        </div>
      </section>

      {(isLoading || (isError && isFetching)) && (
        <LoadingState
          label="CARREGANDO EMPRESAS..."
          description="Consultando empresas cadastradas e seus gestores."
        />
      )}

      {isError && !isFetching && (
        <ErrorState error={error} onRetry={() => refetch()} isRetrying={isFetching} />
      )}

      {!isLoading && !isError && filteredTenants.length === 0 && (
        <div className="surface-panel p-8 text-center">
          <p className="font-bold text-base">Nenhuma empresa encontrada</p>
          <p className="mt-1.5 text-sm text-[var(--fg-muted)]">
            Ajuste os filtros ou cadastre uma nova empresa cliente.
          </p>
        </div>
      )}

      {!isLoading && !isError && filteredTenants.length > 0 && (
        <div className="space-y-3">
          {filteredTenants.map((tenant) => (
            <div
              key={tenant.id}
              className="surface-card-interactive p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center"
            >
              <div className="lg:col-span-4 min-w-0">
                <p className="font-bold text-base truncate">{tenant.name}</p>
                <p className="text-xs text-[var(--fg-muted)] mt-0.5">
                  {tenant.document ?? 'Documento não informado'}
                </p>
                {tenant.defaultOriginAddress && (
                  <p className="text-xs text-[var(--fg-muted)] mt-1 truncate">
                    Base: {tenant.defaultOriginAddress}
                  </p>
                )}
              </div>

              <div className="lg:col-span-3 min-w-0 surface-inset p-3">
                <MonoLabel className="mb-1 text-[10px]">GESTOR(ES)</MonoLabel>
                {tenant.managers.length === 0 ? (
                  <p className="text-xs text-[var(--fg-muted)]">Nenhum gestor</p>
                ) : (
                  <div className="space-y-0.5">
                    {tenant.managers.slice(0, 2).map((m) => (
                      <p key={m.id} className="text-xs text-[var(--fg-muted)] truncate">
                        <span className="text-[var(--fg-primary)]">{m.name}</span> • {m.email}
                      </p>
                    ))}
                    {tenant.managers.length > 2 && (
                      <p className="font-mono-tech text-[10px] text-[var(--fg-muted)]">
                        +{tenant.managers.length - 2} GESTOR(ES)
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="lg:col-span-2 font-mono-tech text-[11px] text-[var(--fg-muted)] tabular-nums">
                <span className="surface-pill inline-block">
                  {tenant.counts.users} USUÁRIOS • {tenant.counts.routes} ROTAS
                </span>
              </div>

              <div className="lg:col-span-3 flex flex-wrap items-center lg:justify-end gap-2">
                <StatusBadge
                  status={tenant.status === 'ACTIVE' ? 'ACTIVE_COMPANY' : tenant.status}
                />
                <Button
                  variant="outline"
                  size="compact"
                  onClick={() => openEditModal(tenant)}
                  aria-label={`Editar ${tenant.name}`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Editar
                </Button>
                <Button
                  variant={tenant.status === 'ACTIVE' ? 'danger' : 'outline'}
                  size="compact"
                  onClick={() => setStatusTarget(tenant)}
                >
                  <Power className="w-3.5 h-3.5" />
                  {tenant.status === 'ACTIVE' ? 'Suspender' : 'Reativar'}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Criar Empresa + Gestor Inicial */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        tag="ONBOARDING DE CLIENTE"
        title="NOVA EMPRESA E GESTOR INICIAL"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-5">
          <div className="surface-inset p-4 space-y-3">
            <MonoLabel>DADOS DA EMPRESA</MonoLabel>
            <Field
              id="create-company-name"
              label="NOME DA EMPRESA *"
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Ex.: Planalto Logística DF"
            />
            <Field
              id="create-company-doc"
              label="CNPJ / IDENTIFICAÇÃO (OPCIONAL)"
              value={companyDoc}
              onChange={(e) => setCompanyDoc(e.target.value)}
              placeholder="00.000.000/0001-00"
            />
            <Field
              id="create-company-address"
              label="ENDEREÇO PADRÃO DE PARTIDA (OPCIONAL)"
              value={companyAddress}
              onChange={(e) => setCompanyAddress(e.target.value)}
              placeholder="Quadra/Rua, lote, região - Brasília/DF"
            />
          </div>

          <div className="surface-inset p-4 space-y-3">
            <MonoLabel dotColor="green">GESTOR INICIAL DA EMPRESA</MonoLabel>
            <Field
              id="create-manager-name"
              label="NOME DO GESTOR *"
              required
              value={managerName}
              onChange={(e) => setManagerName(e.target.value)}
              placeholder="Nome completo"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field
                id="create-manager-email"
                label="E-MAIL DE ACESSO *"
                type="email"
                required
                value={managerEmail}
                onChange={(e) => setManagerEmail(e.target.value)}
                placeholder="gestor@empresa.com"
              />
              <Field
                id="create-manager-phone"
                label="TELEFONE (OPCIONAL)"
                value={managerPhone}
                onChange={(e) => setManagerPhone(e.target.value)}
                placeholder="(61) 99999-0000"
              />
            </div>
            <Field
              id="create-manager-password"
              label="SENHA INICIAL *"
              type="password"
              required
              minLength={6}
              value={managerPassword}
              onChange={(e) => setManagerPassword(e.target.value)}
              placeholder="Mínimo 6 caracteres"
            />
          </div>

          {createError && (
            <div
              role="alert"
              className="p-3 rounded-[6px] bg-[#ff0000]/12 text-sm text-[#ff3b30]"
            >
              {createError}
            </div>
          )}

          <div className="pt-1 flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="compact"
              onClick={() => setCreateOpen(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" size="compact" disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Cadastrando...' : 'Criar Empresa'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Editar Empresa */}
      <Modal
        open={Boolean(editingTenant)}
        onClose={() => setEditingTenant(null)}
        tag="DADOS CADASTRAIS"
        title="EDITAR EMPRESA"
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          <Field
            id="edit-company-name"
            label="NOME DA EMPRESA *"
            required
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
          />
          <Field
            id="edit-company-doc"
            label="CNPJ / IDENTIFICAÇÃO"
            value={editDoc}
            onChange={(e) => setEditDoc(e.target.value)}
          />
          <Field
            id="edit-company-address"
            label="ENDEREÇO PADRÃO DE PARTIDA"
            value={editAddress}
            onChange={(e) => setEditAddress(e.target.value)}
          />

          {editError && (
            <div
              role="alert"
              className="p-3 rounded-[6px] bg-[#ff0000]/12 text-sm text-[#ff3b30]"
            >
              {editError}
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="compact"
              onClick={() => setEditingTenant(null)}
            >
              Cancelar
            </Button>
            <Button type="submit" size="compact" disabled={editMutation.isPending}>
              {editMutation.isPending ? 'Salvando...' : 'Salvar Alterações'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Confirmar Suspensão / Reativação */}
      <Modal
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        tag="CONTROLE DE ACESSO"
        title={
          statusTarget?.status === 'ACTIVE' ? 'SUSPENDER EMPRESA' : 'REATIVAR EMPRESA'
        }
      >
        {statusTarget && (
          <div className="space-y-4">
            <p className="text-sm text-[var(--fg-muted)] leading-[1.5]">
              {statusTarget.status === 'ACTIVE' ? (
                <>
                  Ao suspender <strong className="text-[var(--fg-primary)]">{statusTarget.name}</strong>,
                  todos os gestores e motoristas vinculados perderão acesso imediatamente. Todos os
                  registros históricos serão preservados.
                </>
              ) : (
                <>
                  Ao reativar <strong className="text-[var(--fg-primary)]">{statusTarget.name}</strong>,
                  os usuários previamente ativos voltarão a acessar normalmente a plataforma.
                </>
              )}
            </p>

            <div className="pt-2 flex items-center justify-end gap-2">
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
                variant={statusTarget.status === 'ACTIVE' ? 'danger' : 'primary'}
                size="compact"
                disabled={statusMutation.isPending}
                onClick={() =>
                  statusMutation.mutate({
                    id: statusTarget.id,
                    status: statusTarget.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
                  })
                }
              >
                {statusMutation.isPending
                  ? 'Processando...'
                  : statusTarget.status === 'ACTIVE'
                    ? 'Confirmar Suspensão'
                    : 'Confirmar Reativação'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
