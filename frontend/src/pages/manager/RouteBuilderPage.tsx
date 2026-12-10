import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Flag,
  MapPinOff,
  Plus,
  Radio,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  Star,
  UserRoundCog,
  X,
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
  const reuseRouteParam = searchParams.get('reuseRoute');
  const isCreateMode = !id;
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Estado do formulário (criação e edição de metadados em rascunho / observações v1.1 / rota padrão v1.2)
  const [title, setTitle] = useState('');
  const [routeDate, setRouteDate] = useState(getTodayDateInput());
  const [driverId, setDriverId] = useState('');
  const [originAddress, setOriginAddress] = useState('');
  const [originInitialized, setOriginInitialized] = useState(false);
  const [returnToBase, setReturnToBase] = useState(false);
  const [isStandardRoute, setIsStandardRoute] = useState(false);
  const [routeNotes, setRouteNotes] = useState('');

  // Reutilização de Rota Padrão ou anterior no modo criação
  const [sourceRouteId, setSourceRouteId] = useState<string | null>(reuseRouteParam || null);
  const [appliedSourceRouteId, setAppliedSourceRouteId] = useState<string | null>(null);
  const [selectedSourceStopIds, setSelectedSourceStopIds] = useState<string[]>([]);
  const [reuseFilterTab, setReuseFilterTab] = useState<'standard' | 'all' | null>(null);
  const [reuseSearch, setReuseSearch] = useState('');
  const [inactiveDriverNotice, setInactiveDriverNotice] = useState<string | null>(null);

  // Seleção de entregas no modo criação (suporta pré-seleção ao reagendar FAILED do Histórico/Painel)
  const [selectedDeliveryIds, setSelectedDeliveryIds] = useState<string[]>(() =>
    preselectDeliveryId ? [preselectDeliveryId] : []
  );
  const [deliverySearch, setDeliverySearch] = useState('');

  // Seleção de Entregas Fixas Reutilizáveis (RN-020 — nunca somem após concluir a rota)
  const [selectedFixedDeliveryIds, setSelectedFixedDeliveryIds] = useState<string[]>([]);
  const [fixedDeliverySearch, setFixedDeliverySearch] = useState('');
  const [fixedDeliveryRegion, setFixedDeliveryRegion] = useState('');
  const [modalStopTab, setModalStopTab] = useState<'fixed' | 'available' | null>(null);
  const [modalFixedRegion, setModalFixedRegion] = useState('');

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

  const { data: fixedDeliveriesData, isLoading: loadingFixedDeliveries } = useQuery({
    queryKey: ['fixed-deliveries', 'active'],
    queryFn: async () =>
      (await deliveryService.listFixedDeliveries?.({ activeOnly: true })) ?? {
        items: [],
        total: 0,
        totalAll: 0,
        activeCount: 0,
        regions: [],
      },
    enabled: isCreateMode || addStopModalOpen,
  });

  const { data: reusableRoutesData, isLoading: loadingReusableRoutes } = useQuery({
    queryKey: ['routes', 'reusable'],
    queryFn: async () => (await routeService.listRoutes()) ?? { items: [] },
    enabled: isCreateMode,
  });

  const {
    data: sourceRouteDetail,
    isLoading: loadingSourceRoute,
    isError: sourceRouteError,
  } = useQuery({
    queryKey: ['route', 'source-preview', sourceRouteId],
    queryFn: async () => (await routeService.getRoute(sourceRouteId!)) ?? null,
    enabled: isCreateMode && Boolean(sourceRouteId),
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

  const activeDrivers = driversData?.items ?? [];
  const availableDeliveries = availableDeliveriesData?.items ?? [];
  const fixedDeliveries = fixedDeliveriesData?.items ?? [];
  const fixedDeliveryRegions = fixedDeliveriesData?.regions ?? [];
  const reusableRoutes = reusableRoutesData?.items ?? [];
  const standardRoutes = useMemo(
    () => reusableRoutes.filter((r) => Boolean(r.isStandard)),
    [reusableRoutes]
  );

  // Aba ativa na seleção de reutilização: prioriza Rotas Padrão quando existirem
  const effectiveReuseTab: 'standard' | 'all' =
    reuseFilterTab ?? (standardRoutes.length > 0 ? 'standard' : 'all');

  const filteredReusableRoutes = useMemo(() => {
    const base = effectiveReuseTab === 'standard' ? standardRoutes : reusableRoutes;
    const query = reuseSearch.trim().toLowerCase();
    if (!query) return base;
    return base.filter((r) =>
      `${r.title} ${r.driver.name} ${r.originAddress}`.toLowerCase().includes(query)
    );
  }, [effectiveReuseTab, standardRoutes, reusableRoutes, reuseSearch]);

  // Inicializa endereço padrão da empresa no modo criação (RN-007)
  useEffect(() => {
    if (isCreateMode && !originInitialized && !sourceRouteId && companyData) {
      setOriginAddress(companyData.defaultOriginAddress ?? '');
      setOriginInitialized(true);
    }
  }, [isCreateMode, originInitialized, sourceRouteId, companyData]);

  // Pré-seleciona automaticamente quando houver apenas 1 motorista ativo na empresa
  useEffect(() => {
    if (isCreateMode && !sourceRouteId && !driverId && activeDrivers.length === 1) {
      setDriverId(activeDrivers[0].id);
    }
  }, [isCreateMode, sourceRouteId, driverId, activeDrivers]);

  // Ao carregar os detalhes da rota selecionada para reutilização, pré-preenche os campos acima e as paradas
  useEffect(() => {
    if (
      !isCreateMode ||
      !sourceRouteId ||
      !sourceRouteDetail?.route ||
      appliedSourceRouteId === sourceRouteId
    ) {
      return;
    }

    const src = sourceRouteDetail.route;
    setTitle(src.title);
    setOriginAddress(src.originAddress);
    setOriginInitialized(true);
    setReturnToBase(src.returnToBase);
    setRouteNotes(src.notes ?? '');
    setSelectedSourceStopIds(sourceRouteDetail.stops.map((stop) => stop.id));

    const driverStillActive =
      src.driver.active &&
      (activeDrivers.length === 0 || activeDrivers.some((d) => d.id === src.driverId));

    if (driverStillActive) {
      setDriverId(src.driverId);
      setInactiveDriverNotice(null);
    } else if (activeDrivers.length === 1) {
      setDriverId(activeDrivers[0].id);
      setInactiveDriverNotice(
        `O motorista original (${src.driver.name}) está inativo. Selecionamos automaticamente ${activeDrivers[0].name}.`
      );
    } else {
      setDriverId('');
      setInactiveDriverNotice(
        `O motorista original (${src.driver.name}) está inativo. Selecione um motorista ativo abaixo.`
      );
    }

    setAppliedSourceRouteId(sourceRouteId);
  }, [isCreateMode, sourceRouteId, sourceRouteDetail, appliedSourceRouteId, activeDrivers]);

  // Preenche formulário ao carregar rota existente
  useEffect(() => {
    if (!isCreateMode && routeDetail?.route) {
      setTitle(routeDetail.route.title);
      setRouteDate(routeDetail.route.routeDate);
      setDriverId(routeDetail.route.driverId);
      setOriginAddress(routeDetail.route.originAddress);
      setReturnToBase(routeDetail.route.returnToBase);
      setIsStandardRoute(Boolean(routeDetail.route.isStandard));
      setRouteNotes(routeDetail.route.notes ?? '');
    }
  }, [isCreateMode, routeDetail]);

  const filteredAvailableDeliveries = useMemo(() => {
    const query = (isCreateMode ? deliverySearch : modalDeliverySearch).trim().toLowerCase();
    if (!query) return availableDeliveries;
    return availableDeliveries.filter((d) =>
      `${d.recipientName} ${d.addressText} ${d.orderCode ?? ''}`.toLowerCase().includes(query)
    );
  }, [availableDeliveries, deliverySearch, modalDeliverySearch, isCreateMode]);

  const filteredFixedDeliveries = useMemo(() => {
    const activeRegion = isCreateMode ? fixedDeliveryRegion : modalFixedRegion;
    const query = (isCreateMode ? fixedDeliverySearch : modalDeliverySearch).trim().toLowerCase();
    return fixedDeliveries.filter((item) => {
      if (activeRegion && (item.region?.trim() || 'Sem região') !== activeRegion) {
        return false;
      }
      if (!query) return true;
      return `${item.recipientName} ${item.region ?? ''} ${item.addressText} ${item.orderCode ?? ''} ${item.notes ?? ''}`
        .toLowerCase()
        .includes(query);
    });
  }, [
    fixedDeliveries,
    fixedDeliveryRegion,
    modalFixedRegion,
    fixedDeliverySearch,
    modalDeliverySearch,
    isCreateMode,
  ]);

  const effectiveModalStopTab: 'fixed' | 'available' =
    modalStopTab ??
    (availableDeliveries.length === 0 && fixedDeliveries.length > 0 ? 'fixed' : 'available');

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
        title: title.trim() || undefined,
        routeDate,
        driverId,
        deliveryIds: selectedDeliveryIds,
        ...(selectedFixedDeliveryIds.length > 0
          ? { fixedDeliveryIds: selectedFixedDeliveryIds }
          : {}),
        ...(sourceRouteId
          ? {
              sourceRouteId,
              sourceStopIds: selectedSourceStopIds,
            }
          : {}),
        originAddress: originAddress.trim() || undefined,
        returnToBase,
        isStandard: isStandardRoute,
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
        isStandard: isStandardRoute,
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

  const toggleStandardMutation = useMutation({
    mutationFn: (nextValue: boolean) => routeService.updateRouteStandard(id!, nextValue),
    onSuccess: (updated) => {
      queryClient.setQueryData(['route', id], updated);
      invalidateRouteQueries();
      queryClient.invalidateQueries({ queryKey: ['history'] });
      setFeedback({
        type: 'success',
        text: updated.route.isStandard
          ? 'Rota marcada como Rota Padrão — agora aparece em destaque para reutilização em Nova Rota.'
          : 'Rota removida da lista de Rotas Padrão.',
      });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        text: extractErrorMessage(err, 'Não foi possível atualizar o status de Rota Padrão.'),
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

  const addFixedStopMutation = useMutation({
    mutationFn: (fixedDeliveryId: string) => routeService.addFixedStop(id!, fixedDeliveryId),
    onSuccess: (updated) => {
      queryClient.setQueryData(['route', id], updated);
      invalidateRouteQueries();
      setFeedback({
        type: 'success',
        text: 'Entrega fixa adicionada à rota (mantida no catálogo para futuras rotas).',
      });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        text: extractErrorMessage(err, 'Não foi possível adicionar a entrega fixa à rota.'),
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

  function toggleFixedDeliverySelection(fixedDeliveryId: string) {
    setSelectedFixedDeliveryIds((prev) =>
      prev.includes(fixedDeliveryId)
        ? prev.filter((item) => item !== fixedDeliveryId)
        : [...prev, fixedDeliveryId]
    );
  }

  function selectAllVisibleFixedDeliveries() {
    const visibleIds = filteredFixedDeliveries.map((item) => item.id);
    const allVisibleSelected =
      visibleIds.length > 0 && visibleIds.every((itemId) => selectedFixedDeliveryIds.includes(itemId));

    if (allVisibleSelected) {
      setSelectedFixedDeliveryIds((prev) => prev.filter((itemId) => !visibleIds.includes(itemId)));
      return;
    }

    setSelectedFixedDeliveryIds((prev) => {
      const merged = Array.from(new Set([...prev, ...visibleIds]));
      return merged.slice(0, 50);
    });
  }

  function toggleSourceStopSelection(stopId: string) {
    setSelectedSourceStopIds((prev) =>
      prev.includes(stopId) ? prev.filter((item) => item !== stopId) : [...prev, stopId]
    );
  }

  function handleSelectSourceRoute(targetRouteId: string) {
    setFeedback(null);
    setInactiveDriverNotice(null);
    if (sourceRouteId === targetRouteId) {
      handleClearSourceRoute();
      return;
    }
    setAppliedSourceRouteId(null);
    setSelectedSourceStopIds([]);
    setSourceRouteId(targetRouteId);
  }

  function handleClearSourceRoute() {
    setSourceRouteId(null);
    setAppliedSourceRouteId(null);
    setSelectedSourceStopIds([]);
    setInactiveDriverNotice(null);
    setTitle('');
    setRouteNotes('');
    setReturnToBase(false);
    setOriginAddress(companyData?.defaultOriginAddress ?? '');
  }

  function focusField(fieldId: string) {
    const el = document.getElementById(fieldId);
    if (el) {
      el.focus();
      el.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    }
  }

  function handleCreateSubmit(event: FormEvent) {
    event.preventDefault();
    setFeedback(null);

    if (!routeDate) {
      setFeedback({ type: 'error', text: 'Informe a data da rota para criar o rascunho.' });
      focusField('route-date');
      return;
    }

    if (!driverId) {
      setFeedback({
        type: 'error',
        text: 'Selecione um motorista ativo em "Dados da Rota" antes de enviar.',
      });
      focusField('route-driver');
      return;
    }

    if (title.trim().length === 1) {
      setFeedback({
        type: 'error',
        text: 'O título da rota precisa ter pelo menos 2 caracteres ou ficar vazio para geração automática.',
      });
      focusField('route-title');
      return;
    }

    const effectiveOrigin =
      originAddress.trim() ||
      sourceRouteDetail?.route.originAddress?.trim() ||
      companyData?.defaultOriginAddress?.trim() ||
      '';

    if (effectiveOrigin.length < 5) {
      setFeedback({
        type: 'error',
        text: 'Informe um ponto de saída válido (mín. 5 caracteres) ou configure o endereço padrão da empresa.',
      });
      focusField('route-origin');
      return;
    }

    const totalStopsCount =
      (sourceRouteId ? selectedSourceStopIds.length : 0) +
      selectedFixedDeliveryIds.length +
      selectedDeliveryIds.length;
    if (totalStopsCount > 50) {
      setFeedback({
        type: 'error',
        text: `Você selecionou ${totalStopsCount} paradas. Uma rota suporta no máximo 50 paradas.`,
      });
      return;
    }

    createMutation.mutate();
  }

  function handleUpdateMetaSubmit(event: FormEvent) {
    event.preventDefault();
    setFeedback(null);
    updateMetaMutation.mutate();
  }

  const autoGeneratedTitlePreview = `Rota ${formatDateBR(routeDate)}`;
  const sourceStops = sourceRouteDetail?.stops ?? [];
  const totalSelectedStopsCount =
    (sourceRouteId ? selectedSourceStopIds.length : 0) +
    selectedFixedDeliveryIds.length +
    selectedDeliveryIds.length;

  // ==================== MODO CRIAÇÃO (/app/rotas/nova) ====================
  if (isCreateMode) {
    return (
      <AppShell
        contextLabel="PLANEJAMENTO"
        sectionTag="NOVA ROTA (RASCUNHO)"
        title="CRIAR ROTA"
        subtitle="Reutilize uma Rota Padrão/anterior para preencher tudo automaticamente ou monte uma nova selecionando entregas disponíveis. Título é opcional."
        navItems={MANAGER_NAV_ITEMS}
        actions={
          <Button variant="outline" size="compact" onClick={() => navigate('/app/rotas')}>
            <ArrowLeft className="w-4 h-4" />
            Voltar
          </Button>
        }
      >
        <form onSubmit={handleCreateSubmit} noValidate className="space-y-8">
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

          {/* Bloco 1: Reutilizar Rota Padrão ou Anterior */}
          <section className="surface-panel p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <MonoLabel dotColor={sourceRouteId ? 'green' : undefined}>
                  REUTILIZAR ROTA PADRÃO OU ANTERIOR (OPCIONAL)
                </MonoLabel>
                <p className="mt-1 text-xs text-[var(--fg-muted)]">
                  Escolha uma rota salva para preencher automaticamente título, motorista, ponto de
                  saída, observações e recriar as paradas preservando o histórico original.
                </p>
              </div>

              {sourceRouteId && (
                <Button
                  type="button"
                  variant="outline"
                  size="compact"
                  onClick={handleClearSourceRoute}
                >
                  <X className="w-3.5 h-3.5" />
                  Limpar modelo
                </Button>
              )}
            </div>

            {loadingReusableRoutes ? (
              <p className="py-3 font-mono-tech text-xs text-[var(--fg-muted)]">
                CARREGANDO ROTAS DISPONÍVEIS PARA REUTILIZAÇÃO...
              </p>
            ) : reusableRoutes.length === 0 ? (
              <div className="surface-inset p-4 text-xs text-[var(--fg-muted)]">
                Ainda não há rotas salvas para reutilizar. Crie sua primeira rota abaixo e marque a
                opção <strong>Salvar como Rota Padrão</strong> para reutilizá-la nos próximos dias.
              </div>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setReuseFilterTab('standard')}
                      className={`font-mono-tech h-[34px] px-3 rounded-[4px] text-[11px] inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        effectiveReuseTab === 'standard'
                          ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] font-semibold'
                          : 'bg-[var(--bg-surface-subtle)] text-[var(--fg-muted)] hover:text-[var(--fg-primary)]'
                      }`}
                    >
                      <Star className="w-3.5 h-3.5" />
                      {`ROTAS PADRÃO (${standardRoutes.length})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => setReuseFilterTab('all')}
                      className={`font-mono-tech h-[34px] px-3 rounded-[4px] text-[11px] inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        effectiveReuseTab === 'all'
                          ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] font-semibold'
                          : 'bg-[var(--bg-surface-subtle)] text-[var(--fg-muted)] hover:text-[var(--fg-primary)]'
                      }`}
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {`TODAS AS ROTAS (${reusableRoutes.length})`}
                    </button>
                  </div>

                  {reusableRoutes.length > 3 && (
                    <input
                      type="text"
                      value={reuseSearch}
                      onChange={(e) => setReuseSearch(e.target.value)}
                      placeholder="Buscar rota para reutilizar..."
                      aria-label="Buscar rota para reutilizar"
                      className="h-[36px] px-3 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] text-sm text-[var(--fg-primary)] focus:outline-none focus:border-[var(--fg-primary)]"
                    />
                  )}
                </div>

                {filteredReusableRoutes.length === 0 ? (
                  <div className="surface-inset p-4 text-xs text-[var(--fg-muted)]">
                    {effectiveReuseTab === 'standard'
                      ? 'Nenhuma rota marcada como Padrão ainda. Clique em "Todas as Rotas" ou marque uma rota existente como padrão.'
                      : 'Nenhuma rota encontrada para o termo buscado.'}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[240px] overflow-y-auto modal-scroll pr-1.5">
                    {filteredReusableRoutes.map((item) => {
                      const isSelected = sourceRouteId === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectSourceRoute(item.id)}
                          aria-pressed={isSelected}
                          className={`text-left p-3.5 rounded-[8px] transition-all cursor-pointer ${
                            isSelected
                              ? 'surface-card bg-[var(--bg-surface-elevated)] ring-1 ring-[var(--fg-primary)]/50'
                              : 'surface-card-interactive'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-sm font-bold truncate">{item.title}</span>
                                {item.isStandard && (
                                  <span className="font-mono-tech text-[10px] inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[4px] bg-[#c98a1a]/16 text-[#e0a236]">
                                    <Star className="w-2.5 h-2.5 fill-current" />
                                    PADRÃO
                                  </span>
                                )}
                              </div>
                              <p className="mt-1 text-xs text-[var(--fg-muted)] truncate">
                                {formatDateBR(item.routeDate)} · {item.driver.name} ·{' '}
                                {item.counts.total} parada{item.counts.total === 1 ? '' : 's'}
                              </p>
                            </div>
                            <span
                              className={`font-mono-tech text-[10px] px-2 py-1 rounded-[4px] shrink-0 ${
                                isSelected
                                  ? 'bg-[#2f7d4c]/20 text-[#4caf71]'
                                  : 'bg-[var(--bg-surface-subtle)] text-[var(--fg-muted)]'
                              }`}
                            >
                              {isSelected ? 'EM USO' : 'USAR'}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Prévia das paradas da rota reutilizada */}
                {sourceRouteId && (
                  <div className="surface-inset p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <MonoLabel dotColor="green">
                          {loadingSourceRoute
                            ? 'CARREGANDO PARADAS DA ROTA SELECIONADA...'
                            : `PARADAS DA ROTA REUTILIZADA (${selectedSourceStopIds.length} DE ${sourceStops.length} SELECIONADA${
                                selectedSourceStopIds.length === 1 ? '' : 'S'
                              })`}
                        </MonoLabel>
                        <p className="mt-1 text-xs text-[var(--fg-muted)]">
                          As paradas marcadas serão recriadas como novas entregas pendentes nesta
                          rota (mantendo coordenadas e ordem), sem alterar o histórico da rota
                          original.
                        </p>
                      </div>
                      {sourceStops.length > 0 && (
                        <Button
                          type="button"
                          variant="outline"
                          size="compact"
                          onClick={() =>
                            setSelectedSourceStopIds(
                              selectedSourceStopIds.length === sourceStops.length
                                ? []
                                : sourceStops.map((s) => s.id)
                            )
                          }
                        >
                          {selectedSourceStopIds.length === sourceStops.length
                            ? 'Desmarcar todas'
                            : 'Marcar todas'}
                        </Button>
                      )}
                    </div>

                    {sourceRouteError && (
                      <p className="text-xs text-[#ff3b30]">
                        Não foi possível carregar as paradas da rota selecionada.
                      </p>
                    )}

                    {!loadingSourceRoute && !sourceRouteError && sourceStops.length === 0 && (
                      <p className="text-xs text-[var(--fg-muted)]">
                        A rota escolhida não possui paradas cadastradas; os dados gerais foram
                        copiados acima e você pode selecionar entregas disponíveis abaixo.
                      </p>
                    )}

                    {!loadingSourceRoute && sourceStops.length > 0 && (
                      <div className="space-y-1.5 max-h-[240px] overflow-y-auto modal-scroll pr-1.5">
                        {sourceStops.map((stop) => {
                          const checked = selectedSourceStopIds.includes(stop.id);
                          return (
                            <label
                              key={stop.id}
                              className={`p-2.5 rounded-[6px] flex items-start gap-2.5 cursor-pointer transition-colors ${
                                checked
                                  ? 'bg-[var(--bg-surface-elevated)]'
                                  : 'bg-[var(--bg-surface)]/50 opacity-70'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleSourceStopSelection(stop.id)}
                                className="mt-0.5 w-4 h-4 accent-[#f9f4eb]"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono-tech text-[10px] text-[var(--fg-muted)] tabular-nums">
                                    #{String(stop.sequenceOrder).padStart(2, '0')}
                                  </span>
                                  <span className="text-xs font-semibold">
                                    {stop.delivery.recipientName}
                                  </span>
                                  {stop.delivery.isStandard && (
                                    <span className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded-[4px] bg-[var(--bg-surface-subtle)] text-[var(--fg-muted)]">
                                      ENTREGA PADRÃO
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-[var(--fg-muted)] truncate">
                                  {stop.delivery.addressText}
                                </p>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </section>

          <section className="surface-panel p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <MonoLabel>DADOS DA ROTA</MonoLabel>
              <span className="font-mono-tech text-[10px] text-[var(--fg-muted)]">
                OBRIGATÓRIOS: DATA E MOTORISTA · TÍTULO OPCIONAL
              </span>
            </div>

            {inactiveDriverNotice && (
              <div
                role="status"
                className="rounded-[6px] px-3.5 py-2.5 bg-[#c98a1a]/14 text-xs text-[#e0a236]"
              >
                {inactiveDriverNotice}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-6">
                <Field
                  id="route-title"
                  label="TÍTULO / TURNO DA ROTA (OPCIONAL)"
                  placeholder={`Automático: ${autoGeneratedTitlePreview}`}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  hint={`Se ficar vazio, será salvo automaticamente como "${autoGeneratedTitlePreview}".`}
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
                  onChange={(e) => {
                    setDriverId(e.target.value);
                    setInactiveDriverNotice(null);
                  }}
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

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
              <div className="md:col-span-7">
                <Field
                  id="route-origin"
                  label="PONTO DE SAÍDA (PADRÃO DA EMPRESA SOBRESCREVÍVEL)"
                  placeholder="Ex.: Av. Recanto das Emas, Quadra 201 - Brasília - DF"
                  value={originAddress}
                  onChange={(e) => setOriginAddress(e.target.value)}
                  hint="Herdado automaticamente da base da empresa (ou da rota reutilizada); ajuste apenas se precisar sair de outro local."
                />
              </div>

              <div className="md:col-span-5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-1 gap-2.5 md:pt-5">
                <label className="flex items-center gap-3 h-[44px] px-3.5 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] cursor-pointer select-none">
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

                <label className="flex items-center gap-3 h-[44px] px-3.5 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] cursor-pointer select-none">
                  <input
                    id="route-is-standard"
                    type="checkbox"
                    checked={isStandardRoute}
                    onChange={(e) => setIsStandardRoute(e.target.checked)}
                    className="w-4 h-4 accent-[#f9f4eb]"
                  />
                  <Star
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isStandardRoute ? 'text-[#e0a236] fill-current' : 'text-[var(--fg-muted)]'
                    }`}
                  />
                  <span className="text-xs font-mono-tech text-[var(--fg-primary)]">
                    SALVAR COMO ROTA PADRÃO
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

          {/* Bloco de Entregas Fixas Reutilizáveis (Catálogo permanente de unidades — RN-020) */}
          {(loadingFixedDeliveries || fixedDeliveries.length > 0) && (
            <section className="surface-panel p-5 sm:p-6 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <MonoLabel dotColor={selectedFixedDeliveryIds.length > 0 ? 'green' : 'amber'}>
                    {`ENTREGAS FIXAS REUTILIZÁVEIS (${selectedFixedDeliveryIds.length} DE ${fixedDeliveries.length} SELECIONADA${
                      selectedFixedDeliveryIds.length === 1 ? '' : 'S'
                    })`}
                  </MonoLabel>
                  <p className="mt-1 text-xs text-[var(--fg-muted)]">
                    Selecione as unidades fixas que serão atendidas hoje. Elas nunca somem após o
                    encerramento da rota e ficam sempre disponíveis para montar os próximos dias da
                    semana.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {fixedDeliveryRegions.length > 0 && (
                    <select
                      aria-label="Filtrar entregas fixas por região"
                      value={fixedDeliveryRegion}
                      onChange={(e) => setFixedDeliveryRegion(e.target.value)}
                      className="h-[38px] px-3 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] text-xs font-mono-tech text-[var(--fg-primary)] focus:outline-none focus:border-[var(--fg-primary)]"
                    >
                      <option value="">{`Todas as regiões (${fixedDeliveries.length})`}</option>
                      {fixedDeliveryRegions.map((reg) => (
                        <option key={reg.name} value={reg.name}>
                          {`${reg.name} (${reg.count})`}
                        </option>
                      ))}
                    </select>
                  )}

                  <input
                    type="text"
                    value={fixedDeliverySearch}
                    onChange={(e) => setFixedDeliverySearch(e.target.value)}
                    placeholder="Buscar unidade ou região..."
                    aria-label="Filtrar entregas fixas"
                    className="h-[38px] px-3 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] text-sm text-[var(--fg-primary)] focus:outline-none focus:border-[var(--fg-primary)]"
                  />

                  {filteredFixedDeliveries.length > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="compact"
                      onClick={selectAllVisibleFixedDeliveries}
                    >
                      {filteredFixedDeliveries.every((item) =>
                        selectedFixedDeliveryIds.includes(item.id)
                      )
                        ? 'Desmarcar visíveis'
                        : fixedDeliveryRegion
                          ? 'Selecionar região'
                          : 'Selecionar visíveis'}
                    </Button>
                  )}

                  {selectedFixedDeliveryIds.length > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="compact"
                      onClick={() => setSelectedFixedDeliveryIds([])}
                    >
                      <X className="w-3.5 h-3.5" />
                      Limpar fixas
                    </Button>
                  )}
                </div>
              </div>

              {loadingFixedDeliveries ? (
                <p className="py-6 font-mono-tech text-xs text-[var(--fg-muted)]">
                  CARREGANDO ENTREGAS FIXAS...
                </p>
              ) : filteredFixedDeliveries.length === 0 ? (
                <div className="surface-inset p-5 text-center text-xs text-[var(--fg-muted)]">
                  Nenhuma entrega fixa encontrada para o filtro informado.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-[380px] overflow-y-auto modal-scroll pr-1.5">
                  {filteredFixedDeliveries.map((item) => {
                    const checked = selectedFixedDeliveryIds.includes(item.id);
                    return (
                      <label
                        key={item.id}
                        className={`p-3 rounded-[8px] flex items-start gap-3 cursor-pointer transition-all ${
                          checked
                            ? 'surface-card bg-[var(--bg-surface-elevated)] ring-1 ring-[var(--fg-primary)]/45'
                            : 'surface-card-interactive'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleFixedDeliverySelection(item.id)}
                          className="mt-1 w-4 h-4 accent-[#f9f4eb]"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-semibold">{item.recipientName}</span>
                            {item.region && (
                              <span className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded-[4px] bg-[var(--bg-surface-subtle)] text-[var(--fg-muted)]">
                                {item.region}
                              </span>
                            )}
                            {!item.geocoded && (
                              <span className="font-mono-tech text-[10px] inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[4px] bg-[#c98a1a]/14 text-[#e0a236]">
                                <MapPinOff className="w-3 h-3" />
                                A CONFIRMAR
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-[var(--fg-muted)]">{item.addressText}</p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </section>
          )}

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
                  vinculadas. Você pode combinar com uma rota reutilizada ou usar somente estas
                  entregas (limite de 50 paradas).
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
                  Você pode reutilizar uma Rota Padrão acima, criar o rascunho vazio agora e
                  adicionar entregas depois, ou cadastrar entregas primeiro.
                </p>
              </div>
            ) : (
              <div className="space-y-2 max-h-[380px] overflow-y-auto modal-scroll pr-1.5">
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

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
            <p className="font-mono-tech text-[11px] text-[var(--fg-muted)] tabular-nums">
              {totalSelectedStopsCount > 0
                ? `${totalSelectedStopsCount} PARADA${totalSelectedStopsCount === 1 ? '' : 'S'} NA NOVA ROTA${
                    [
                      sourceRouteId && selectedSourceStopIds.length > 0
                        ? `${selectedSourceStopIds.length} REUTILIZADA${
                            selectedSourceStopIds.length === 1 ? '' : 'S'
                          }`
                        : null,
                      selectedFixedDeliveryIds.length > 0
                        ? `${selectedFixedDeliveryIds.length} FIXA${
                            selectedFixedDeliveryIds.length === 1 ? '' : 'S'
                          }`
                        : null,
                      selectedDeliveryIds.length > 0
                        ? `${selectedDeliveryIds.length} AVULSA${
                            selectedDeliveryIds.length === 1 ? '' : 'S'
                          }`
                        : null,
                    ].filter(Boolean).length > 0
                      ? ` (${[
                          sourceRouteId && selectedSourceStopIds.length > 0
                            ? `${selectedSourceStopIds.length} REUTILIZADA${
                                selectedSourceStopIds.length === 1 ? '' : 'S'
                              }`
                            : null,
                          selectedFixedDeliveryIds.length > 0
                            ? `${selectedFixedDeliveryIds.length} FIXA${
                                selectedFixedDeliveryIds.length === 1 ? '' : 'S'
                              }`
                            : null,
                          selectedDeliveryIds.length > 0
                            ? `${selectedDeliveryIds.length} AVULSA${
                                selectedDeliveryIds.length === 1 ? '' : 'S'
                              }`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' + ')})`
                      : ''
                  }`
                : 'RASCUNHO VAZIO (VOCÊ PODE INCLUIR PARADAS DEPOIS)'}
            </p>
            <div className="flex flex-wrap items-center justify-end gap-3">
              <Button type="button" variant="outline" onClick={() => navigate('/app/rotas')}>
                Cancelar
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                <Check className="w-4 h-4" />
                {createMutation.isPending ? 'Criando Rascunho...' : 'Criar Rascunho da Rota'}
              </Button>
            </div>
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
    toggleStandardMutation.isPending ||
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

          {route && (
            <Button
              variant="outline"
              size="compact"
              disabled={isAnyMutationRunning}
              onClick={() => {
                setFeedback(null);
                toggleStandardMutation.mutate(!route.isStandard);
              }}
            >
              <Star
                className={`w-4 h-4 ${
                  route.isStandard ? 'text-[#e0a236] fill-current' : ''
                }`}
              />
              {route.isStandard ? 'Rota Padrão' : 'Tornar Padrão'}
            </Button>
          )}

          {route && (
            <Button
              variant="outline"
              size="compact"
              onClick={() => navigate(`/app/rotas/nova?reuseRoute=${route.id}`)}
            >
              <Copy className="w-4 h-4" />
              Reutilizar
            </Button>
          )}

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
            {route.isStandard && (
              <span className="font-mono-tech text-[11px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-[#c98a1a]/16 text-[#e0a236]">
                <Star className="w-3 h-3 fill-current" />
                ROTA PADRÃO REUTILIZÁVEL
              </span>
            )}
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
                      <div className="sm:col-span-4 space-y-2">
                        <label className="flex items-center gap-2.5 h-[42px] px-3 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={returnToBase}
                            onChange={(e) => setReturnToBase(e.target.checked)}
                            className="w-4 h-4 accent-[#f9f4eb]"
                          />
                          <span className="font-mono-tech text-[11px]">RETORNO À BASE</span>
                        </label>
                        <label className="flex items-center gap-2.5 h-[42px] px-3 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={isStandardRoute}
                            onChange={(e) => setIsStandardRoute(e.target.checked)}
                            className="w-4 h-4 accent-[#f9f4eb]"
                          />
                          <Star
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isStandardRoute
                                ? 'text-[#e0a236] fill-current'
                                : 'text-[var(--fg-muted)]'
                            }`}
                          />
                          <span className="font-mono-tech text-[11px]">ROTA PADRÃO</span>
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

      {/* Modal: Adicionar Entrega Disponível ou Fixa (Rascunho ou Rota Ativa — RF-008 / RF-011 / RN-020) */}
      <Modal
        open={addStopModalOpen}
        onClose={() => setAddStopModalOpen(false)}
        title={isActiveRoute ? 'Incluir Entrega na Rota Ativa' : 'Adicionar Entrega à Rota'}
        tag={isActiveRoute ? 'IMPREVISTO • ENTREGA URGENTE' : 'ENTREGAS FIXAS E LIVRES'}
        footer={
          <div className="flex justify-end">
            <Button
              type="button"
              variant="outline"
              size="compact"
              onClick={() => setAddStopModalOpen(false)}
            >
              Fechar
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {isActiveRoute && (
            <p className="text-xs text-[var(--fg-muted)]">
              A entrega selecionada entrará no final da sequência como <strong>Em Rota</strong> e
              ficará imediatamente visível para <strong>{route?.driver.name}</strong>. Você pode
              reordená-la em seguida.
            </p>
          )}

          {fixedDeliveries.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setModalStopTab('fixed')}
                className={`font-mono-tech h-[34px] px-3 rounded-[4px] text-[11px] cursor-pointer transition-colors ${
                  effectiveModalStopTab === 'fixed'
                    ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] font-semibold'
                    : 'bg-[var(--bg-surface-subtle)] text-[var(--fg-muted)] hover:text-[var(--fg-primary)]'
                }`}
              >
                {`ENTREGAS FIXAS (${fixedDeliveries.length})`}
              </button>
              <button
                type="button"
                onClick={() => setModalStopTab('available')}
                className={`font-mono-tech h-[34px] px-3 rounded-[4px] text-[11px] cursor-pointer transition-colors ${
                  effectiveModalStopTab === 'available'
                    ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] font-semibold'
                    : 'bg-[var(--bg-surface-subtle)] text-[var(--fg-muted)] hover:text-[var(--fg-primary)]'
                }`}
              >
                {`AVULSAS LIVRES (${availableDeliveries.length})`}
              </button>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={modalDeliverySearch}
              onChange={(e) => setModalDeliverySearch(e.target.value)}
              placeholder={
                effectiveModalStopTab === 'fixed'
                  ? 'Buscar unidade fixa, região ou endereço...'
                  : 'Buscar destinatário, endereço ou pedido...'
              }
              className="flex-1 h-[42px] px-3.5 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] text-[var(--fg-primary)] text-sm focus:outline-none focus:border-[var(--fg-primary)]"
            />
            {effectiveModalStopTab === 'fixed' && fixedDeliveryRegions.length > 0 && (
              <select
                aria-label="Filtrar região no modal"
                value={modalFixedRegion}
                onChange={(e) => setModalFixedRegion(e.target.value)}
                className="h-[42px] px-3 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] text-xs font-mono-tech text-[var(--fg-primary)] focus:outline-none focus:border-[var(--fg-primary)]"
              >
                <option value="">Todas as regiões</option>
                {fixedDeliveryRegions.map((reg) => (
                  <option key={reg.name} value={reg.name}>
                    {`${reg.name} (${reg.count})`}
                  </option>
                ))}
              </select>
            )}
          </div>

          {effectiveModalStopTab === 'fixed' ? (
            loadingFixedDeliveries ? (
              <p className="py-6 font-mono-tech text-xs text-[var(--fg-muted)]">CARREGANDO...</p>
            ) : filteredFixedDeliveries.length === 0 ? (
              <p className="py-6 text-sm text-[var(--fg-muted)] text-center">
                Nenhuma entrega fixa encontrada para o filtro informado.
              </p>
            ) : (
              <div className="space-y-2 max-h-[340px] overflow-y-auto modal-scroll pr-1.5">
                {filteredFixedDeliveries.map((f) => (
                  <div
                    key={f.id}
                    className="surface-inset p-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm font-semibold truncate">{f.recipientName}</p>
                        {f.region && (
                          <span className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded-[4px] bg-[var(--bg-surface-subtle)] text-[var(--fg-muted)]">
                            {f.region}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--fg-muted)] truncate">{f.addressText}</p>
                    </div>
                    <Button
                      variant="outline"
                      size="compact"
                      disabled={addFixedStopMutation.isPending}
                      onClick={() => addFixedStopMutation.mutate(f.id)}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Incluir
                    </Button>
                  </div>
                ))}
              </div>
            )
          ) : loadingDeliveries ? (
            <p className="py-6 font-mono-tech text-xs text-[var(--fg-muted)]">CARREGANDO...</p>
          ) : filteredAvailableDeliveries.length === 0 ? (
            <p className="py-6 text-sm text-[var(--fg-muted)] text-center">
              Nenhuma entrega disponível livre para alocação.
            </p>
          ) : (
            <div className="space-y-2 max-h-[340px] overflow-y-auto modal-scroll pr-1.5">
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
