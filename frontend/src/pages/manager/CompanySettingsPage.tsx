import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Power } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/ErrorDisplay';
import { Field } from '../../components/ui/Field';
import { LoadingState } from '../../components/ui/LoadingScreen';
import { Modal } from '../../components/ui/Modal';
import { MonoLabel } from '../../components/ui/MonoLabel';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { AUTH_QUERY_KEY, useAuth } from '../../hooks/useAuth';
import { ApiClientError } from '../../services/apiClient';
import { companyService } from '../../services/companyService';
import type { ManagerUser } from '../../types/api';
import { MANAGER_NAV_ITEMS } from './managerNav';

export function CompanySettingsPage() {
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();

  // Form da empresa
  const [companyName, setCompanyName] = useState('');
  const [companyDoc, setCompanyDoc] = useState('');
  const [defaultOriginAddress, setDefaultOriginAddress] = useState('');
  const [defaultProductNotes, setDefaultProductNotes] = useState('');
  const [companyFeedback, setCompanyFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Gestores feedback & modais
  const [managersFeedback, setManagersFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);

  const [editingManager, setEditingManager] = useState<ManagerUser | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const companyQuery = useQuery({
    queryKey: ['company', 'summary'],
    queryFn: () => companyService.getCompanySummary(),
  });

  const managersQuery = useQuery({
    queryKey: ['company', 'managers'],
    queryFn: () => companyService.listManagers(),
  });

  useEffect(() => {
    if (companyQuery.data) {
      setCompanyName(companyQuery.data.name);
      setCompanyDoc(companyQuery.data.document ?? '');
      setDefaultOriginAddress(companyQuery.data.defaultOriginAddress ?? '');
      setDefaultProductNotes(companyQuery.data.defaultProductNotes ?? '');
    }
  }, [companyQuery.data]);

  const updateCompanyMutation = useMutation({
    mutationFn: () =>
      companyService.updateCompany({
        name: companyName,
        document: companyDoc || null,
        defaultOriginAddress: defaultOriginAddress || null,
        defaultProductNotes: defaultProductNotes.trim() || null,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['company', 'summary'] }),
        queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY }),
      ]);
      setCompanyFeedback({
        type: 'success',
        text: 'Dados da empresa e endereço padrão de partida salvos com sucesso.',
      });
    },
    onError: (err) => {
      setCompanyFeedback({
        type: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'Não foi possível salvar os dados da empresa.',
      });
    },
  });

  const createManagerMutation = useMutation({
    mutationFn: () =>
      companyService.createManager({
        name: newName,
        email: newEmail,
        phone: newPhone || undefined,
        password: newPassword,
      }),
    onSuccess: async (res) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['company', 'managers'] }),
        queryClient.invalidateQueries({ queryKey: ['company', 'summary'] }),
      ]);
      setCreateOpen(false);
      setNewName('');
      setNewEmail('');
      setNewPhone('');
      setNewPassword('');
      setCreateError(null);
      setManagersFeedback({
        type: 'success',
        text: `Gestor "${res.manager.name}" cadastrado com sucesso.`,
      });
    },
    onError: (err) => {
      setCreateError(
        err instanceof ApiClientError ? err.message : 'Não foi possível cadastrar o gestor.'
      );
    },
  });

  const editManagerMutation = useMutation({
    mutationFn: (managerId: string) =>
      companyService.updateManager(managerId, {
        name: editName,
        phone: editPhone || null,
        ...(editPassword.trim() ? { password: editPassword } : {}),
      }),
    onSuccess: async (res) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['company', 'managers'] }),
        queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY }),
      ]);
      setEditingManager(null);
      setManagersFeedback({
        type: 'success',
        text: `Dados do gestor "${res.manager.name}" atualizados.`,
      });
    },
    onError: (err) => {
      setEditError(
        err instanceof ApiClientError ? err.message : 'Não foi possível atualizar o gestor.'
      );
    },
  });

  const toggleManagerStatusMutation = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      companyService.updateManager(id, { active }),
    onSuccess: async (res) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['company', 'managers'] }),
        queryClient.invalidateQueries({ queryKey: ['company', 'summary'] }),
      ]);
      setManagersFeedback({
        type: 'success',
        text: res.manager.active
          ? `Gestor "${res.manager.name}" reativado.`
          : `Gestor "${res.manager.name}" desativado.`,
      });
    },
    onError: (err) => {
      setManagersFeedback({
        type: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'Não foi possível alterar o status do gestor.',
      });
    },
  });

  function handleCompanySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCompanyFeedback(null);
    updateCompanyMutation.mutate();
  }

  function openEditManager(manager: ManagerUser) {
    setEditingManager(manager);
    setEditName(manager.name);
    setEditPhone(manager.phone ?? '');
    setEditPassword('');
    setEditError(null);
  }

  const managers = managersQuery.data?.items ?? [];
  const activeManagersCount = managers.filter((m) => m.active).length;

  return (
    <AppShell
      contextLabel={companyQuery.data?.name ?? 'EMPRESA'}
      sectionTag="CONFIGURAÇÕES OPERACIONAIS"
      title="EMPRESA E GESTORES"
      subtitle="Defina o endereço padrão de partida (base/depósito) usado na criação de rotas e gerencie os gestores com acesso à operação."
      navItems={MANAGER_NAV_ITEMS}
    >
      <div className="space-y-9">
        {/* Seção 1: Dados da Empresa e Endereço Base */}
        <section className="surface-panel p-6">
          <div className="pb-2">
            <MonoLabel dotColor="green">BASE OPERACIONAL</MonoLabel>
            <h2 className="mt-1.5 text-xl font-bold uppercase">
              Dados da Empresa e Ponto de Partida
            </h2>
          </div>

          {companyQuery.isLoading || (companyQuery.isError && companyQuery.isFetching) ? (
            <div className="mt-5">
              <LoadingState
                label="CARREGANDO DADOS DA EMPRESA..."
                description="Buscando endereço base e configurações cadastrais."
                compact
              />
            </div>
          ) : companyQuery.isError ? (
            <div className="mt-5">
              <ErrorState
                error={companyQuery.error}
                onRetry={() => companyQuery.refetch()}
                isRetrying={companyQuery.isFetching}
                compact
              />
            </div>
          ) : (
            <form onSubmit={handleCompanySubmit} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Field
                  id="company-name"
                  label="NOME DA EMPRESA *"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                />
                <Field
                  id="company-doc"
                  label="CNPJ / IDENTIFICAÇÃO"
                  value={companyDoc}
                  onChange={(e) => setCompanyDoc(e.target.value)}
                  placeholder="00.000.000/0001-00"
                />
              </div>

              <Field
                id="company-origin"
                label="ENDEREÇO PADRÃO DE PARTIDA (BASE / DEPÓSITO)"
                value={defaultOriginAddress}
                onChange={(e) => setDefaultOriginAddress(e.target.value)}
                placeholder="Ex.: Av. Recanto das Emas, Quadra 201, Lote 12 - Recanto das Emas, Brasília - DF"
                hint="Preenchido automaticamente como ponto de saída ao montar novas rotas e geocodificado ao salvar."
              />

              {companyQuery.data?.defaultOriginAddress && (
                <p className="font-mono-tech text-[11px] text-[var(--fg-muted)] surface-pill inline-block tabular-nums">
                  {companyQuery.data.defaultOriginLat !== null &&
                  companyQuery.data.defaultOriginLng !== null
                    ? `GEOCODIFICAÇÃO DA BASE: OK (${companyQuery.data.defaultOriginLat.toFixed(4)}, ${companyQuery.data.defaultOriginLng.toFixed(4)})`
                    : 'GEOCODIFICAÇÃO DA BASE: PENDENTE — REVISE O ENDEREÇO PARA OTIMIZAÇÃO AUTOMÁTICA'}
                </p>
              )}

              <div>
                <label
                  htmlFor="company-default-product-notes"
                  className="block font-mono-tech text-[11px] text-[var(--fg-muted)] mb-1.5"
                >
                  OBSERVAÇÃO PADRÃO DE PRODUTO (ENTREGAS PADRÃO — OPCIONAL)
                </label>
                <textarea
                  id="company-default-product-notes"
                  rows={2}
                  maxLength={500}
                  value={defaultProductNotes}
                  onChange={(e) => setDefaultProductNotes(e.target.value)}
                  placeholder="Ex.: Malote térmico lacrado — manter na vertical (deixe vazio se preferir omitir por privacidade)"
                  className="w-full px-3.5 py-2.5 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] text-base sm:text-sm text-[var(--fg-primary)] focus:outline-none focus:border-[var(--fg-primary)] resize-y"
                />
                <p className="mt-1 text-xs text-[var(--fg-muted)]">
                  Opcional. Pode ser herdada ao marcar uma entrega como Entrega Padrão, mantendo liberdade para omitir ou alterar por privacidade.
                </p>
              </div>

              {companyFeedback && (
                <div
                  role="status"
                  className={`p-3.5 rounded-[6px] text-sm ${
                    companyFeedback.type === 'success'
                      ? 'bg-[#2f7d4c]/14'
                      : 'bg-[#ff0000]/14 text-[#ff3b30]'
                  }`}
                >
                  {companyFeedback.text}
                </div>
              )}

              <div className="pt-1 flex justify-end">
                <Button type="submit" size="compact" disabled={updateCompanyMutation.isPending}>
                  {updateCompanyMutation.isPending ? 'Salvando...' : 'Salvar Dados da Empresa'}
                </Button>
              </div>
            </form>
          )}
        </section>

        {/* Seção 2: Gestores da Empresa */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <MonoLabel>CONTROLE DE ACESSO DA EMPRESA</MonoLabel>
              <h2 className="mt-1.5 text-xl font-bold uppercase">
                Gestores ({activeManagersCount} ativo(s))
              </h2>
            </div>
            <Button
              size="compact"
              onClick={() => {
                setCreateError(null);
                setCreateOpen(true);
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              Novo Gestor
            </Button>
          </div>

          {managersFeedback && (
            <div
              role="status"
              className={`p-4 rounded-[8px] shadow-[var(--shadow-card)] text-sm flex items-center justify-between gap-3 ${
                managersFeedback.type === 'success'
                  ? 'bg-[#2f7d4c]/14'
                  : 'bg-[#ff0000]/14'
              }`}
            >
              <span>{managersFeedback.text}</span>
              <button
                type="button"
                onClick={() => setManagersFeedback(null)}
                className="font-mono-tech text-[11px] text-[var(--fg-muted)] hover:text-[var(--fg-primary)] cursor-pointer"
              >
                FECHAR
              </button>
            </div>
          )}

          {(managersQuery.isLoading || (managersQuery.isError && managersQuery.isFetching)) && (
            <LoadingState
              label="CARREGANDO GESTORES..."
              description="Consultando usuários gestores ativos na empresa."
              compact
            />
          )}

          {managersQuery.isError && !managersQuery.isFetching && (
            <ErrorState
              error={managersQuery.error}
              onRetry={() => managersQuery.refetch()}
              isRetrying={managersQuery.isFetching}
              compact
            />
          )}

          {!managersQuery.isLoading && !managersQuery.isError && (
            <div className="space-y-3">
              {managers.map((manager) => {
                const isLastActive = manager.active && activeManagersCount <= 1;
                const isCurrentUser = manager.id === currentUser?.id;

                return (
                  <div
                    key={manager.id}
                    className="surface-card-interactive p-4 sm:p-5 grid grid-cols-1 md:grid-cols-12 gap-3 items-center"
                  >
                    <div className="md:col-span-5 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-bold text-base truncate">{manager.name}</p>
                        {isCurrentUser && (
                          <span className="font-mono-tech text-[10px] px-2 py-0.5 rounded-[4px] bg-[var(--bg-surface-subtle)] text-[var(--fg-muted)]">
                            VOCÊ
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--fg-muted)] mt-0.5 truncate">
                        {manager.email}
                      </p>
                    </div>

                    <div className="md:col-span-3 text-xs text-[var(--fg-muted)]">
                      {manager.phone ?? 'Sem telefone informado'}
                    </div>

                    <div className="md:col-span-4 flex flex-wrap items-center md:justify-end gap-2">
                      <StatusBadge status={manager.active ? 'ACTIVE' : 'INACTIVE'} />
                      <Button
                        variant="outline"
                        size="compact"
                        onClick={() => openEditManager(manager)}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Editar
                      </Button>
                      <Button
                        variant={manager.active ? 'danger' : 'outline'}
                        size="compact"
                        disabled={isLastActive || toggleManagerStatusMutation.isPending}
                        title={
                          isLastActive
                            ? 'A empresa precisa manter ao menos um gestor ativo'
                            : undefined
                        }
                        onClick={() => {
                          setManagersFeedback(null);
                          toggleManagerStatusMutation.mutate({
                            id: manager.id,
                            active: !manager.active,
                          });
                        }}
                      >
                        <Power className="w-3.5 h-3.5" />
                        {manager.active ? 'Desativar' : 'Reativar'}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Modal Novo Gestor */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        tag="EQUIPE DE GESTÃO"
        title="NOVO GESTOR AUXILIAR"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setCreateError(null);
            createManagerMutation.mutate();
          }}
          className="space-y-4"
        >
          <Field
            id="new-manager-name"
            label="NOME COMPLETO *"
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Ex.: Mariana Souza"
          />
          <Field
            id="new-manager-email"
            label="E-MAIL DE ACESSO *"
            type="email"
            required
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            placeholder="gestor@empresa.com"
          />
          <Field
            id="new-manager-phone"
            label="TELEFONE (OPCIONAL)"
            value={newPhone}
            onChange={(e) => setNewPhone(e.target.value)}
            placeholder="(61) 99999-0000"
          />
          <Field
            id="new-manager-password"
            label="SENHA DE ACESSO *"
            type="password"
            required
            minLength={6}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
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
            <Button type="submit" size="compact" disabled={createManagerMutation.isPending}>
              {createManagerMutation.isPending ? 'Salvando...' : 'Cadastrar Gestor'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Editar Gestor */}
      <Modal
        open={Boolean(editingManager)}
        onClose={() => setEditingManager(null)}
        tag="EQUIPE DE GESTÃO"
        title="EDITAR GESTOR"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!editingManager) return;
            setEditError(null);
            editManagerMutation.mutate(editingManager.id);
          }}
          className="space-y-4"
        >
          <Field
            id="edit-manager-name"
            label="NOME COMPLETO *"
            required
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
          />
          <Field
            id="edit-manager-phone"
            label="TELEFONE"
            value={editPhone}
            onChange={(e) => setEditPhone(e.target.value)}
          />
          <Field
            id="edit-manager-password"
            label="REDEFINIR SENHA (OPCIONAL)"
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
              onClick={() => setEditingManager(null)}
            >
              Cancelar
            </Button>
            <Button type="submit" size="compact" disabled={editManagerMutation.isPending}>
              {editManagerMutation.isPending ? 'Salvando...' : 'Salvar Alterações'}
            </Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
