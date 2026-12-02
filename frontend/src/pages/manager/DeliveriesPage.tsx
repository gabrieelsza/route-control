import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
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
import { deliveryService } from '../../services/deliveryService';
import type { DeliveryItem, DeliveryStatus } from '../../types/api';
import { MANAGER_NAV_ITEMS } from './managerNav';

type StatusTab = 'ALL' | DeliveryStatus;

const FAILURE_REASON_LABELS: Record<string, string> = {
  RECIPIENT_ABSENT: 'Destinatário ausente',
  ADDRESS_NOT_FOUND: 'Endereço não encontrado',
  REFUSED: 'Recusa no recebimento',
  ESTABLISHMENT_CLOSED: 'Estabelecimento fechado',
  OTHER: 'Outro motivo',
};

function formatDateBr(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('pt-BR');
}

export function DeliveriesPage() {
  const queryClient = useQueryClient();
  const { user, tenant } = useAuth();

  // Filtros RF-007
  const [statusTab, setStatusTab] = useState<StatusTab>('ALL');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [availableOnly, setAvailableOnly] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);

  // Modal Nova Entrega (RF-005 / RN-004 v1.1)
  const [createOpen, setCreateOpen] = useState(false);
  const [recipientName, setRecipientName] = useState('');
  const [addressText, setAddressText] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [orderCode, setOrderCode] = useState('');
  const [isStandard, setIsStandard] = useState(false);
  const [productNotes, setProductNotes] = useState('');
  const [notes, setNotes] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);

  // Modal Editar Entrega
  const [editingDelivery, setEditingDelivery] = useState<DeliveryItem | null>(null);
  const [editRecipientName, setEditRecipientName] = useState('');
  const [editAddressText, setEditAddressText] = useState('');
  const [editRecipientPhone, setEditRecipientPhone] = useState('');
  const [editOrderCode, setEditOrderCode] = useState('');
  const [editIsStandard, setEditIsStandard] = useState(false);
  const [editProductNotes, setEditProductNotes] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  // Modal Cancelar / Excluir
  const [deleteTarget, setDeleteTarget] = useState<DeliveryItem | null>(null);

  const statusParam = statusTab === 'ALL' ? undefined : statusTab;

  const { data, isLoading, isError, error, isFetching, refetch } = useQuery({
    queryKey: ['deliveries', { status: statusParam, search, dateFrom, dateTo, availableOnly }],
    queryFn: () =>
      deliveryService.listDeliveries({
        status: statusParam,
        search,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        availableOnly: availableOnly || undefined,
      }),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      deliveryService.createDelivery({
        recipientName,
        addressText,
        recipientPhone: recipientPhone || undefined,
        orderCode: orderCode || undefined,
        isStandard,
        productNotes: productNotes.trim() || null,
        notes: notes || undefined,
      }),
    onSuccess: async (res) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['deliveries'] }),
        queryClient.invalidateQueries({ queryKey: ['company', 'summary'] }),
      ]);
      setCreateOpen(false);
      resetCreateForm();

      if (res.geocode?.warning) {
        setFeedback({
          type: 'warning',
          text: `Entrega para "${res.delivery.recipientName}" cadastrada. ${res.geocode.warning}`,
        });
      } else {
        setFeedback({
          type: 'success',
          text: `Entrega para "${res.delivery.recipientName}" cadastrada e geocodificada com sucesso.`,
        });
      }
    },
    onError: (err) => {
      setCreateError(
        err instanceof ApiClientError ? err.message : 'Não foi possível cadastrar a entrega.'
      );
    },
  });

  const editMutation = useMutation({
    mutationFn: (id: string) =>
      deliveryService.updateDelivery(id, {
        recipientName: editRecipientName,
        addressText: editAddressText,
        recipientPhone: editRecipientPhone || null,
        orderCode: editOrderCode || null,
        isStandard: editIsStandard,
        productNotes: editProductNotes.trim() || null,
        notes: editNotes || null,
      }),
    onSuccess: async (res) => {
      await queryClient.invalidateQueries({ queryKey: ['deliveries'] });
      setEditingDelivery(null);
      if (res.geocode?.warning) {
        setFeedback({
          type: 'warning',
          text: `Entrega atualizada. ${res.geocode.warning}`,
        });
      } else {
        setFeedback({
          type: 'success',
          text: `Entrega para "${res.delivery.recipientName}" atualizada com sucesso.`,
        });
      }
    },
    onError: (err) => {
      setEditError(
        err instanceof ApiClientError ? err.message : 'Não foi possível atualizar a entrega.'
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deliveryService.deleteDelivery(id),
    onSuccess: async (res) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['deliveries'] }),
        queryClient.invalidateQueries({ queryKey: ['company', 'summary'] }),
      ]);
      setDeleteTarget(null);
      setFeedback({
        type: 'success',
        text:
          res.action === 'CANCELLED'
            ? 'Entrega marcada como cancelada preservando o histórico de tentativas.'
            : 'Entrega removida com sucesso.',
      });
    },
    onError: (err) => {
      setDeleteTarget(null);
      setFeedback({
        type: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'Não foi possível cancelar ou excluir a entrega.',
      });
    },
  });

  const reopenMutation = useMutation({
    mutationFn: (id: string) => deliveryService.reopenDelivery(id),
    onSuccess: async (res) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['deliveries'] }),
        queryClient.invalidateQueries({ queryKey: ['company', 'summary'] }),
      ]);
      setFeedback({
        type: 'success',
        text: `Entrega para "${res.delivery.recipientName}" reaberta como Pendente para reagendamento (histórico anterior preservado).`,
      });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'Não foi possível reabrir a entrega para reagendamento.',
      });
    },
  });

  function resetCreateForm() {
    setRecipientName('');
    setAddressText('');
    setRecipientPhone('');
    setOrderCode('');
    setIsStandard(false);
    setProductNotes('');
    setNotes('');
    setCreateError(null);
  }

  function openEditModal(item: DeliveryItem) {
    setEditingDelivery(item);
    setEditRecipientName(item.recipientName);
    setEditAddressText(item.addressText);
    setEditRecipientPhone(item.recipientPhone ?? '');
    setEditOrderCode(item.orderCode ?? '');
    setEditIsStandard(Boolean(item.isStandard));
    setEditProductNotes(item.productNotes ?? '');
    setEditNotes(item.notes ?? '');
    setEditError(null);
  }

  function handleCreateSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateError(null);
    createMutation.mutate();
  }

  function handleEditSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingDelivery) return;
    setEditError(null);
    editMutation.mutate(editingDelivery.id);
  }

  function clearFilters() {
    setStatusTab('ALL');
    setSearch('');
    setDateFrom('');
    setDateTo('');
    setAvailableOnly(false);
  }

  const deliveries = data?.items ?? [];
  const counts = data?.counts;
  const hasActiveFilters =
    statusTab !== 'ALL' || Boolean(search.trim()) || Boolean(dateFrom) || Boolean(dateTo) || availableOnly;

  const tabs: Array<{ key: StatusTab; label: string; count?: number }> = [
    { key: 'ALL', label: 'TODAS', count: counts?.all },
    { key: 'PENDING', label: 'PENDENTES', count: counts?.PENDING },
    { key: 'IN_ROUTE', label: 'EM ROTA', count: counts?.IN_ROUTE },
    { key: 'COMPLETED', label: 'CONCLUÍDAS', count: counts?.COMPLETED },
    { key: 'FAILED', label: 'NÃO REALIZADAS', count: counts?.FAILED },
    { key: 'CANCELLED', label: 'CANCELADAS', count: counts?.CANCELLED },
  ];

  return (
    <AppShell
      contextLabel={user?.tenantName ?? 'EMPRESA'}
      sectionTag="CARTEIRA DE ENTREGAS"
      title="ENTREGAS"
      subtitle="Cadastre entregas manualmente ou importe planilhas com pré-validação de endereço. Filtre pendências, acompanhe rotas vinculadas e reagende falhas."
      navItems={MANAGER_NAV_ITEMS}
      actions={
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/app/entregas/importar"
            className="font-mono-tech inline-flex items-center justify-center gap-2 rounded-[4px] h-[50px] px-5 text-[11px] bg-[var(--bg-surface)] shadow-[var(--shadow-card)] border border-[var(--border-subtle)] text-[var(--fg-primary)] hover:bg-[var(--bg-surface-elevated)] transition-colors"
          >
            <Upload className="w-4 h-4" />
            Importar Planilha
          </Link>
          <Button
            onClick={() => {
              resetCreateForm();
              setCreateOpen(true);
            }}
          >
            <Plus className="w-4 h-4" />
            Nova Entrega
          </Button>
        </div>
      }
    >
      {feedback && (
        <div
          role="status"
          className={`mb-6 p-4 rounded-[8px] shadow-[var(--shadow-card)] text-sm flex items-center justify-between gap-3 ${
            feedback.type === 'success'
              ? 'bg-[#2f7d4c]/14 text-[var(--fg-primary)]'
              : feedback.type === 'warning'
                ? 'bg-[#c98a1a]/14 text-[var(--fg-primary)]'
                : 'bg-[#ff0000]/14 text-[var(--fg-primary)]'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="font-mono-tech text-[11px] text-[var(--fg-muted)] hover:text-[var(--fg-primary)] cursor-pointer shrink-0"
          >
            FECHAR
          </button>
        </div>
      )}

      {/* Barra de Status e Filtros Combinados em painel elevado (RF-007) */}
      <section className="surface-panel p-4 mb-6 space-y-3.5">
        <div className="flex flex-wrap items-center gap-2">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusTab(tab.key)}
              className={`font-mono-tech text-[11px] h-[34px] px-3 rounded-[4px] cursor-pointer transition-colors tabular-nums ${
                statusTab === tab.key
                  ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] font-semibold'
                  : 'bg-[var(--bg-surface-subtle)] text-[var(--fg-muted)] hover:text-[var(--fg-primary)] hover:bg-[var(--bg-surface-elevated)]'
              }`}
            >
              {tab.label}
              {tab.count !== undefined ? ` (${tab.count})` : ''}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-[var(--fg-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar destinatário, endereço, pedido ou telefone..."
              className="w-full h-[40px] pl-9 pr-3 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] text-sm text-[var(--fg-primary)] focus:outline-none focus:border-[var(--fg-primary)]"
            />
          </div>

          <div className="md:col-span-2">
            <input
              type="date"
              aria-label="Data inicial"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full h-[40px] px-3 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] text-xs font-mono-tech text-[var(--fg-primary)] focus:outline-none focus:border-[var(--fg-primary)]"
            />
          </div>

          <div className="md:col-span-2">
            <input
              type="date"
              aria-label="Data final"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full h-[40px] px-3 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] text-xs font-mono-tech text-[var(--fg-primary)] focus:outline-none focus:border-[var(--fg-primary)]"
            />
          </div>

          <div className="md:col-span-3 flex items-center justify-between md:justify-end gap-2">
            <label className="inline-flex items-center gap-2 text-xs text-[var(--fg-muted)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={availableOnly}
                onChange={(e) => setAvailableOnly(e.target.checked)}
                className="accent-[#f9f4eb] w-4 h-4 rounded-[4px]"
              />
              <span>Livres p/ rota</span>
            </label>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="font-mono-tech text-[11px] text-[var(--fg-muted)] hover:text-[var(--fg-primary)] underline cursor-pointer"
              >
                LIMPAR
              </button>
            )}
          </div>
        </div>
      </section>

      {(isLoading || (isError && isFetching)) && (
        <LoadingState
          label="CARREGANDO ENTREGAS..."
          description="Buscando carteira de entregas e status operacionais."
        />
      )}

      {isError && !isFetching && (
        <ErrorState error={error} onRetry={() => refetch()} isRetrying={isFetching} />
      )}

      {!isLoading && !isError && deliveries.length === 0 && (
        <div className="surface-panel p-8 text-center">
          <p className="font-bold text-base">Nenhuma entrega encontrada</p>
          <p className="mt-1.5 text-sm text-[var(--fg-muted)]">
            {hasActiveFilters
              ? 'Ajuste os filtros aplicados ou limpe a busca para visualizar todas as entregas.'
              : 'Cadastre uma nova entrega manualmente ou importe uma planilha CSV/XLSX.'}
          </p>
        </div>
      )}

      {!isLoading && !isError && deliveries.length > 0 && (
        <div className="space-y-3">
          {deliveries.map((item) => {
            const isLocked = item.status === 'COMPLETED' || item.status === 'CANCELLED';
            const canDelete = !isLocked && item.currentRouteId === null && item.status !== 'IN_ROUTE';
            const canReopen = item.status === 'FAILED' && item.currentRouteId === null;

            return (
              <div
                key={item.id}
                className="surface-card-interactive p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start lg:items-center"
              >
                {/* Destinatário e Endereço */}
                <div className="lg:col-span-5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-bold text-base truncate">{item.recipientName}</p>
                    {item.orderCode && (
                      <span className="font-mono-tech text-[10px] px-2 py-0.5 rounded-[4px] bg-[var(--bg-surface-subtle)] text-[var(--fg-muted)]">
                        {item.orderCode}
                      </span>
                    )}
                    {item.isStandard && (
                      <span className="font-mono-tech text-[10px] px-2 py-0.5 rounded-[4px] bg-[var(--bg-surface-subtle)] text-[var(--fg-primary)]">
                        ENTREGA PADRÃO
                      </span>
                    )}
                    <span
                      className={`font-mono-tech inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-[4px] ${
                        item.geocoded
                          ? 'bg-[#2f7d4c]/14 text-[#4caf71]'
                          : 'bg-[#c98a1a]/14 text-[#e0a236]'
                      }`}
                      title={
                        item.geocoded
                          ? `Coordenadas: ${item.lat?.toFixed(4)}, ${item.lng?.toFixed(4)}`
                          : 'Endereço ainda não localizado automaticamente'
                      }
                    >
                      <MapPin className="w-3 h-3" />
                      {item.geocoded ? 'MAPA OK' : 'SEM COORD.'}
                    </span>
                  </div>

                  <p className="text-sm text-[var(--fg-primary)] mt-1.5 leading-[1.4]">
                    {item.addressText}
                  </p>

                  {item.productNotes && (
                    <p className="mt-1 text-xs text-[var(--fg-primary)]">
                      <span className="font-mono-tech text-[10px] text-[var(--fg-muted)] mr-1">
                        PRODUTO:
                      </span>
                      {item.productNotes}
                    </p>
                  )}

                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[var(--fg-muted)]">
                    {item.recipientPhone && <span>Tel: {item.recipientPhone}</span>}
                    <span>Criada em {formatDateBr(item.createdAt)}</span>
                    {item.notes && <span className="truncate max-w-md">Obs: {item.notes}</span>}
                  </div>
                </div>

                {/* Rota Vinculada / Histórico de Tentativa */}
                <div className="lg:col-span-4 min-w-0 surface-inset p-3">
                  {item.currentRoute ? (
                    <div>
                      <MonoLabel className="mb-1 text-[10px]">ROTA VINCULADA</MonoLabel>
                      <p className="text-xs font-semibold text-[var(--fg-primary)] truncate">
                        {item.currentRoute.title}
                      </p>
                      <p className="text-xs text-[var(--fg-muted)] mt-0.5">
                        {item.currentRoute.routeDate} • Motorista: {item.currentRoute.driverName}
                      </p>
                    </div>
                  ) : item.lastAttempt && item.lastAttempt.status === 'FAILED' ? (
                    <div>
                      <MonoLabel dotColor="red" className="mb-1 text-[10px]">
                        {`TENTATIVA ANTERIOR (${item.attemptsCount})`}
                      </MonoLabel>
                      <p className="text-xs text-[var(--fg-primary)]">
                        {item.lastAttempt.failureReason
                          ? FAILURE_REASON_LABELS[item.lastAttempt.failureReason] ??
                            item.lastAttempt.failureReason
                          : 'Não realizada'}
                      </p>
                      <p className="text-xs text-[var(--fg-muted)] mt-0.5 truncate">
                        {item.lastAttempt.routeDate} — {item.lastAttempt.routeTitle}
                        {item.lastAttempt.executionNotes
                          ? ` • "${item.lastAttempt.executionNotes}"`
                          : ''}
                      </p>
                    </div>
                  ) : item.lastAttempt && item.status === 'COMPLETED' ? (
                    <div>
                      <MonoLabel dotColor="green" className="mb-1 text-[10px]">
                        ENTREGA FINALIZADA
                      </MonoLabel>
                      <p className="text-xs text-[var(--fg-primary)] truncate">
                        {item.lastAttempt.routeTitle} ({item.lastAttempt.routeDate})
                      </p>
                      {item.lastAttempt.receiverName && (
                        <p className="text-xs text-[var(--fg-muted)] mt-0.5">
                          Recebido por: {item.lastAttempt.receiverName}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div>
                      <MonoLabel className="mb-1 text-[10px]">DISPONIBILIDADE</MonoLabel>
                      <p className="text-xs text-[var(--fg-muted)]">
                        {item.canBeScheduled
                          ? 'Livre para inclusão em nova rota'
                          : 'Sem rota ativa'}
                      </p>
                    </div>
                  )}
                </div>

                {/* Status e Ações */}
                <div className="lg:col-span-3 flex flex-wrap items-center lg:justify-end gap-2">
                  <StatusBadge status={item.status} />

                  {canReopen && (
                    <Button
                      variant="outline"
                      size="compact"
                      disabled={reopenMutation.isPending}
                      onClick={() => reopenMutation.mutate(item.id)}
                      title="Reabrir como pendente mantendo o histórico da tentativa anterior"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reagendar
                    </Button>
                  )}

                  {!isLocked && (
                    <Button
                      variant="outline"
                      size="compact"
                      onClick={() => openEditModal(item)}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Editar
                    </Button>
                  )}

                  {canDelete && (
                    <Button
                      variant="danger"
                      size="compact"
                      onClick={() => setDeleteTarget(item)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {item.attemptsCount > 0 ? 'Cancelar' : 'Excluir'}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Nova Entrega (RF-005 / RN-004) */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        tag="CADASTRO MANUAL"
        title="NOVA ENTREGA"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <Field
            id="delivery-recipient"
            label="NOME DO DESTINATÁRIO *"
            required
            value={recipientName}
            onChange={(e) => setRecipientName(e.target.value)}
            placeholder="Ex.: Sabin — Asa Sul (Centro Clínico Sul)"
          />

          <Field
            id="delivery-address"
            label="ENDEREÇO COMPLETO *"
            required
            value={addressText}
            onChange={(e) => setAddressText(e.target.value)}
            placeholder="Ex.: SHLS 716, Conjunto L, Bloco 2 - Asa Sul, Brasília - DF"
            hint="Inclua quadra/rua, lote/número, região administrativa ou CEP para geocodificação automática."
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field
              id="delivery-phone"
              label="TELEFONE (OPCIONAL)"
              value={recipientPhone}
              onChange={(e) => setRecipientPhone(e.target.value)}
              placeholder="(61) 3329-8000"
            />
            <Field
              id="delivery-order"
              label="CÓDIGO / PEDIDO (OPCIONAL)"
              value={orderCode}
              onChange={(e) => setOrderCode(e.target.value)}
              placeholder="Ex.: SAB-2040"
            />
          </div>

          <div className="surface-inset p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  id="delivery-is-standard"
                  type="checkbox"
                  checked={isStandard}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setIsStandard(checked);
                    if (checked && !productNotes.trim() && tenant?.defaultProductNotes) {
                      setProductNotes(tenant.defaultProductNotes);
                    }
                  }}
                  className="accent-[#f9f4eb] w-4 h-4 rounded-[4px]"
                />
                <span className="font-mono-tech text-[11px] text-[var(--fg-primary)]">
                  ENTREGA PADRÃO
                </span>
              </label>

              {isStandard && tenant?.defaultProductNotes && productNotes !== tenant.defaultProductNotes && (
                <button
                  type="button"
                  onClick={() => setProductNotes(tenant.defaultProductNotes ?? '')}
                  className="font-mono-tech text-[10px] text-[var(--fg-muted)] hover:text-[var(--fg-primary)] underline cursor-pointer"
                >
                  USAR OBSERVAÇÃO PADRÃO DA EMPRESA
                </button>
              )}
            </div>

            <Field
              id="delivery-product-notes"
              label="OBSERVAÇÕES SOBRE O PRODUTO (OPCIONAL — PRIVACIDADE)"
              value={productNotes}
              onChange={(e) => setProductNotes(e.target.value)}
              placeholder="Opcional. Deixe em branco para manter sigilo sobre o conteúdo"
              hint="Estritamente opcional por privacidade. Limpe este campo sempre que não quiser informar o produto."
            />
          </div>

          <Field
            id="delivery-notes"
            label="OBSERVAÇÕES GERAIS (OPCIONAL)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Ex.: Entregar na recepção técnica até 17h"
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
              {createMutation.isPending ? 'Salvando...' : 'Salvar Entrega'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Editar Entrega */}
      <Modal
        open={Boolean(editingDelivery)}
        onClose={() => setEditingDelivery(null)}
        tag="EDIÇÃO DE ENTREGA"
        title="EDITAR ENTREGA"
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          <Field
            id="edit-delivery-recipient"
            label="NOME DO DESTINATÁRIO *"
            required
            value={editRecipientName}
            onChange={(e) => setEditRecipientName(e.target.value)}
          />

          <Field
            id="edit-delivery-address"
            label="ENDEREÇO COMPLETO *"
            required
            value={editAddressText}
            onChange={(e) => setEditAddressText(e.target.value)}
            hint="Ao alterar o endereço, as coordenadas serão recalculadas automaticamente."
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field
              id="edit-delivery-phone"
              label="TELEFONE (OPCIONAL)"
              value={editRecipientPhone}
              onChange={(e) => setEditRecipientPhone(e.target.value)}
            />
            <Field
              id="edit-delivery-order"
              label="CÓDIGO / PEDIDO (OPCIONAL)"
              value={editOrderCode}
              onChange={(e) => setEditOrderCode(e.target.value)}
            />
          </div>

          <div className="surface-inset p-3.5 space-y-3">
            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
              <input
                id="edit-delivery-is-standard"
                type="checkbox"
                checked={editIsStandard}
                onChange={(e) => setEditIsStandard(e.target.checked)}
                className="accent-[#f9f4eb] w-4 h-4 rounded-[4px]"
              />
              <span className="font-mono-tech text-[11px] text-[var(--fg-primary)]">
                ENTREGA PADRÃO
              </span>
            </label>

            <Field
              id="edit-delivery-product-notes"
              label="OBSERVAÇÕES SOBRE O PRODUTO (OPCIONAL — PRIVACIDADE)"
              value={editProductNotes}
              onChange={(e) => setEditProductNotes(e.target.value)}
              placeholder="Deixe vazio para omitir por privacidade"
            />
          </div>

          <Field
            id="edit-delivery-notes"
            label="OBSERVAÇÕES GERAIS (OPCIONAL)"
            value={editNotes}
            onChange={(e) => setEditNotes(e.target.value)}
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
              onClick={() => setEditingDelivery(null)}
            >
              Cancelar
            </Button>
            <Button type="submit" size="compact" disabled={editMutation.isPending}>
              {editMutation.isPending ? 'Salvando...' : 'Salvar Alterações'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Confirmar Cancelamento / Exclusão */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        tag="CONFIRMAÇÃO"
        title={deleteTarget && deleteTarget.attemptsCount > 0 ? 'CANCELAR ENTREGA' : 'EXCLUIR ENTREGA'}
      >
        {deleteTarget && (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[#c98a1a] shrink-0 mt-0.5" />
              <p className="text-sm text-[var(--fg-muted)] leading-[1.5]">
                {deleteTarget.attemptsCount > 0 ? (
                  <>
                    A entrega para{' '}
                    <strong className="text-[var(--fg-primary)]">
                      {deleteTarget.recipientName}
                    </strong>{' '}
                    já possui histórico de rota. Ela será marcada como{' '}
                    <strong className="text-[var(--fg-primary)]">Cancelada</strong> preservando os
                    registros anteriores.
                  </>
                ) : (
                  <>
                    Deseja excluir definitivamente a entrega para{' '}
                    <strong className="text-[var(--fg-primary)]">
                      {deleteTarget.recipientName}
                    </strong>{' '}
                    ({deleteTarget.addressText})?
                  </>
                )}
              </p>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="compact"
                onClick={() => setDeleteTarget(null)}
              >
                Voltar
              </Button>
              <Button
                type="button"
                variant="danger"
                size="compact"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate(deleteTarget.id)}
              >
                {deleteMutation.isPending
                  ? 'Processando...'
                  : deleteTarget.attemptsCount > 0
                    ? 'Confirmar Cancelamento'
                    : 'Confirmar Exclusão'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
