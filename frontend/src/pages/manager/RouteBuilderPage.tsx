import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Flag,
  MapPinOff,
  Plus,
  Radio,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  UserRoundCog,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { LiveRouteMonitorModal } from '../../components/maps/LiveRouteMonitorModal';
import { RoutePreviewMap } from '../../components/maps/RoutePreviewMap';
import { SortableStopList } from '../../components/maps/SortableStopList';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/ErrorDisplay';
import { Field } from '../../components/ui/Field';
import { LoadingState } from '../../components/ui/LoadingScreen';
import { Modal } from '../../components/ui/Modal';
import { MonoLabel } from '../../components/ui/MonoLabel';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { ApiClientError } from '../../services/apiClient';
import { companyService } from '../../services/companyService';
import { deliveryService } from '../../services/deliveryService';
import { driverManagementService } from '../../services/driverManagementService';
import { routeService } from '../../services/routeService';
import type { OptimizationMeta, RouteStopDetail } from '../../types/api';
import {
  formatDateBR,
  formatDistance,
  formatDuration,
  formatTimeBR,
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
  const [searchParams] = useSearchParams();
  const preselectDeliveryId = searchParams.get('preselectDelivery');
  const isCreateMode = !id;
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Estado do formulário (criação e edição de metadados em rascunho / observações v1.1)
  const [title, setTitle] = useState('');
  const [routeDate, setRouteDate] = useState(getTodayDateInput());
  const [driverId, setDriverId] = useState('');
  const [originAddress, setOriginAddress] = useState('');
  const [originInitialized, setOriginInitialized] = useState(false);
  const [returnToBase, setReturnToBase] = useState(false);
  const [routeNotes, setRouteNotes] = useState('');

  // Seleção de entregas no modo criação (suporta pré-seleção ao reagendar FAILED do Histórico/Painel)
  const [selectedDeliveryIds, setSelectedDeliveryIds] = useState<string[]>(() =>
    preselectDeliveryId ? [preselectDeliveryId] : []
  );
  const [deliverySearch, setDeliverySearch] = useState('');

  // Feedbacks e modais no modo planejamento
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [optimizationMeta, setOptimizationMeta] = useState<OptimizationMeta | null>(null);
  const [addStopModalOpen, setAddStopModalOpen] = useState(false);
  const [modalDeliverySearch, setModalDeliverySearch] = useState('');
  const [cancelModalOpen, setCancelModalOpen] = useState(false);

  // Modais de Gestão de Imprevistos em Rota Ativa (Pacote 5 — RF-011 / RN-011 / RN-016)
  const [changeDriverModalOpen, setChangeDriverModalOpen] = useState(false);
  const [newDriverId, setNewDriverId] = useState('');
  const [closeRouteModalOpen, setCloseRouteModalOpen] = useState(false);
  const [closeRouteNotes, setCloseRouteNotes] = useState('');
  const [removeStopTarget, setRemoveStopTarget] = useState<RouteStopDetail | null>(null);
  const [liveMonitorOpen, setLiveMonitorOpen] = useState(false);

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
    error: routeQueryError,
    isFetching: fetchingRoute,
    refetch: refetchRoute,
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
      setRouteNotes(routeDetail.route.notes ?? '');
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
    queryClient.invalidateQueries({ queryKey: ['drivers'] });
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
        notes: routeNotes.trim() || null,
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
        notes: routeNotes.trim() || null,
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

  const updateNotesMutation = useMutation({
    mutationFn: () => routeService.updateRouteNotes(id!, routeNotes.trim() || null),
    onSuccess: (updated) => {
      queryClient.setQueryData(['route', id], updated);
      invalidateRouteQueries();
      setFeedback({
        type: 'success',
        text: 'Observações gerais da rota atualizadas e sincronizadas para o motorista.',
      });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        text: extractErrorMessage(err, 'Não foi possível atualizar as observações da rota.'),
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
      setRemoveStopTarget(null);
      invalidateRouteQueries();
      setFeedback({
        type: 'success',
        text: 'Parada removida da rota e devolvida à carteira de entregas pendentes.',
      });
    },
    onError: (err) => {
      setRemoveStopTarget(null);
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

  const changeDriverMutation = useMutation({
    mutationFn: (targetDriverId: string) => routeService.changeDriver(id!, targetDriverId),
    onSuccess: (res) => {
      queryClient.setQueryData(['route', id], { route: res.route, stops: res.stops });
      setChangeDriverModalOpen(false);
      setNewDriverId('');
      invalidateRouteQueries();
      const preservedMsg =
        res.driverChange.preservedCompletedStopsCount > 0
          ? ` ${res.driverChange.preservedCompletedStopsCount} entrega(s) já concluída(s) preservada(s) no histórico de ${res.driverChange.previousDriverName}.`
          : '';
      setFeedback({
        type: 'success',
        text: `Motorista alterado para ${res.driverChange.newDriverName}.${preservedMsg}`,
      });
    },
    onError: (err) => {
      setChangeDriverModalOpen(false);
      setFeedback({
        type: 'error',
        text: extractErrorMessage(err, 'Não foi possível trocar o motorista da rota.'),
      });
    },
  });

  const closeRouteMutation = useMutation({
    mutationFn: () =>
      routeService.closeRoute(id!, {
        notes: closeRouteNotes.trim() || undefined,
      }),
    onSuccess: (res) => {
      queryClient.setQueryData(['route', id], { route: res.route, stops: res.stops });
      setCloseRouteModalOpen(false);
      setCloseRouteNotes('');
      invalidateRouteQueries();
      const returnedText =
        res.closureSummary.returnedToPoolCount > 0
          ? ` ${res.closureSummary.returnedToPoolCount} entrega(s) pendente(s) devolvida(s) à carteira para reagendamento.`
          : '';
      setFeedback({
        type: 'success',
        text: `Rota encerrada manualmente.${returnedText}`,
      });
    },
    onError: (err) => {
      setCloseRouteModalOpen(false);
      setFeedback({
        type: 'error',
        text: extractErrorMessage(err, 'Não foi possível encerrar a rota manualmente.'),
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
              className={`rounded-[8px] shadow-[var(--shadow-card)] px-4 py-3.5 text-sm ${
                feedback.type === 'error'
                  ? 'bg-[#ff0000]/14 text-[#ff3b30]'
                  : 'bg-[#2f7d4c]/14 text-[#4caf71]'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <section className="surface-panel p-5 sm:p-6 space-y-5">
            <MonoLabel>DADOS DA ROTA</MonoLabel>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-6">
                <Field
                  id="route-title"
                  label="TÍTULO / TURNO DA ROTA *"
                  placeholder="Ex.: Rota Sabin Brasília — Manhã"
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
                  placeholder="Ex.: Av. Recanto das Emas, Quadra 201 - Brasília - DF"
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

            <div>
              <label
                htmlFor="route-notes"
                className="block font-mono-tech text-[11px] text-[var(--fg-muted)] mb-1.5"
              >
                OBSERVAÇÕES GERAIS DA ROTA (OPCIONAL)
              </label>
              <textarea
                id="route-notes"
                rows={3}
                maxLength={1000}
                value={routeNotes}
                onChange={(e) => setRouteNotes(e.target.value)}
                placeholder="Ex.: Retirar malote extra no balcão 2 antes de sair; confirmar recebimento com portaria."
                className="w-full px-3.5 py-2.5 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] text-base sm:text-sm text-[var(--fg-primary)] focus:outline-none focus:border-[var(--fg-primary)] resize-y"
              />
              <p className="mt-1 text-xs text-[var(--fg-muted)]">
                Opcional. Quando preenchidas, aparecem em destaque para o motorista no topo da rota e ficam registradas no histórico.
              </p>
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
              <div className="surface-panel p-8 text-center">
                <p className="font-mono-tech text-xs text-[var(--fg-muted)]">
                  NENHUMA ENTREGA DISPONÍVEL NO MOMENTO.
                </p>
                <p className="mt-1.5 text-sm text-[var(--fg-muted)]">
                  Você pode criar o rascunho vazio agora e adicionar entregas depois, ou cadastrar
                  entregas primeiro.
                </p>
              </div>
            ) : (
              <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                {filteredAvailableDeliveries.map((delivery) => {
                  const checked = selectedDeliveryIds.includes(delivery.id);
                  return (
                    <label
                      key={delivery.id}
                      className={`p-3.5 rounded-[8px] flex items-start gap-3 cursor-pointer transition-all ${
                        checked
                          ? 'surface-card bg-[var(--bg-surface-elevated)] ring-1 ring-[var(--fg-primary)]/40'
                          : 'surface-card-interactive'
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
                            <span className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded-[4px] bg-[var(--bg-surface-subtle)] text-[var(--fg-muted)]">
                              {delivery.orderCode}
                            </span>
                          )}
                          {delivery.status === 'FAILED' && (
                            <span className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded-[4px] bg-[#ff0000]/14 text-[#ff3b30]">
                              REAGENDAMENTO
                            </span>
                          )}
                          {!delivery.geocoded && (
                            <span className="font-mono-tech text-[10px] inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[4px] bg-[#c98a1a]/14 text-[#e0a236]">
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

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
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

  // ==================== MODO PLANEJAMENTO / GESTÃO ATIVA (/app/rotas/:id) ====================
  const route = routeDetail?.route;
  const stops = routeDetail?.stops ?? [];
  const isDraft = route?.status === 'DRAFT';
  const isPublished = route?.status === 'PUBLISHED';
  const isInProgress = route?.status === 'IN_PROGRESS';
  const isActiveRoute = isPublished || isInProgress;
  const isClosed = route?.status === 'COMPLETED' || route?.status === 'CANCELLED';
  const canReorder = Boolean(route && !isClosed);
  const canAddOrRemoveStops = Boolean(route && !isClosed);
  const canPublish = Boolean(isDraft && stops.length > 0);
  const canUnpublish = Boolean(isPublished && route && route.counts.completed === 0);
  const canCancel = Boolean(
    route && (isDraft || (isPublished && route.counts.completed === 0))
  );
  const alternativeActiveDrivers = activeDrivers.filter((d) => d.id !== route?.driverId);

  const isAnyMutationRunning =
    updateMetaMutation.isPending ||
    updateNotesMutation.isPending ||
    optimizeMutation.isPending ||
    reorderMutation.isPending ||
    addStopMutation.isPending ||
    removeStopMutation.isPending ||
    publishMutation.isPending ||
    unpublishMutation.isPending ||
    cancelMutation.isPending ||
    changeDriverMutation.isPending ||
    closeRouteMutation.isPending;

  function openChangeDriverModal() {
    const firstAlternative = alternativeActiveDrivers[0]?.id ?? '';
    setNewDriverId(firstAlternative);
    setChangeDriverModalOpen(true);
  }

  function handleRequestRemoveStop(stopId: string) {
    setFeedback(null);
    if (isDraft) {
      removeStopMutation.mutate(stopId);
      return;
    }
    const target = stops.find((s) => s.id === stopId) ?? null;
    if (target && target.status !== 'COMPLETED') {
      setRemoveStopTarget(target);
    }
  }

  const sectionTagLabel = isActiveRoute
    ? 'GESTÃO DE ROTA ATIVA'
    : isClosed
      ? 'ROTA ENCERRADA'
      : 'PLANEJAMENTO DE ROTA';

  return (
    <AppShell
      contextLabel={route ? formatDateBR(route.routeDate) : 'ROTA'}
      sectionTag={sectionTagLabel}
      title={route?.title ?? 'CARREGANDO ROTA...'}
      subtitle={
        route
          ? `Motorista: ${route.driver.name}${
              route.driver.vehicleInfo ? ` (${route.driver.vehicleInfo})` : ''
            }${!route.driver.active ? ' (Inativo)' : ''} · Saída: ${route.originAddress}`
          : undefined
      }
      navItems={MANAGER_NAV_ITEMS}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="compact" onClick={() => navigate('/app/rotas')}>
            <ArrowLeft className="w-4 h-4" />
            Rotas
          </Button>

          {route && !isClosed && route.counts.pending > 0 && (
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

          {isInProgress && (
            <Button
              size="compact"
              onClick={() => setLiveMonitorOpen(true)}
            >
              <Radio className="w-4 h-4" />
              Acompanhar ao Vivo
            </Button>
          )}

          {isActiveRoute && (
            <Button
              variant="outline"
              size="compact"
              disabled={isAnyMutationRunning}
              onClick={openChangeDriverModal}
            >
              <UserRoundCog className="w-4 h-4" />
              Trocar Motorista
            </Button>
          )}

          {isActiveRoute && (
            <Button
              variant="danger"
              size="compact"
              disabled={isAnyMutationRunning}
              onClick={() => {
                setCloseRouteNotes('');
                setCloseRouteModalOpen(true);
              }}
            >
              <Flag className="w-4 h-4" />
              Encerrar Rota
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
      {(loadingRoute || (routeError && fetchingRoute)) && (
        <LoadingState
          label="CARREGANDO DETALHES DA ROTA..."
          description="Buscando paradas, coordenadas e estimativas da rota."
        />
      )}

      {routeError && !fetchingRoute && (
        <ErrorState
          error={routeQueryError}
          onRetry={() => refetchRoute()}
          isRetrying={fetchingRoute}
          secondaryAction={
            <Button variant="outline" size="compact" onClick={() => navigate('/app/rotas')}>
              <ArrowLeft className="w-3.5 h-3.5" />
              Voltar para Rotas
            </Button>
          }
        />
      )}

      {route && (
        <div className="space-y-6">
          {/* Status + Feedback */}
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge status={route.status} />
            {route.returnToBase && (
              <span className="font-mono-tech text-[11px] px-2.5 py-1 rounded-[4px] bg-[var(--bg-surface)] text-[var(--fg-muted)] shadow-[var(--shadow-card)]">
                RETORNO À BASE ATIVO
              </span>
            )}
            {isDraft && (
              <span className="text-xs text-[var(--fg-muted)]">
                Invisível para o motorista até você clicar em <strong>Liberar Rota</strong>.
              </span>
            )}
            {isActiveRoute && (
              <span className="text-xs text-[var(--fg-muted)]">
                Rota ativa: alterações em paradas pendentes ou troca de motorista refletem
                imediatamente para o motorista. Paradas concluídas permanecem travadas.
              </span>
            )}
            {route.status === 'COMPLETED' && route.completedAt && (
              <span className="font-mono-tech text-[11px] text-[var(--fg-muted)]">
                ENCERRADA ÀS {formatTimeBR(route.completedAt)}
              </span>
            )}
          </div>

          {/* Alerta de Motorista Desativado em Rota Ativa (RN-003 + RF-011) */}
          {isActiveRoute && !route.driver.active && (
            <div
              role="alert"
              className="rounded-[8px] shadow-[var(--shadow-card)] p-4 bg-[#c98a1a]/14 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-[#e0a236] shrink-0 mt-0.5" />
                <div>
                  <p className="font-mono-tech text-[11px] text-[#e0a236]">
                    MOTORISTA DESATIVADO
                  </p>
                  <p className="mt-1 text-sm text-[var(--fg-primary)]">
                    O motorista <strong>{route.driver.name}</strong> está desativado e não consegue
                    acessar esta rota. Reatribua para outro motorista ativo ou encerre a rota
                    manualmente.
                  </p>
                </div>
              </div>
              <Button
                variant="outline"
                size="compact"
                className="shrink-0"
                disabled={isAnyMutationRunning}
                onClick={openChangeDriverModal}
              >
                <UserRoundCog className="w-4 h-4" />
                Reatribuir Agora
              </Button>
            </div>
          )}

          {feedback && (
            <div
              role="status"
              className={`rounded-[8px] shadow-[var(--shadow-card)] px-4 py-3.5 text-sm ${
                feedback.type === 'error'
                  ? 'bg-[#ff0000]/14 text-[#ff3b30]'
                  : 'bg-[#2f7d4c]/14 text-[#4caf71]'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {optimizationMeta && (
            <div className="surface-card px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <MonoLabel dotColor={optimizationMeta.fallbackUsed ? 'amber' : 'green'}>
                  {`MOTOR: ${PROVIDER_LABELS[optimizationMeta.provider]}`}
                </MonoLabel>
                {optimizationMeta.fallbackUsed && (
                  <span className="font-mono-tech text-[10px] px-2 py-0.5 rounded-[4px] bg-[#c98a1a]/14 text-[#e0a236]">
                    FALLBACK LOCAL ATIVADO
                  </span>
                )}
              </div>
              {optimizationMeta.warning && (
                <p className="text-[#e0a236]">{optimizationMeta.warning}</p>
              )}
            </div>
          )}

          {/* Métricas estimadas (RF-009) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="surface-card p-5">
              <MonoLabel>DESTINOS</MonoLabel>
              <p className="mt-2.5 text-2xl font-bold tabular-nums">{route.counts.total}</p>
              <p className="mt-1 font-mono-tech text-[10px] text-[var(--fg-muted)] tabular-nums">
                {route.counts.completed} CONCLUÍDAS · {route.counts.pending} PENDENTES
              </p>
            </div>

            <div className="surface-card p-5">
              <MonoLabel>DISTÂNCIA ESTIMADA</MonoLabel>
              <p className="mt-2.5 text-2xl font-bold tabular-nums">
                {formatDistance(route.estimatedDistanceMeters)}
              </p>
              <p className="mt-1 font-mono-tech text-[10px] text-[var(--fg-muted)] tabular-nums">
                ORDEM ORIGINAL: {formatDistance(route.baselineDistanceMeters)}
              </p>
            </div>

            <div className="surface-card p-5">
              <MonoLabel>TEMPO ESTIMADO</MonoLabel>
              <p className="mt-2.5 text-2xl font-bold tabular-nums">
                {formatDuration(route.estimatedDurationSeconds)}
              </p>
              <p className="mt-1 font-mono-tech text-[10px] text-[var(--fg-muted)]">
                {route.returnToBase ? 'INCLUI RETORNO À BASE' : 'ENCERRA NA ÚLTIMA PARADA'}
              </p>
            </div>

            <div className="surface-card p-5">
              <MonoLabel
                dotColor={
                  route.estimatedSavingsMeters && route.estimatedSavingsMeters > 0
                    ? 'green'
                    : undefined
                }
              >
                ECONOMIA ESTIMADA
              </MonoLabel>
              <p className="mt-2.5 text-2xl font-bold tabular-nums">
                {route.estimatedSavingsMeters && route.estimatedSavingsMeters > 0
                  ? formatDistance(route.estimatedSavingsMeters)
                  : '0,0 km'}
              </p>
              <p className="mt-1 font-mono-tech text-[10px] text-[var(--fg-muted)] tabular-nums">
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

                  {canAddOrRemoveStops && (
                    <Button
                      variant="outline"
                      size="compact"
                      disabled={isAnyMutationRunning}
                      onClick={() => setAddStopModalOpen(true)}
                    >
                      <Plus className="w-4 h-4" />
                      {isActiveRoute ? 'Incluir Entrega Urgente' : 'Adicionar Entrega'}
                    </Button>
                  )}
                </div>

                <SortableStopList
                  stops={stops}
                  canReorder={canReorder}
                  canRemove={canAddOrRemoveStops}
                  isBusy={isAnyMutationRunning}
                  onReorder={(orderedStopIds) => {
                    setFeedback(null);
                    reorderMutation.mutate(orderedStopIds);
                  }}
                  onRemoveStop={handleRequestRemoveStop}
                />
              </section>

              {/* Painel de Gestão de Imprevistos em Rota Ativa (RF-011 / RN-011 / RN-016) */}
              {isActiveRoute && (
                <section className="surface-panel p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <MonoLabel dotColor={isInProgress ? 'red' : 'amber'}>
                      GESTÃO DE IMPREVISTOS (ROTA ATIVA)
                    </MonoLabel>
                    {route.counts.completed > 0 && (
                      <span className="font-mono-tech text-[10px] px-2 py-0.5 rounded-[4px] bg-[#2f7d4c]/14 text-[#4caf71]">
                        {route.counts.completed} CONCLUÍDA{route.counts.completed === 1 ? '' : 'S'}{' '}
                        TRAVADA{route.counts.completed === 1 ? '' : 'S'}
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-[var(--fg-muted)] leading-relaxed">
                    Trate urgências, cancelamentos ou quebras de veículo sem comprometer o histórico.
                    Entregas já concluídas permanecem travadas com a autoria do motorista original.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                    <Button
                      variant="outline"
                      size="compact"
                      className="justify-start"
                      disabled={isAnyMutationRunning}
                      onClick={() => setAddStopModalOpen(true)}
                    >
                      <Plus className="w-4 h-4" />
                      Incluir Entrega
                    </Button>

                    <Button
                      variant="outline"
                      size="compact"
                      className="justify-start"
                      disabled={isAnyMutationRunning}
                      onClick={openChangeDriverModal}
                    >
                      <UserRoundCog className="w-4 h-4" />
                      Trocar Motorista
                    </Button>

                    <Button
                      variant="danger"
                      size="compact"
                      className="justify-start"
                      disabled={isAnyMutationRunning}
                      onClick={() => {
                        setCloseRouteNotes('');
                        setCloseRouteModalOpen(true);
                      }}
                    >
                      <Flag className="w-4 h-4" />
                      Encerrar Rota
                    </Button>
                  </div>
                </section>
              )}

              {/* Observações Gerais da Rota (editáveis em ativa; somente leitura em encerrada — RN-018) */}
              {isActiveRoute && (
                <section className="surface-panel p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <MonoLabel>OBSERVAÇÕES GERAIS DA ROTA</MonoLabel>
                    <span className="font-mono-tech text-[10px] text-[var(--fg-muted)]">
                      SINCRONIZA EM DESTAQUE AO MOTORISTA
                    </span>
                  </div>
                  <textarea
                    id="active-route-notes"
                    aria-label="Observações gerais da rota"
                    rows={3}
                    maxLength={1000}
                    value={routeNotes}
                    onChange={(e) => setRouteNotes(e.target.value)}
                    placeholder="Instruções operacionais ou recados urgentes para o motorista..."
                    className="w-full px-3.5 py-2.5 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] text-base sm:text-sm text-[var(--fg-primary)] focus:outline-none focus:border-[var(--fg-primary)] resize-y"
                  />
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      size="compact"
                      disabled={isAnyMutationRunning}
                      onClick={() => {
                        setFeedback(null);
                        updateNotesMutation.mutate();
                      }}
                    >
                      <Save className="w-3.5 h-3.5" />
                      {updateNotesMutation.isPending ? 'Salvando...' : 'Salvar Observações'}
                    </Button>
                  </div>
                </section>
              )}

              {isClosed && route.notes && (
                <section className="surface-panel p-5 space-y-2">
                  <MonoLabel>OBSERVAÇÕES GERAIS DA ROTA (SOMENTE LEITURA)</MonoLabel>
                  <p className="text-sm text-[var(--fg-primary)] whitespace-pre-line break-words">
                    {route.notes}
                  </p>
                </section>
              )}

              {/* Configurações editáveis enquanto DRAFT */}
              {isDraft && (
                <section className="surface-panel p-5 space-y-4">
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

                    <div>
                      <label
                        htmlFor="edit-route-notes"
                        className="block font-mono-tech text-[11px] text-[var(--fg-muted)] mb-1.5"
                      >
                        OBSERVAÇÕES GERAIS DA ROTA (OPCIONAL)
                      </label>
                      <textarea
                        id="edit-route-notes"
                        rows={3}
                        maxLength={1000}
                        value={routeNotes}
                        onChange={(e) => setRouteNotes(e.target.value)}
                        placeholder="Ex.: Conferir lacre dos malotes na saída..."
                        className="w-full px-3.5 py-2.5 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] text-base sm:text-sm text-[var(--fg-primary)] focus:outline-none focus:border-[var(--fg-primary)] resize-y"
                      />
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

      {/* Modal: Adicionar Entrega Disponível (Rascunho ou Rota Ativa — RF-008 / RF-011) */}
      <Modal
        open={addStopModalOpen}
        onClose={() => setAddStopModalOpen(false)}
        title={isActiveRoute ? 'Incluir Entrega na Rota Ativa' : 'Adicionar Entrega à Rota'}
        tag={isActiveRoute ? 'IMPREVISTO • ENTREGA URGENTE' : 'ENTREGAS LIVRES'}
      >
        <div className="space-y-4">
          {isActiveRoute && (
            <p className="text-xs text-[var(--fg-muted)]">
              A entrega selecionada entrará no final da sequência como <strong>Em Rota</strong> e
              ficará imediatamente visível para <strong>{route?.driver.name}</strong>. Você pode
              reordená-la em seguida.
            </p>
          )}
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
            <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
              {filteredAvailableDeliveries.map((d) => (
                <div
                  key={d.id}
                  className="surface-inset p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold truncate">{d.recipientName}</p>
                      {d.status === 'FAILED' && (
                        <span className="font-mono-tech text-[10px] text-[#ff3b30]">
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

      {/* Modal: Remover Parada de Rota Ativa (RF-011 / RN-011) */}
      <Modal
        open={Boolean(removeStopTarget)}
        onClose={() => setRemoveStopTarget(null)}
        title="Remover Parada da Rota Ativa?"
        tag="GESTÃO DE IMPREVISTOS"
      >
        {removeStopTarget && (
          <div className="space-y-5">
            <p className="text-sm text-[var(--fg-muted)]">
              A parada{' '}
              <strong className="text-[var(--fg-primary)]">
                #{String(removeStopTarget.sequenceOrder).padStart(2, '0')} —{' '}
                {removeStopTarget.delivery.recipientName}
              </strong>{' '}
              será removida da rota e a entrega voltará imediatamente para a carteira como{' '}
              <strong className="text-[var(--fg-primary)]">Pendente</strong> para reagendamento.
            </p>
            <p className="text-xs text-[var(--fg-muted)]">
              Endereço: {removeStopTarget.delivery.addressText}
            </p>
            <div className="flex justify-end gap-3">
              <Button
                variant="outline"
                size="compact"
                onClick={() => setRemoveStopTarget(null)}
              >
                Voltar
              </Button>
              <Button
                variant="danger"
                size="compact"
                disabled={removeStopMutation.isPending}
                onClick={() => removeStopMutation.mutate(removeStopTarget.id)}
              >
                {removeStopMutation.isPending ? 'Removendo...' : 'Confirmar Remoção'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal: Trocar Motorista da Rota (RF-011 / RN-011) */}
      <Modal
        open={changeDriverModalOpen}
        onClose={() => setChangeDriverModalOpen(false)}
        title="Trocar Motorista da Rota"
        tag="GESTÃO DE IMPREVISTOS"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newDriverId) return;
            setFeedback(null);
            changeDriverMutation.mutate(newDriverId);
          }}
          className="space-y-5"
        >
          <div className="surface-inset p-3.5 text-xs space-y-1">
            <p className="font-mono-tech text-[10px] text-[var(--fg-muted)]">MOTORISTA ATUAL</p>
            <p className="text-sm font-semibold text-[var(--fg-primary)]">
              {route?.driver.name}
              {route?.driver.vehicleInfo ? ` — ${route.driver.vehicleInfo}` : ''}
              {route && !route.driver.active ? ' (Inativo)' : ''}
            </p>
          </div>

          {route && route.counts.completed > 0 && (
            <div className="p-3.5 rounded-[6px] bg-[#2f7d4c]/14 text-xs text-[var(--fg-primary)]">
              <strong>Proteção de Histórico (RN-011):</strong> As{' '}
              <strong>{route.counts.completed} entrega(s) já concluída(s)</strong> continuarão
              travadas e registradas sob a autoria de <strong>{route.driver.name}</strong>. O novo
              motorista assumirá imediatamente as paradas restantes.
            </div>
          )}

          {alternativeActiveDrivers.length === 0 ? (
            <p className="text-sm text-[#c98a1a]">
              Não há outro motorista ativo disponível nesta empresa. Cadastre ou reative um
              motorista em <strong>Motoristas</strong> antes de reatribuir.
            </p>
          ) : (
            <div>
              <label
                htmlFor="change-route-driver-select"
                className="block font-mono-tech text-[11px] text-[var(--fg-muted)] mb-1.5"
              >
                NOVO MOTORISTA ATIVO *
              </label>
              <select
                id="change-route-driver-select"
                value={newDriverId}
                onChange={(e) => setNewDriverId(e.target.value)}
                required
                className="w-full h-[46px] px-3 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] text-[var(--fg-primary)] text-sm focus:outline-none focus:border-[var(--fg-primary)]"
              >
                <option value="">Selecione um motorista...</option>
                {alternativeActiveDrivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                    {d.vehicleInfo ? ` — ${d.vehicleInfo}` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              size="compact"
              onClick={() => setChangeDriverModalOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              size="compact"
              disabled={!newDriverId || changeDriverMutation.isPending}
            >
              {changeDriverMutation.isPending ? 'Transferindo...' : 'Confirmar Troca'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Encerrar Rota Manualmente (RF-011 / RN-016) */}
      <Modal
        open={closeRouteModalOpen}
        onClose={() => setCloseRouteModalOpen(false)}
        title="Encerrar Rota Manualmente?"
        tag="ENCERRAMENTO MANUAL"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setFeedback(null);
            closeRouteMutation.mutate();
          }}
          className="space-y-5"
        >
          <p className="text-sm text-[var(--fg-muted)] leading-relaxed">
            Use esta ação em caso de imprevisto operacional (como quebra de veículo ou fim de
            expediente). A rota passará imediatamente para <strong>Concluída</strong> e sairá da
            lista ativa do motorista.
          </p>

          {route && (
            <div className="space-y-2 text-xs">
              <div className="surface-inset px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="font-mono-tech text-[11px] text-[#4caf71]">
                  CONCLUÍDAS ({route.counts.completed})
                </span>
                <span className="text-[var(--fg-muted)]">Preservadas no histórico original</span>
              </div>
              <div className="surface-inset px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="font-mono-tech text-[11px] text-[#ff3b30]">
                  COM FALHA ({route.counts.failed})
                </span>
                <span className="text-[var(--fg-muted)]">
                  Mantidas no histórico e livres p/ reagendar
                </span>
              </div>
              <div className="surface-inset px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="font-mono-tech text-[11px] text-[#e0a236]">
                  PENDENTES ({route.counts.pending})
                </span>
                <span className="text-[var(--fg-primary)] font-medium">
                  Devolvidas à carteira como Pendente
                </span>
              </div>
            </div>
          )}

          <Field
            id="close-route-notes"
            label="MOTIVO / OBSERVAÇÃO (OPCIONAL)"
            placeholder="Ex.: Quebra de veículo na EPTG"
            value={closeRouteNotes}
            onChange={(e) => setCloseRouteNotes(e.target.value)}
            maxLength={300}
          />

          <div className="flex justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              size="compact"
              onClick={() => setCloseRouteModalOpen(false)}
            >
              Voltar
            </Button>
            <Button type="submit" variant="danger" size="compact" disabled={closeRouteMutation.isPending}>
              {closeRouteMutation.isPending ? 'Encerrando...' : 'Confirmar Encerramento'}
            </Button>
          </div>
        </form>
      </Modal>
      {/* Modal: Acompanhamento em Tempo Real via WebSocket (RF-019 / ADR-008) */}
      <LiveRouteMonitorModal
        routeId={liveMonitorOpen && route ? route.id : null}
        onClose={() => setLiveMonitorOpen(false)}
      />
    </AppShell>
  );
}
