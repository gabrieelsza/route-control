import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Check,
  MapPinOff,
  Plus,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { RoutePreviewMap } from '../../components/maps/RoutePreviewMap';
import { SortableStopList } from '../../components/maps/SortableStopList';
import { Button } from '../../components/ui/Button';
import { Field } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { MonoLabel } from '../../components/ui/MonoLabel';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { ApiClientError } from '../../services/apiClient';
import { companyService } from '../../services/companyService';
import { deliveryService } from '../../services/deliveryService';
import { driverManagementService } from '../../services/driverManagementService';
import { routeService } from '../../services/routeService';
import type { OptimizationMeta } from '../../types/api';
import {
  formatDateBR,
  formatDistance,
  formatDuration,
  getTodayDateInput,
} from '../../utils/formatters';
import { MANAGER_NAV_ITEMS } from './managerNav';

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) {
    return error.message;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

const PROVIDER_LABELS: Record<OptimizationMeta['provider'], string> = {
  OSRM: 'OSRM (Viário)',
  ORS: 'OpenRouteService',
  GOOGLE: 'Google Routes',
  LOCAL_2OPT: 'Heurística Local (2-opt)',
};

export function RouteBuilderPage() {
  const { id } = useParams<{ id: string }>();
  const isCreateMode = !id;
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Estado do formulário (criação e edição de metadados em rascunho)
  const [title, setTitle] = useState('');
  const [routeDate, setRouteDate] = useState(getTodayDateInput());
  const [driverId, setDriverId] = useState('');
  const [originAddress, setOriginAddress] = useState('');
  const [originInitialized, setOriginInitialized] = useState(false);
  const [returnToBase, setReturnToBase] = useState(false);

  // Seleção de entregas no modo criação
  const [selectedDeliveryIds, setSelectedDeliveryIds] = useState<string[]>([]);
  const [deliverySearch, setDeliverySearch] = useState('');

  // Feedbacks e modais no modo planejamento
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [optimizationMeta, setOptimizationMeta] = useState<OptimizationMeta | null>(null);
  const [addStopModalOpen, setAddStopModalOpen] = useState(false);
  const [modalDeliverySearch, setModalDeliverySearch] = useState('');
  const [cancelModalOpen, setCancelModalOpen] = useState(false);

  // Consultas compartilhadas
  const { data: companyData } = useQuery({
    queryKey: ['company', 'summary'],
    queryFn: () => companyService.getCompanySummary(),
  });

  const { data: driversData } = useQuery({
    queryKey: ['drivers', 'active'],
    queryFn: () => driverManagementService.listDrivers({ active: true }),
  });

  const { data: availableDeliveriesData, isLoading: loadingDeliveries } = useQuery({
    queryKey: ['deliveries', 'available'],
    queryFn: () => deliveryService.listDeliveries({ availableOnly: true }),
    enabled: isCreateMode || addStopModalOpen,
  });

  const {
    data: routeDetail,
    isLoading: loadingRoute,
    isError: routeError,
  } = useQuery({
    queryKey: ['route', id],
    queryFn: () => routeService.getRoute(id!),
    enabled: Boolean(id),
  });

  // Inicializa endereço padrão da empresa no modo criação (RN-007)
  useEffect(() => {
    if (isCreateMode && !originInitialized && companyData) {
      setOriginAddress(companyData.defaultOriginAddress ?? '');
      setOriginInitialized(true);
    }
  }, [isCreateMode, originInitialized, companyData]);

  // Preenche formulário ao carregar rota existente
  useEffect(() => {
    if (!isCreateMode && routeDetail?.route) {
      setTitle(routeDetail.route.title);
      setRouteDate(routeDetail.route.routeDate);
      setDriverId(routeDetail.route.driverId);
      setOriginAddress(routeDetail.route.originAddress);
      setReturnToBase(routeDetail.route.returnToBase);
    }
  }, [isCreateMode, routeDetail]);

  const activeDrivers = driversData?.items ?? [];
  const availableDeliveries = availableDeliveriesData?.items ?? [];

  const filteredAvailableDeliveries = useMemo(() => {
    const query = (isCreateMode ? deliverySearch : modalDeliverySearch).trim().toLowerCase();
    if (!query) return availableDeliveries;
    return availableDeliveries.filter((d) =>
      `${d.recipientName} ${d.addressText} ${d.orderCode ?? ''}`.toLowerCase().includes(query)
    );
  }, [availableDeliveries, deliverySearch, modalDeliverySearch, isCreateMode]);

  function invalidateRouteQueries(includeCurrentRoute = false) {
    queryClient.invalidateQueries({ queryKey: ['routes'] });
    if (includeCurrentRoute && id) {
      queryClient.invalidateQueries({ queryKey: ['route', id] });
    }
    queryClient.invalidateQueries({ queryKey: ['deliveries'] });
    queryClient.invalidateQueries({ queryKey: ['company', 'summary'] });
  }

  // Mutations
  const createMutation = useMutation({
    mutationFn: () =>
      routeService.createRoute({
        title: title.trim(),
        routeDate,
        driverId,
        deliveryIds: selectedDeliveryIds,
        originAddress: originAddress.trim() || undefined,
        returnToBase,
      }),
    onSuccess: (created) => {
      invalidateRouteQueries();
      navigate(`/app/rotas/${created.route.id}`, { replace: true });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        text: extractErrorMessage(err, 'Não foi possível criar o rascunho da rota.'),
      });
    },
  });

  const updateMetaMutation = useMutation({
    mutationFn: () =>
      routeService.updateRoute(id!, {
        title: title.trim(),
        routeDate,
        driverId,
        originAddress: originAddress.trim(),
        returnToBase,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(['route', id], updated);
      invalidateRouteQueries();
      setFeedback({ type: 'success', text: 'Configurações da rota atualizadas com sucesso.' });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        text: extractErrorMessage(err, 'Não foi possível salvar as alterações da rota.'),
      });
    },
  });

  const optimizeMutation = useMutation({
    mutationFn: () => routeService.optimizeRoute(id!),
    onSuccess: (res) => {
      queryClient.setQueryData(['route', id], { route: res.route, stops: res.stops });
      setOptimizationMeta(res.optimizationMeta);
      invalidateRouteQueries();
      setFeedback({
        type: 'success',
        text:
          res.optimizationMeta.estimatedSavingsMeters > 0
            ? `Sequência otimizada com economia estimada de ${formatDistance(
                res.optimizationMeta.estimatedSavingsMeters
              )} (${res.optimizationMeta.savingsPercent.toFixed(1).replace('.', ',')}%).`
            : 'Sequência calculada e atualizada conforme a melhor ordem estimada.',
      });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        text: extractErrorMessage(err, 'Não foi possível otimizar a rota.'),
      });
    },
  });

  const reorderMutation = useMutation({
    mutationFn: (orderedStopIds: string[]) => routeService.reorderStops(id!, orderedStopIds),
    onSuccess: (updated) => {
      queryClient.setQueryData(['route', id], updated);
      invalidateRouteQueries();
      setFeedback({
        type: 'success',
        text: 'Ordem manual aplicada e totais estimados recalculados.',
      });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        text: extractErrorMessage(err, 'Não foi possível reordenar as paradas.'),
      });
    },
  });

  const addStopMutation = useMutation({
    mutationFn: (deliveryId: string) => routeService.addStop(id!, deliveryId),
    onSuccess: (updated) => {
      queryClient.setQueryData(['route', id], updated);
      invalidateRouteQueries();
      setFeedback({ type: 'success', text: 'Entrega adicionada à rota.' });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        text: extractErrorMessage(err, 'Não foi possível adicionar a entrega à rota.'),
      });
    },
  });

  const removeStopMutation = useMutation({
    mutationFn: (stopId: string) => routeService.removeStop(id!, stopId),
    onSuccess: (updated) => {
      queryClient.setQueryData(['route', id], updated);
      invalidateRouteQueries();
      setFeedback({
        type: 'success',
        text: 'Parada removida da rota e devolvida à carteira de entregas pendentes.',
      });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        text: extractErrorMessage(err, 'Não foi possível remover a parada.'),
      });
    },
  });

  const publishMutation = useMutation({
    mutationFn: () => routeService.publishRoute(id!),
    onSuccess: (updated) => {
      queryClient.setQueryData(['route', id], updated);
      invalidateRouteQueries();
      setFeedback({
        type: 'success',
        text: 'Rota liberada! Agora ela está visível para o motorista atribuído.',
      });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        text: extractErrorMessage(err, 'Não foi possível liberar a rota.'),
      });
    },
  });

  const unpublishMutation = useMutation({
    mutationFn: () => routeService.unpublishRoute(id!),
    onSuccess: (updated) => {
      queryClient.setQueryData(['route', id], updated);
      invalidateRouteQueries();
      setFeedback({
        type: 'success',
        text: 'Rota retornada para Rascunho e ocultada do motorista.',
      });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        text: extractErrorMessage(err, 'Não foi possível retornar a rota para Rascunho.'),
      });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => routeService.cancelRoute(id!),
    onSuccess: (updated) => {
      queryClient.setQueryData(['route', id], updated);
      setCancelModalOpen(false);
      invalidateRouteQueries();
      setFeedback({
        type: 'success',
        text: 'Rota cancelada e entregas pendentes devolvidas à carteira.',
      });
    },
    onError: (err) => {
      setCancelModalOpen(false);
      setFeedback({
        type: 'error',
        text: extractErrorMessage(err, 'Não foi possível cancelar a rota.'),
      });
    },
  });

  function toggleDeliverySelection(deliveryId: string) {
    setSelectedDeliveryIds((prev) =>
      prev.includes(deliveryId) ? prev.filter((item) => item !== deliveryId) : [...prev, deliveryId]
    );
  }

  function handleCreateSubmit(event: FormEvent) {
    event.preventDefault();
    setFeedback(null);
    createMutation.mutate();
  }

  function handleUpdateMetaSubmit(event: FormEvent) {
    event.preventDefault();
    setFeedback(null);
    updateMetaMutation.mutate();
  }

  // ==================== MODO CRIAÇÃO (/app/rotas/nova) ====================
  if (isCreateMode) {
    return (
      <AppShell
        contextLabel="PLANEJAMENTO"
        sectionTag="NOVA ROTA (RASCUNHO)"
        title="CRIAR ROTA"
        subtitle="Defina motorista, data, ponto de saída e selecione entregas disponíveis. A rota nasce em Rascunho invisível ao motorista até a liberação."
        navItems={MANAGER_NAV_ITEMS}
        actions={
          <Button variant="outline" size="compact" onClick={() => navigate('/app/rotas')}>
            <ArrowLeft className="w-4 h-4" />
            Voltar
          </Button>
        }
      >
        <form onSubmit={handleCreateSubmit} className="space-y-8">
          {feedback && (
            <div
              role="alert"
              className={`ruled-box px-4 py-3 text-sm ${
                feedback.type === 'error'
                  ? 'border-[#ff0000]/60 text-[#ff0000]'
                  : 'border-[#2f7d4c]/60 text-[#2f7d4c]'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <section className="ruled-box p-5 space-y-5 bg-[var(--bg-surface)]">
            <MonoLabel>DADOS DA ROTA</MonoLabel>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-6">
                <Field
                  id="route-title"
                  label="TÍTULO / TURNO DA ROTA *"
                  placeholder="Ex.: Rota Manhã — Zona Sul"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>

              <div className="md:col-span-3">
                <Field
                  id="route-date"
                  type="date"
                  label="DATA DA ROTA *"
                  value={routeDate}
                  onChange={(e) => setRouteDate(e.target.value)}
                  required
                />
              </div>

              <div className="md:col-span-3">
                <label
                  htmlFor="route-driver"
                  className="block font-mono-tech text-[11px] text-[var(--fg-muted)] mb-1.5"
                >
                  MOTORISTA ATIVO *
                </label>
                <select
                  id="route-driver"
                  value={driverId}
                  onChange={(e) => setDriverId(e.target.value)}
                  required
                  className="w-full h-[46px] px-3 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] text-[var(--fg-primary)] text-sm focus:outline-none focus:border-[var(--fg-primary)]"
                >
                  <option value="">Selecione...</option>
                  {activeDrivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                      {d.vehicleInfo ? ` — ${d.vehicleInfo}` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
              <div className="md:col-span-8">
                <Field
                  id="route-origin"
                  label="PONTO DE SAÍDA (PADRÃO DA EMPRESA SOBRESCREVÍVEL) *"
                  placeholder="Rua, número, bairro, cidade - UF"
                  value={originAddress}
                  onChange={(e) => setOriginAddress(e.target.value)}
                  hint="Pré-preenchido com a base configurada da empresa; você pode ajustar apenas para esta rota."
                  required
                />
              </div>

              <div className="md:col-span-4 pb-1">
                <label className="flex items-center gap-3 h-[46px] px-3.5 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={returnToBase}
                    onChange={(e) => setReturnToBase(e.target.checked)}
                    className="w-4 h-4 accent-[#f9f4eb]"
                  />
                  <span className="text-xs font-mono-tech text-[var(--fg-primary)]">
                    RETORNAR À BASE AO FINAL
                  </span>
                </label>
              </div>
            </div>
          </section>

          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <MonoLabel dotColor={selectedDeliveryIds.length > 0 ? 'green' : 'amber'}>
                  {`ENTREGAS DISPONÍVEIS (${selectedDeliveryIds.length} SELECIONADA${
                    selectedDeliveryIds.length === 1 ? '' : 'S'
                  })`}
                </MonoLabel>
                <p className="mt-1 text-xs text-[var(--fg-muted)]">
                  Apenas entregas livres (Pendentes ou Não Realizadas sem rota ativa) podem ser
                  vinculadas. Limite de 50 paradas por rota.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={deliverySearch}
                  onChange={(e) => setDeliverySearch(e.target.value)}
                  placeholder="Filtrar entregas..."
                  aria-label="Filtrar entregas disponíveis"
                  className="h-[38px] px-3 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] text-sm text-[var(--fg-primary)] focus:outline-none focus:border-[var(--fg-primary)]"
                />
                {availableDeliveries.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="compact"
                    onClick={() =>
                      setSelectedDeliveryIds(
                        selectedDeliveryIds.length === filteredAvailableDeliveries.length
                          ? []
                          : filteredAvailableDeliveries.slice(0, 50).map((d) => d.id)
                      )
                    }
                  >
                    {selectedDeliveryIds.length === filteredAvailableDeliveries.length &&
                    filteredAvailableDeliveries.length > 0
                      ? 'Limpar'
                      : 'Selecionar todas'}
                  </Button>
                )}
              </div>
            </div>

            {loadingDeliveries ? (
              <p className="py-8 font-mono-tech text-xs text-[var(--fg-muted)]">
                CARREGANDO ENTREGAS DISPONÍVEIS...
              </p>
            ) : filteredAvailableDeliveries.length === 0 ? (
              <div className="ruled-box p-8 text-center">
                <p className="font-mono-tech text-xs text-[var(--fg-muted)]">
                  NENHUMA ENTREGA DISPONÍVEL NO MOMENTO.
                </p>
                <p className="mt-1.5 text-sm text-[var(--fg-muted)]">
                  Você pode criar o rascunho vazio agora e adicionar entregas depois, ou cadastrar
                  entregas primeiro.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-rule)] ruled-top ruled-bottom max-h-[380px] overflow-y-auto">
                {filteredAvailableDeliveries.map((delivery) => {
                  const checked = selectedDeliveryIds.includes(delivery.id);
                  return (
                    <label
                      key={delivery.id}
                      className={`py-3 px-3 flex items-start gap-3 cursor-pointer transition-colors ${
                        checked ? 'bg-[var(--border-faint)]' : 'hover:bg-[var(--border-faint)]/60'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleDeliverySelection(delivery.id)}
                        className="mt-1 w-4 h-4 accent-[#f9f4eb]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold">{delivery.recipientName}</span>
                          {delivery.orderCode && (
                            <span className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded-[4px] border border-[var(--border-rule)] text-[var(--fg-muted)]">
                              {delivery.orderCode}
                            </span>
                          )}
                          {delivery.status === 'FAILED' && (
                            <span className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded-[4px] border border-[#ff0000]/50 text-[#ff0000]">
                              REAGENDAMENTO
                            </span>
                          )}
                          {!delivery.geocoded && (
                            <span className="font-mono-tech text-[10px] inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[4px] border border-[#c98a1a]/60 text-[#c98a1a]">
                              <MapPinOff className="w-3 h-3" />
                              SEM COORDENADAS
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
                          {delivery.addressText}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </section>

          <div className="flex flex-wrap items-center justify-end gap-3 ruled-top pt-5">
            <Button type="button" variant="outline" onClick={() => navigate('/app/rotas')}>
              Cancelar
            </Button>
            <Button type="submit" disabled={createMutation.isPending}>
              <Check className="w-4 h-4" />
              {createMutation.isPending ? 'Criando Rascunho...' : 'Criar Rascunho da Rota'}
            </Button>
          </div>
        </form>
      </AppShell>
    );
  }

  // ==================== MODO PLANEJAMENTO / OTIMIZAÇÃO (/app/rotas/:id) ====================
  const route = routeDetail?.route;
  const stops = routeDetail?.stops ?? [];
  const isDraft = route?.status === 'DRAFT';
  const isPublished = route?.status === 'PUBLISHED';
  const isClosed = route?.status === 'COMPLETED' || route?.status === 'CANCELLED';
  const canReorder = Boolean(route && !isClosed);
  const canPublish = Boolean(isDraft && stops.length > 0);
  const canUnpublish = Boolean(isPublished && route && route.counts.completed === 0);
  const canCancel = Boolean(
    route && (isDraft || (isPublished && route.counts.completed === 0))
  );

  const isAnyMutationRunning =
    updateMetaMutation.isPending ||
    optimizeMutation.isPending ||
    reorderMutation.isPending ||
    addStopMutation.isPending ||
    removeStopMutation.isPending ||
    publishMutation.isPending ||
    unpublishMutation.isPending ||
    cancelMutation.isPending;

  return (
    <AppShell
      contextLabel={route ? formatDateBR(route.routeDate) : 'ROTA'}
      sectionTag="PLANEJAMENTO DE ROTA"
      title={route?.title ?? 'CARREGANDO ROTA...'}
      subtitle={
        route
          ? `Motorista: ${route.driver.name}${
              route.driver.vehicleInfo ? ` (${route.driver.vehicleInfo})` : ''
            } · Saída: ${route.originAddress}`
          : undefined
      }
      navItems={MANAGER_NAV_ITEMS}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="compact" onClick={() => navigate('/app/rotas')}>
            <ArrowLeft className="w-4 h-4" />
            Rotas
          </Button>

          {route && !isClosed && stops.length > 0 && (
            <Button
              variant="outline"
              size="compact"
              disabled={isAnyMutationRunning}
              onClick={() => {
                setFeedback(null);
                optimizeMutation.mutate();
              }}
            >
              <Sparkles className="w-4 h-4" />
              {optimizeMutation.isPending ? 'Otimizando...' : 'Otimizar Sequência'}
            </Button>
          )}

          {isDraft && (
            <Button
              size="compact"
              disabled={!canPublish || isAnyMutationRunning}
              onClick={() => {
                setFeedback(null);
                publishMutation.mutate();
              }}
            >
              <Send className="w-4 h-4" />
              {publishMutation.isPending ? 'Liberando...' : 'Liberar Rota'}
            </Button>
          )}

          {canUnpublish && (
            <Button
              variant="outline"
              size="compact"
              disabled={isAnyMutationRunning}
              onClick={() => {
                setFeedback(null);
                unpublishMutation.mutate();
              }}
            >
              <RotateCcw className="w-4 h-4" />
              Voltar p/ Rascunho
            </Button>
          )}

          {canCancel && (
            <Button
              variant="danger"
              size="compact"
              disabled={isAnyMutationRunning}
              onClick={() => setCancelModalOpen(true)}
            >
              <XCircle className="w-4 h-4" />
              Cancelar Rota
            </Button>
          )}
        </div>
      }
    >
      {loadingRoute && (
        <p className="py-10 font-mono-tech text-xs text-[var(--fg-muted)]">
          CARREGANDO DETALHES DA ROTA...
        </p>
      )}

      {routeError && (
        <div className="ruled-box p-6">
          <p className="text-sm text-[#ff0000]">
            Não foi possível carregar esta rota. Verifique se ela existe nesta empresa.
          </p>
        </div>
      )}

      {route && (
        <div className="space-y-6">
          {/* Status + Feedback */}
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge status={route.status} />
            {route.returnToBase && (
              <span className="font-mono-tech text-[11px] px-2.5 py-1 rounded-[4px] border border-[var(--border-rule)] text-[var(--fg-muted)]">
                RETORNO À BASE ATIVO
              </span>
            )}
            {isDraft && (
              <span className="text-xs text-[var(--fg-muted)]">
                Invisível para o motorista até você clicar em <strong>Liberar Rota</strong>.
              </span>
            )}
          </div>

          {feedback && (
            <div
              role="status"
              className={`ruled-box px-4 py-3 text-sm ${
                feedback.type === 'error'
                  ? 'border-[#ff0000]/60 text-[#ff0000]'
                  : 'border-[#2f7d4c]/60 text-[#2f7d4c]'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {optimizationMeta && (
            <div className="ruled-box px-4 py-3 bg-[var(--bg-surface)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <MonoLabel dotColor={optimizationMeta.fallbackUsed ? 'amber' : 'green'}>
                  {`MOTOR: ${PROVIDER_LABELS[optimizationMeta.provider]}`}
                </MonoLabel>
                {optimizationMeta.fallbackUsed && (
                  <span className="font-mono-tech text-[10px] px-2 py-0.5 rounded-[4px] border border-[#c98a1a]/60 text-[#c98a1a]">
                    FALLBACK LOCAL ATIVADO
                  </span>
                )}
              </div>
              {optimizationMeta.warning && (
                <p className="text-[#c98a1a]">{optimizationMeta.warning}</p>
              )}
            </div>
          )}

          {/* Métricas estimadas (RF-009) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="ruled-box p-4">
              <MonoLabel>DESTINOS</MonoLabel>
              <p className="mt-2.5 text-2xl font-bold">{route.counts.total}</p>
              <p className="mt-1 font-mono-tech text-[10px] text-[var(--fg-muted)]">
                {route.counts.completed} CONCLUÍDAS · {route.counts.pending} PENDENTES
              </p>
            </div>

            <div className="ruled-box p-4">
              <MonoLabel>DISTÂNCIA ESTIMADA</MonoLabel>
              <p className="mt-2.5 text-2xl font-bold">
                {formatDistance(route.estimatedDistanceMeters)}
              </p>
              <p className="mt-1 font-mono-tech text-[10px] text-[var(--fg-muted)]">
                ORDEM ORIGINAL: {formatDistance(route.baselineDistanceMeters)}
              </p>
            </div>

            <div className="ruled-box p-4">
              <MonoLabel>TEMPO ESTIMADO</MonoLabel>
              <p className="mt-2.5 text-2xl font-bold">
                {formatDuration(route.estimatedDurationSeconds)}
              </p>
              <p className="mt-1 font-mono-tech text-[10px] text-[var(--fg-muted)]">
                {route.returnToBase ? 'INCLUI RETORNO À BASE' : 'ENCERRA NA ÚLTIMA PARADA'}
              </p>
            </div>

            <div className="ruled-box p-4">
              <MonoLabel
                dotColor={
                  route.estimatedSavingsMeters && route.estimatedSavingsMeters > 0
                    ? 'green'
                    : undefined
                }
              >
                ECONOMIA ESTIMADA
              </MonoLabel>
              <p className="mt-2.5 text-2xl font-bold">
                {route.estimatedSavingsMeters && route.estimatedSavingsMeters > 0
                  ? formatDistance(route.estimatedSavingsMeters)
                  : '0,0 km'}
              </p>
              <p className="mt-1 font-mono-tech text-[10px] text-[var(--fg-muted)]">
                {route.savingsPercent > 0
                  ? `${route.savingsPercent.toFixed(1).replace('.', ',')}% VS. ORDEM ORIGINAL`
                  : 'ACIONE OTIMIZAR PARA CALCULAR'}
              </p>
            </div>
          </div>

          {/* Layout principal: Sequência + Configurações (esquerda) | Mapa Leaflet (direita) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <div className="xl:col-span-7 space-y-6">
              {/* Lista Ordenável de Paradas */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <MonoLabel>SEQUÊNCIA DE PARADAS</MonoLabel>
                    <p className="mt-1 text-xs text-[var(--fg-muted)]">
                      {canReorder
                        ? 'Arraste pela alça ou use os botões ↑ / ↓ para ajustar a ordem manualmente. Distância e tempo são recalculados.'
                        : 'Sequência final registrada para esta rota.'}
                    </p>
                  </div>

                  {isDraft && (
                    <Button
                      variant="outline"
                      size="compact"
                      disabled={isAnyMutationRunning}
                      onClick={() => setAddStopModalOpen(true)}
                    >
                      <Plus className="w-4 h-4" />
                      Adicionar Entrega
                    </Button>
                  )}
                </div>

                <SortableStopList
                  stops={stops}
                  canReorder={canReorder}
                  canRemove={isDraft}
                  isBusy={isAnyMutationRunning}
                  onReorder={(orderedStopIds) => {
                    setFeedback(null);
                    reorderMutation.mutate(orderedStopIds);
                  }}
                  onRemoveStop={(stopId) => {
                    setFeedback(null);
                    removeStopMutation.mutate(stopId);
                  }}
                />
              </section>

              {/* Configurações editáveis enquanto DRAFT */}
              {isDraft && (
                <section className="ruled-box p-5 bg-[var(--bg-surface)] space-y-4">
                  <MonoLabel>CONFIGURAÇÕES DO RASCUNHO</MonoLabel>

                  <form onSubmit={handleUpdateMetaSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                      <div className="sm:col-span-6">
                        <Field
                          id="edit-route-title"
                          label="TÍTULO DA ROTA"
                          value={title}
                          onChange={(e) => setTitle(e.target.value)}
                          required
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <Field
                          id="edit-route-date"
                          type="date"
                          label="DATA"
                          value={routeDate}
                          onChange={(e) => setRouteDate(e.target.value)}
                          required
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label
                          htmlFor="edit-route-driver"
                          className="block font-mono-tech text-[11px] text-[var(--fg-muted)] mb-1.5"
                        >
                          MOTORISTA
                        </label>
                        <select
                          id="edit-route-driver"
                          value={driverId}
                          onChange={(e) => setDriverId(e.target.value)}
                          required
                          className="w-full h-[46px] px-3 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] text-[var(--fg-primary)] text-sm focus:outline-none focus:border-[var(--fg-primary)]"
                        >
                          {activeDrivers.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
                      <div className="sm:col-span-8">
                        <Field
                          id="edit-route-origin"
                          label="PONTO DE SAÍDA"
                          value={originAddress}
                          onChange={(e) => setOriginAddress(e.target.value)}
                          required
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <label className="flex items-center gap-2.5 h-[46px] px-3 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={returnToBase}
                            onChange={(e) => setReturnToBase(e.target.checked)}
                            className="w-4 h-4 accent-[#f9f4eb]"
                          />
                          <span className="font-mono-tech text-[11px]">RETORNO À BASE</span>
                        </label>
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <Button
                        type="submit"
                        variant="outline"
                        size="compact"
                        disabled={isAnyMutationRunning}
                      >
                        <Save className="w-3.5 h-3.5" />
                        {updateMetaMutation.isPending ? 'Salvando...' : 'Salvar Configurações'}
                      </Button>
                    </div>
                  </form>
                </section>
              )}
            </div>

            {/* Coluna direita: Mapa Leaflet */}
            <div className="xl:col-span-5 xl:sticky xl:top-20">
              <RoutePreviewMap
                originAddress={route.originAddress}
                originLat={route.originLat}
                originLng={route.originLng}
                stops={stops}
                returnToBase={route.returnToBase}
              />
            </div>
          </div>
        </div>
      )}

      {/* Modal: Adicionar Entrega Disponível em Rascunho */}
      <Modal
        open={addStopModalOpen}
        onClose={() => setAddStopModalOpen(false)}
        title="Adicionar Entrega à Rota"
        tag="ENTREGAS LIVRES"
      >
        <div className="space-y-4">
          <input
            type="text"
            value={modalDeliverySearch}
            onChange={(e) => setModalDeliverySearch(e.target.value)}
            placeholder="Buscar destinatário, endereço ou pedido..."
            className="w-full h-[42px] px-3.5 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] text-[var(--fg-primary)] text-sm focus:outline-none focus:border-[var(--fg-primary)]"
          />

          {loadingDeliveries ? (
            <p className="py-6 font-mono-tech text-xs text-[var(--fg-muted)]">CARREGANDO...</p>
          ) : filteredAvailableDeliveries.length === 0 ? (
            <p className="py-6 text-sm text-[var(--fg-muted)] text-center">
              Nenhuma entrega disponível livre para alocação.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-rule)] ruled-top ruled-bottom max-h-[340px] overflow-y-auto">
              {filteredAvailableDeliveries.map((d) => (
                <div key={d.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold truncate">{d.recipientName}</p>
                      {d.status === 'FAILED' && (
                        <span className="font-mono-tech text-[10px] text-[#ff0000]">
                          REAGENDAMENTO
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--fg-muted)] truncate">{d.addressText}</p>
                  </div>
                  <Button
                    variant="outline"
                    size="compact"
                    disabled={addStopMutation.isPending}
                    onClick={() => addStopMutation.mutate(d.id)}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Incluir
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>

      {/* Modal: Confirmar Cancelamento de Rota */}
      <Modal
        open={cancelModalOpen}
        onClose={() => setCancelModalOpen(false)}
        title="Cancelar esta Rota?"
        tag="CONFIRMAÇÃO"
      >
        <div className="space-y-5">
          <p className="text-sm text-[var(--fg-muted)]">
            Ao cancelar a rota, todas as entregas pendentes vinculadas serão desvinculadas e
            voltarão imediatamente à carteira de entregas livres para reagendamento.
          </p>
          <div className="flex justify-end gap-3">
            <Button variant="outline" size="compact" onClick={() => setCancelModalOpen(false)}>
              Voltar
            </Button>
            <Button
              variant="danger"
              size="compact"
              disabled={cancelMutation.isPending}
              onClick={() => cancelMutation.mutate()}
            >
              {cancelMutation.isPending ? 'Cancelando...' : 'Confirmar Cancelamento'}
            </Button>
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}
