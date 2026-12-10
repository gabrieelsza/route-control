import { prisma } from '../config/prisma.js';
import { geocodingService } from '../providers/geocoding/geocodingService.js';
import type { RoutingProvider, RoutingStopInput } from '../providers/routing/routingProvider.js';
import { routingService } from '../providers/routing/routingService.js';
import { routeRepository, type RouteDetailRecord } from '../repositories/routeRepository.js';
import { tenantRepository } from '../repositories/tenantRepository.js';
import type {
  AddRouteStopInput,
  ChangeRouteDriverInput,
  CloseRouteInput,
  CreateRouteInput,
  ListRoutesQuery,
  ReorderRouteStopsInput,
  UpdateRouteInput,
  UpdateRouteNotesInput,
  UpdateRouteStandardInput,
} from '../schemas/routeSchema.js';
import { AppError } from '../utils/errors.js';
import { assertRouteTransition } from '../utils/stateMachine.js';
import { sseHub } from './sseHub.js';
import { computeTrackingSignal, extractLatestStopExecutedAt } from './trackingService.js';
import { trackingWsHub } from './trackingWsHub.js';

const MAX_STOPS_PER_ROUTE = 50; // TRD §6

function formatRouteDateBR(routeDate: string): string {
  const parts = routeDate.split('-');
  if (parts.length !== 3) return routeDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function computeStopCounts(stops: Array<{ status: string }>) {
  let completed = 0;
  let failed = 0;
  let pending = 0;
  for (const s of stops) {
    if (s.status === 'COMPLETED') completed += 1;
    else if (s.status === 'FAILED') failed += 1;
    else if (s.status === 'PENDING') pending += 1;
  }
  return {
    total: stops.length,
    completed,
    failed,
    pending,
  };
}

function serializeRouteMeta(route: {
  id: string;
  tenantId: string;
  driverId: string;
  title: string;
  routeDate: string;
  status: string;
  originAddress: string;
  originLat: number | null;
  originLng: number | null;
  returnToBase: boolean;
  isStandard: boolean;
  notes: string | null;
  trackingConsentStatus: string;
  trackingConsentUpdatedAt: Date | null;
  lastLocationLat: number | null;
  lastLocationLng: number | null;
  lastLocationAt: Date | null;
  estimatedDistanceMeters: number | null;
  estimatedDurationSeconds: number | null;
  baselineDistanceMeters: number | null;
  estimatedSavingsMeters: number | null;
  publishedAt: Date | null;
  startedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  driver: {
    id: string;
    name: string;
    phone?: string | null;
    vehicleInfo: string | null;
    active: boolean;
  };
  stops: Array<{ status: string; executedAt?: Date | null }>;
}) {
  const baseline = route.baselineDistanceMeters;
  const savings = route.estimatedSavingsMeters;
  const savingsPercent =
    baseline && baseline > 0 && savings !== null && savings > 0
      ? Math.round((savings / baseline) * 1000) / 10
      : 0;

  const signal = computeTrackingSignal({
    routeStatus: route.status,
    trackingConsentStatus: route.trackingConsentStatus,
    startedAt: route.startedAt,
    lastLocationAt: route.lastLocationAt,
    lastStopExecutedAt: extractLatestStopExecutedAt(
      route.stops.map((s) => ({ executedAt: s.executedAt ?? null }))
    ),
  });

  return {
    id: route.id,
    tenantId: route.tenantId,
    driverId: route.driverId,
    driver: route.driver,
    title: route.title,
    routeDate: route.routeDate,
    status: route.status,
    originAddress: route.originAddress,
    originLat: route.originLat,
    originLng: route.originLng,
    returnToBase: route.returnToBase,
    isStandard: route.isStandard,
    notes: route.notes,
    trackingConsentStatus: route.trackingConsentStatus,
    tracking: {
      consentStatus: route.trackingConsentStatus,
      consentUpdatedAt: route.trackingConsentUpdatedAt,
      lastLocationAt: route.lastLocationAt,
      signalState: signal.signalState,
      inactiveMinutes: signal.inactiveMinutes,
      isInactiveAlert: signal.isInactiveAlert,
      inactivityThresholdMinutes: signal.inactivityThresholdMinutes,
    },
    estimatedDistanceMeters: route.estimatedDistanceMeters,
    estimatedDurationSeconds: route.estimatedDurationSeconds,
    baselineDistanceMeters: route.baselineDistanceMeters,
    estimatedSavingsMeters: route.estimatedSavingsMeters,
    savingsPercent,
    publishedAt: route.publishedAt,
    startedAt: route.startedAt,
    completedAt: route.completedAt,
    counts: computeStopCounts(route.stops),
    createdAt: route.createdAt,
    updatedAt: route.updatedAt,
  };
}

function serializeRouteDetail(record: RouteDetailRecord) {
  return {
    route: serializeRouteMeta(record),
    stops: record.stops.map((stop) => ({
      id: stop.id,
      routeId: stop.routeId,
      deliveryId: stop.deliveryId,
      sequenceOrder: stop.sequenceOrder,
      status: stop.status,
      completedByDriverId: stop.completedByDriverId,
      completedByDriverName: stop.completedByDriver?.name ?? null,
      executedAt: stop.executedAt,
      receiverName: stop.receiverName,
      failureReason: stop.failureReason,
      executionNotes: stop.executionNotes,
      delivery: {
        id: stop.delivery.id,
        recipientName: stop.delivery.recipientName,
        recipientPhone: stop.delivery.recipientPhone,
        addressText: stop.delivery.addressText,
        lat: stop.delivery.lat,
        lng: stop.delivery.lng,
        geocoded: stop.delivery.lat !== null && stop.delivery.lng !== null,
        orderCode: stop.delivery.orderCode,
        isStandard: stop.delivery.isStandard,
        productNotes: stop.delivery.productNotes,
        notes: stop.delivery.notes,
        status: stop.delivery.status,
      },
    })),
  };
}

async function resolveActiveDriver(tenantId: string, driverId: string) {
  const driver = await prisma.user.findFirst({
    where: {
      id: driverId,
      tenantId,
      role: 'DRIVER',
    },
  });

  if (!driver) {
    throw new AppError(404, 'DRIVER_NOT_FOUND', 'Motorista não encontrado nesta empresa.');
  }

  if (!driver.active) {
    throw new AppError(
      409,
      'DRIVER_INACTIVE',
      'Não é possível atribuir um motorista desativado a uma rota.'
    );
  }

  return driver;
}

async function recalculateSequenceEstimates(
  tenantId: string,
  routeId: string,
  options?: { resetBaseline?: boolean; providerOverride?: RoutingProvider }
) {
  const detail = await routeRepository.findDetailById(tenantId, routeId);
  if (!detail) return null;

  if (detail.originLat === null || detail.originLng === null) {
    await prisma.route.update({
      where: { id: routeId },
      data: {
        estimatedDistanceMeters: null,
        estimatedDurationSeconds: null,
        ...(options?.resetBaseline
          ? { baselineDistanceMeters: null, estimatedSavingsMeters: null }
          : {}),
      },
    });
    return routeRepository.findDetailById(tenantId, routeId);
  }

  const geocodedStops: RoutingStopInput[] = detail.stops
    .filter((s) => s.delivery.lat !== null && s.delivery.lng !== null)
    .map((s) => ({
      id: s.id,
      lat: s.delivery.lat!,
      lng: s.delivery.lng!,
    }));

  if (geocodedStops.length === 0) {
    await prisma.route.update({
      where: { id: routeId },
      data: {
        estimatedDistanceMeters: null,
        estimatedDurationSeconds: null,
        ...(options?.resetBaseline
          ? { baselineDistanceMeters: null, estimatedSavingsMeters: null }
          : {}),
      },
    });
    return routeRepository.findDetailById(tenantId, routeId);
  }

  const est = await routingService.estimateSequence(
    {
      origin: { lat: detail.originLat, lng: detail.originLng },
      stops: geocodedStops,
      returnToBase: detail.returnToBase,
    },
    { providerOverride: options?.providerOverride }
  );

  const baseline = options?.resetBaseline
    ? est.estimatedDistanceMeters
    : (detail.baselineDistanceMeters ?? est.estimatedDistanceMeters);

  const savings = options?.resetBaseline
    ? 0
    : Math.max(0, baseline - est.estimatedDistanceMeters);

  await prisma.route.update({
    where: { id: routeId },
    data: {
      estimatedDistanceMeters: est.estimatedDistanceMeters,
      estimatedDurationSeconds: est.estimatedDurationSeconds,
      baselineDistanceMeters: baseline,
      estimatedSavingsMeters: savings,
    },
  });

  return routeRepository.findDetailById(tenantId, routeId);
}

export const routeService = {
  async listRoutes(tenantId: string, query: ListRoutesQuery) {
    const items = await routeRepository.listByTenant(tenantId, query);
    return {
      items: items.map(serializeRouteMeta),
    };
  },

  async getRouteDetail(tenantId: string, routeId: string) {
    const record = await routeRepository.findDetailById(tenantId, routeId);
    if (!record) {
      throw new AppError(404, 'ROUTE_NOT_FOUND', 'Rota não encontrada nesta empresa.');
    }
    return serializeRouteDetail(record);
  },

  /**
   * RF-008 / RN-006 / RN-007 / RN-009 / RN-010:
   * Cria rota em DRAFT, com título opcional (automático se omitido), herança do endereço padrão
   * da empresa ou da rota reutilizada, suporte a Rota Padrão (isStandard) e clonagem segura de
   * paradas ao reutilizar uma rota existente (preservando integralmente o histórico original).
   */
  async createRoute(tenantId: string, userId: string, input: CreateRouteInput) {
    await resolveActiveDriver(tenantId, input.driverId);

    const tenant = await tenantRepository.findById(tenantId);
    if (!tenant) {
      throw new AppError(404, 'TENANT_NOT_FOUND', 'Empresa não encontrada.');
    }

    let sourceRoute: RouteDetailRecord | null = null;
    if (input.sourceRouteId) {
      sourceRoute = await routeRepository.findDetailById(tenantId, input.sourceRouteId);
      if (!sourceRoute) {
        throw new AppError(
          404,
          'SOURCE_ROUTE_NOT_FOUND',
          'Rota selecionada para reutilização não foi encontrada nesta empresa.'
        );
      }
    }

    const clonedStops = sourceRoute
      ? input.sourceStopIds !== undefined
        ? sourceRoute.stops.filter((stop) => input.sourceStopIds!.includes(stop.id))
        : sourceRoute.stops
      : [];

    const resolvedTitle =
      input.title ?? sourceRoute?.title ?? `Rota ${formatRouteDateBR(input.routeDate)}`;

    // RN-007: herda endereço da rota reutilizada ou padrão da empresa se não informado
    const originAddress =
      input.originAddress?.trim() ||
      sourceRoute?.originAddress?.trim() ||
      tenant.defaultOriginAddress?.trim() ||
      '';
    let originLat: number | null = null;
    let originLng: number | null = null;

    if (originAddress.length < 5) {
      throw new AppError(
        400,
        'ORIGIN_ADDRESS_REQUIRED',
        'Informe um ponto de saída válido ou configure o endereço padrão da empresa.'
      );
    }

    const usingSourceOrigin =
      Boolean(sourceRoute) &&
      originAddress === (sourceRoute?.originAddress?.trim() ?? '') &&
      sourceRoute!.originLat !== null &&
      sourceRoute!.originLng !== null;

    const usingTenantDefault =
      originAddress === (tenant.defaultOriginAddress?.trim() ?? '') &&
      tenant.defaultOriginLat !== null &&
      tenant.defaultOriginLng !== null;

    if (usingSourceOrigin) {
      originLat = sourceRoute!.originLat;
      originLng = sourceRoute!.originLng;
    } else if (usingTenantDefault) {
      originLat = tenant.defaultOriginLat;
      originLng = tenant.defaultOriginLng;
    } else {
      const geo = await geocodingService.geocode(originAddress);
      if (geo) {
        originLat = geo.lat;
        originLng = geo.lng;
      }
    }

    const resolvedReturnToBase = input.returnToBase ?? sourceRoute?.returnToBase ?? false;
    const resolvedNotes = input.notes !== undefined ? input.notes : (sourceRoute?.notes ?? null);
    const fixedDeliveryIds = input.fixedDeliveryIds ?? [];

    if (clonedStops.length + fixedDeliveryIds.length + input.deliveryIds.length > MAX_STOPS_PER_ROUTE) {
      throw new AppError(
        400,
        'MAX_STOPS_EXCEEDED',
        `Uma rota suporta no máximo ${MAX_STOPS_PER_ROUTE} paradas no MVP.`
      );
    }

    const createdRouteId = await prisma.$transaction(async (tx) => {
      // RN-020: valida todas as entregas fixas selecionadas dentro da transação
      const fixedDeliveryById = new Map<
        string,
        {
          id: string;
          recipientName: string;
          recipientPhone: string | null;
          addressText: string;
          addressNormalized: string;
          lat: number | null;
          lng: number | null;
          orderCode: string | null;
          isStandard: boolean;
          productNotes: string | null;
          notes: string | null;
          active: boolean;
        }
      >();

      if (fixedDeliveryIds.length > 0) {
        const fixedRecords = await tx.fixedDelivery.findMany({
          where: {
            tenantId,
            id: { in: fixedDeliveryIds },
          },
        });

        if (fixedRecords.length !== fixedDeliveryIds.length) {
          throw new AppError(
            404,
            'FIXED_DELIVERY_NOT_FOUND',
            'Uma ou mais entregas fixas selecionadas não pertencem a esta empresa.'
          );
        }

        for (const record of fixedRecords) {
          if (!record.active) {
            throw new AppError(
              409,
              'FIXED_DELIVERY_INACTIVE',
              `A entrega fixa "${record.recipientName}" está inativa e não pode ser adicionada à rota.`
            );
          }
          fixedDeliveryById.set(record.id, record);
        }
      }

      // RN-006: valida todas as entregas avulsas selecionadas dentro da transação
      if (input.deliveryIds.length > 0) {
        const deliveries = await tx.delivery.findMany({
          where: {
            tenantId,
            id: { in: input.deliveryIds },
          },
        });

        if (deliveries.length !== input.deliveryIds.length) {
          throw new AppError(
            404,
            'DELIVERY_NOT_FOUND',
            'Uma ou mais entregas selecionadas não pertencem a esta empresa.'
          );
        }

        const byId = new Map(deliveries.map((d) => [d.id, d]));

        for (const deliveryId of input.deliveryIds) {
          const delivery = byId.get(deliveryId)!;
          if (delivery.currentRouteId !== null) {
            throw new AppError(
              409,
              'DELIVERY_ALREADY_ALLOCATED',
              `A entrega para "${delivery.recipientName}" já está vinculada a outra rota ativa.`
            );
          }
          if (delivery.status !== 'PENDING' && delivery.status !== 'FAILED') {
            throw new AppError(
              409,
              'DELIVERY_UNAVAILABLE',
              `A entrega para "${delivery.recipientName}" não está disponível para alocação (status atual: ${delivery.status}).`
            );
          }
        }
      }

      const route = await tx.route.create({
        data: {
          tenantId,
          driverId: input.driverId,
          title: resolvedTitle,
          routeDate: input.routeDate,
          status: 'DRAFT',
          originAddress,
          originLat,
          originLng,
          returnToBase: resolvedReturnToBase,
          isStandard: input.isStandard ?? false,
          notes: resolvedNotes,
        },
      });

      let nextSequenceOrder = 1;

      // Clona paradas da rota reutilizada como novas entregas PENDING, preservando o histórico original
      for (const sourceStop of clonedStops) {
        const src = sourceStop.delivery;
        const clonedDelivery = await tx.delivery.create({
          data: {
            tenantId,
            recipientName: src.recipientName,
            recipientPhone: src.recipientPhone,
            addressText: src.addressText,
            addressNormalized: src.addressNormalized,
            lat: src.lat,
            lng: src.lng,
            orderCode: src.orderCode,
            isStandard: src.isStandard,
            productNotes: src.productNotes,
            notes: src.notes,
            status: 'PENDING',
            currentRouteId: route.id,
          },
        });

        await tx.routeStop.create({
          data: {
            tenantId,
            routeId: route.id,
            deliveryId: clonedDelivery.id,
            sequenceOrder: nextSequenceOrder++,
            status: 'PENDING',
          },
        });
      }

      // RN-020: clona entregas fixas selecionadas como novas entregas PENDING sem alterar o catálogo fixo
      for (const fixedId of fixedDeliveryIds) {
        const fixed = fixedDeliveryById.get(fixedId);
        if (!fixed) continue;

        const clonedFromFixed = await tx.delivery.create({
          data: {
            tenantId,
            recipientName: fixed.recipientName,
            recipientPhone: fixed.recipientPhone,
            addressText: fixed.addressText,
            addressNormalized: fixed.addressNormalized,
            lat: fixed.lat,
            lng: fixed.lng,
            orderCode: fixed.orderCode,
            isStandard: fixed.isStandard,
            productNotes: fixed.productNotes,
            notes: fixed.notes,
            status: 'PENDING',
            currentRouteId: route.id,
          },
        });

        await tx.routeStop.create({
          data: {
            tenantId,
            routeId: route.id,
            deliveryId: clonedFromFixed.id,
            sequenceOrder: nextSequenceOrder++,
            status: 'PENDING',
          },
        });
      }

      for (let i = 0; i < input.deliveryIds.length; i++) {
        const deliveryId = input.deliveryIds[i];
        const current = await tx.delivery.findFirst({
          where: { id: deliveryId, tenantId },
        });
        if (!current) continue;

        await tx.routeStop.create({
          data: {
            tenantId,
            routeId: route.id,
            deliveryId,
            sequenceOrder: nextSequenceOrder++,
            status: 'PENDING',
          },
        });

        // RN-006 / RF-007: se era FAILED, volta para PENDING registrando log e preservando tentativas anteriores
        if (current.status === 'FAILED') {
          await tx.deliveryStatusLog.create({
            data: {
              tenantId,
              deliveryId,
              routeId: route.id,
              changedByUserId: userId,
              previousStatus: 'FAILED',
              newStatus: 'PENDING',
              notes: 'Reagendada em nova rota.',
            },
          });
        }

        await tx.delivery.update({
          where: { id: deliveryId },
          data: {
            currentRouteId: route.id,
            status: 'PENDING',
          },
        });
      }

      return route.id;
    });

    const refreshed = await recalculateSequenceEstimates(tenantId, createdRouteId, {
      resetBaseline: true,
    });
    if (!refreshed) {
      throw new AppError(404, 'ROUTE_NOT_FOUND', 'Rota não encontrada após criação.');
    }

    return serializeRouteDetail(refreshed);
  },

  /**
   * RF-008: Atualiza metadados de rota em DRAFT.
   */
  async updateDraftRoute(tenantId: string, routeId: string, input: UpdateRouteInput) {
    const existing = await routeRepository.findDetailById(tenantId, routeId);
    if (!existing) {
      throw new AppError(404, 'ROUTE_NOT_FOUND', 'Rota não encontrada nesta empresa.');
    }

    if (existing.status !== 'DRAFT') {
      throw new AppError(
        409,
        'ROUTE_NOT_DRAFT',
        'Apenas rotas em Rascunho permitem editar os dados gerais diretamente.'
      );
    }

    if (input.driverId && input.driverId !== existing.driverId) {
      await resolveActiveDriver(tenantId, input.driverId);
    }

    let originLat: number | null | undefined;
    let originLng: number | null | undefined;
    const originChanged =
      input.originAddress !== undefined && input.originAddress.trim() !== existing.originAddress;

    if (originChanged && input.originAddress) {
      const geo = await geocodingService.geocode(input.originAddress);
      originLat = geo ? geo.lat : null;
      originLng = geo ? geo.lng : null;
    }

    await prisma.route.update({
      where: { id: routeId },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.routeDate !== undefined ? { routeDate: input.routeDate } : {}),
        ...(input.driverId !== undefined ? { driverId: input.driverId } : {}),
        ...(input.originAddress !== undefined ? { originAddress: input.originAddress } : {}),
        ...(originLat !== undefined ? { originLat } : {}),
        ...(originLng !== undefined ? { originLng } : {}),
        ...(input.returnToBase !== undefined ? { returnToBase: input.returnToBase } : {}),
        ...(input.isStandard !== undefined ? { isStandard: input.isStandard } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
    });

    const geometryChanged =
      originChanged ||
      (input.returnToBase !== undefined && input.returnToBase !== existing.returnToBase);

    const updated = geometryChanged
      ? await recalculateSequenceEstimates(tenantId, routeId, { resetBaseline: true })
      : await routeRepository.findDetailById(tenantId, routeId);

    if (!updated) {
      throw new AppError(404, 'ROUTE_NOT_FOUND', 'Rota não encontrada.');
    }

    return serializeRouteDetail(updated);
  },

  /**
   * RF-008 / RF-011 / RN-018 (v1.1):
   * Atualiza observações gerais da rota em DRAFT, PUBLISHED ou IN_PROGRESS.
   * Bloqueia com 409 ROUTE_CLOSED quando a rota já estiver COMPLETED ou CANCELLED.
   * Emite SSE route.updated (changeType: NOTES_UPDATED) quando a rota está ativa.
   */
  async updateRouteNotes(tenantId: string, routeId: string, input: UpdateRouteNotesInput) {
    const existing = await routeRepository.findDetailById(tenantId, routeId);
    if (!existing) {
      throw new AppError(404, 'ROUTE_NOT_FOUND', 'Rota não encontrada nesta empresa.');
    }

    if (existing.status === 'COMPLETED' || existing.status === 'CANCELLED') {
      throw new AppError(
        409,
        'ROUTE_CLOSED',
        'As observações gerais de uma rota encerrada ou cancelada não podem ser alteradas.'
      );
    }

    await prisma.route.update({
      where: { id: routeId },
      data: {
        notes: input.notes,
      },
    });

    if (existing.status === 'PUBLISHED' || existing.status === 'IN_PROGRESS') {
      sseHub.publish(tenantId, 'route.updated', {
        routeId,
        driverId: existing.driverId,
        changeType: 'NOTES_UPDATED',
        timestamp: new Date().toISOString(),
      });
    }

    const updated = await routeRepository.findDetailById(tenantId, routeId);
    if (!updated) {
      throw new AppError(404, 'ROUTE_NOT_FOUND', 'Rota não encontrada.');
    }

    return serializeRouteDetail(updated);
  },

  /**
   * Marca ou desmarca qualquer rota da empresa como Rota Padrão reutilizável.
   */
  async updateRouteStandard(
    tenantId: string,
    routeId: string,
    input: UpdateRouteStandardInput
  ) {
    const existing = await routeRepository.findDetailById(tenantId, routeId);
    if (!existing) {
      throw new AppError(404, 'ROUTE_NOT_FOUND', 'Rota não encontrada nesta empresa.');
    }

    await prisma.route.update({
      where: { id: routeId },
      data: {
        isStandard: input.isStandard,
      },
    });

    const updated = await routeRepository.findDetailById(tenantId, routeId);
    if (!updated) {
      throw new AppError(404, 'ROUTE_NOT_FOUND', 'Rota não encontrada.');
    }

    return serializeRouteDetail(updated);
  },

  /**
   * RF-008 / RF-011 / RN-006:
   * Adiciona uma entrega disponível em rota DRAFT, PUBLISHED ou IN_PROGRESS.
   * Em rotas ativas (PUBLISHED/IN_PROGRESS), a entrega passa imediatamente para IN_ROUTE
   * com registro em delivery_status_logs e aparece na lista do motorista.
   */
  async addStopToRoute(tenantId: string, userId: string, routeId: string, input: AddRouteStopInput) {
    const existing = await routeRepository.findDetailById(tenantId, routeId);
    if (!existing) {
      throw new AppError(404, 'ROUTE_NOT_FOUND', 'Rota não encontrada nesta empresa.');
    }

    if (existing.status === 'COMPLETED' || existing.status === 'CANCELLED') {
      throw new AppError(
        409,
        'ROUTE_CLOSED',
        'Não é possível adicionar paradas a uma rota já concluída ou cancelada.'
      );
    }

    if (existing.stops.length >= MAX_STOPS_PER_ROUTE) {
      throw new AppError(
        400,
        'MAX_STOPS_EXCEEDED',
        `Uma rota suporta no máximo ${MAX_STOPS_PER_ROUTE} paradas no MVP.`
      );
    }

    const isActiveRoute = existing.status === 'PUBLISHED' || existing.status === 'IN_PROGRESS';
    const targetDeliveryStatus = isActiveRoute ? 'IN_ROUTE' : 'PENDING';

    await prisma.$transaction(async (tx) => {
      const nextSequence =
        existing.stops.length > 0
          ? Math.max(...existing.stops.map((s) => s.sequenceOrder)) + 1
          : 1;

      if (input.fixedDeliveryId) {
        const fixed = await tx.fixedDelivery.findFirst({
          where: { id: input.fixedDeliveryId, tenantId },
        });

        if (!fixed) {
          throw new AppError(
            404,
            'FIXED_DELIVERY_NOT_FOUND',
            'Entrega fixa não encontrada nesta empresa.'
          );
        }

        if (!fixed.active) {
          throw new AppError(
            409,
            'FIXED_DELIVERY_INACTIVE',
            `A entrega fixa "${fixed.recipientName}" está inativa.`
          );
        }

        const createdDelivery = await tx.delivery.create({
          data: {
            tenantId,
            recipientName: fixed.recipientName,
            recipientPhone: fixed.recipientPhone,
            addressText: fixed.addressText,
            addressNormalized: fixed.addressNormalized,
            lat: fixed.lat,
            lng: fixed.lng,
            orderCode: fixed.orderCode,
            isStandard: fixed.isStandard,
            productNotes: fixed.productNotes,
            notes: fixed.notes,
            status: targetDeliveryStatus,
            currentRouteId: routeId,
          },
        });

        const createdStop = await tx.routeStop.create({
          data: {
            tenantId,
            routeId,
            deliveryId: createdDelivery.id,
            sequenceOrder: nextSequence,
            status: 'PENDING',
          },
        });

        if (isActiveRoute) {
          await tx.deliveryStatusLog.create({
            data: {
              tenantId,
              deliveryId: createdDelivery.id,
              routeId,
              routeStopId: createdStop.id,
              changedByUserId: userId,
              previousStatus: 'PENDING',
              newStatus: targetDeliveryStatus,
              notes: 'Entrega fixa incluída em rota ativa pelo gestor.',
            },
          });
        }

        return;
      }

      const delivery = await tx.delivery.findFirst({
        where: { id: input.deliveryId!, tenantId },
      });

      if (!delivery) {
        throw new AppError(404, 'DELIVERY_NOT_FOUND', 'Entrega não encontrada nesta empresa.');
      }

      if (delivery.currentRouteId !== null) {
        throw new AppError(
          409,
          'DELIVERY_ALREADY_ALLOCATED',
          `A entrega para "${delivery.recipientName}" já está vinculada a outra rota ativa.`
        );
      }

      if (delivery.status !== 'PENDING' && delivery.status !== 'FAILED') {
        throw new AppError(
          409,
          'DELIVERY_UNAVAILABLE',
          `A entrega para "${delivery.recipientName}" não pode ser adicionada (status atual: ${delivery.status}).`
        );
      }

      const createdStop = await tx.routeStop.create({
        data: {
          tenantId,
          routeId,
          deliveryId: delivery.id,
          sequenceOrder: nextSequence,
          status: 'PENDING',
        },
      });

      if (delivery.status === 'FAILED') {
        await tx.deliveryStatusLog.create({
          data: {
            tenantId,
            deliveryId: delivery.id,
            routeId,
            routeStopId: createdStop.id,
            changedByUserId: userId,
            previousStatus: 'FAILED',
            newStatus: targetDeliveryStatus,
            notes: isActiveRoute
              ? 'Reagendada e incluída em rota ativa pelo gestor.'
              : 'Reagendada em nova rota.',
          },
        });
      } else if (isActiveRoute) {
        await tx.deliveryStatusLog.create({
          data: {
            tenantId,
            deliveryId: delivery.id,
            routeId,
            routeStopId: createdStop.id,
            changedByUserId: userId,
            previousStatus: delivery.status,
            newStatus: targetDeliveryStatus,
            notes: 'Entrega incluída em rota ativa pelo gestor.',
          },
        });
      }

      await tx.delivery.update({
        where: { id: delivery.id },
        data: {
          currentRouteId: routeId,
          status: targetDeliveryStatus,
        },
      });
    });

    const refreshed = await recalculateSequenceEstimates(tenantId, routeId, {
      resetBaseline: existing.status === 'DRAFT',
    });
    if (isActiveRoute) {
      sseHub.publish(tenantId, 'route.updated', {
        routeId,
        driverId: existing.driverId,
        changeType: 'STOP_ADDED',
        timestamp: new Date().toISOString(),
      });
    }
    return serializeRouteDetail(refreshed!);
  },

  /**
   * RF-008 / RF-011 / RN-011:
   * Remove uma parada não concluída de rota DRAFT, PUBLISHED ou IN_PROGRESS e devolve a entrega ao pool livre.
   * Paradas já concluídas (COMPLETED) permanecem inviolavelmente travadas (409 COMPLETED_STOP_LOCKED).
   */
  async removeStopFromRoute(tenantId: string, userId: string, routeId: string, stopId: string) {
    const existing = await routeRepository.findDetailById(tenantId, routeId);
    if (!existing) {
      throw new AppError(404, 'ROUTE_NOT_FOUND', 'Rota não encontrada nesta empresa.');
    }

    if (existing.status === 'COMPLETED' || existing.status === 'CANCELLED') {
      throw new AppError(
        409,
        'ROUTE_CLOSED',
        'Não é possível remover paradas de uma rota já concluída ou cancelada.'
      );
    }

    const stop = existing.stops.find((s) => s.id === stopId);
    if (!stop) {
      throw new AppError(404, 'STOP_NOT_FOUND', 'Parada não encontrada nesta rota.');
    }

    if (stop.status === 'COMPLETED') {
      throw new AppError(
        409,
        'COMPLETED_STOP_LOCKED',
        'Paradas já concluídas permanecem travadas e não podem ser removidas.'
      );
    }

    const isActiveRoute = existing.status === 'PUBLISHED' || existing.status === 'IN_PROGRESS';

    await prisma.$transaction(async (tx) => {
      if (isActiveRoute) {
        // Soft-remove em rotas ativas para preservar trilha de auditoria (RN-011 / RNF-004)
        await tx.routeStop.update({
          where: { id: stop.id },
          data: { status: 'REMOVED' },
        });

        await tx.deliveryStatusLog.create({
          data: {
            tenantId,
            deliveryId: stop.deliveryId,
            routeId,
            routeStopId: stop.id,
            changedByUserId: userId,
            previousStatus: stop.delivery.status,
            newStatus: 'PENDING',
            notes:
              stop.status === 'FAILED'
                ? 'Parada com falha removida de rota ativa pelo gestor e devolvida para reagendamento.'
                : 'Parada pendente removida de rota ativa pelo gestor.',
          },
        });
      } else {
        await tx.routeStop.delete({
          where: { id: stop.id },
        });
      }

      await tx.delivery.update({
        where: { id: stop.deliveryId },
        data: {
          currentRouteId: null,
          status: 'PENDING',
        },
      });

      const remaining = await tx.routeStop.findMany({
        where: { routeId, tenantId, status: { not: 'REMOVED' } },
        orderBy: { sequenceOrder: 'asc' },
      });

      for (let i = 0; i < remaining.length; i++) {
        if (remaining[i].sequenceOrder !== i + 1) {
          await tx.routeStop.update({
            where: { id: remaining[i].id },
            data: { sequenceOrder: i + 1 },
          });
        }
      }
    });

    const refreshed = await recalculateSequenceEstimates(tenantId, routeId, {
      resetBaseline: existing.status === 'DRAFT',
    });
    if (isActiveRoute) {
      sseHub.publish(tenantId, 'route.updated', {
        routeId,
        driverId: existing.driverId,
        changeType: 'STOP_REMOVED',
        timestamp: new Date().toISOString(),
      });
    }
    return serializeRouteDetail(refreshed!);
  },

  /**
   * RF-009 / RN-007 / RN-008:
   * Otimiza a sequência de paradas pendentes da rota com provedor pluggable + fallback local 2-opt,
   * calcula economia estimada em relação à ordem original e persiste a nova sequência.
   */
  async optimizeRoute(
    tenantId: string,
    routeId: string,
    options?: { providerOverride?: RoutingProvider }
  ) {
    let detail = await routeRepository.findDetailById(tenantId, routeId);
    if (!detail) {
      throw new AppError(404, 'ROUTE_NOT_FOUND', 'Rota não encontrada nesta empresa.');
    }

    if (detail.status === 'COMPLETED' || detail.status === 'CANCELLED') {
      throw new AppError(
        409,
        'ROUTE_CLOSED',
        'Não é possível otimizar uma rota já concluída ou cancelada.'
      );
    }

    const lockedStops = detail.stops.filter((s) => s.status === 'COMPLETED');
    const pendingStops = detail.stops.filter((s) => s.status !== 'COMPLETED');

    if (pendingStops.length === 0) {
      throw new AppError(
        409,
        'ROUTE_WITHOUT_STOPS',
        'Adicione ao menos uma parada pendente antes de otimizar a rota.'
      );
    }

    // Tenta geocodificar origem automaticamente caso ainda esteja sem coordenadas
    let originLat = detail.originLat;
    let originLng = detail.originLng;
    if (originLat === null || originLng === null) {
      const geoOrigin = await geocodingService.geocode(detail.originAddress);
      if (geoOrigin) {
        originLat = geoOrigin.lat;
        originLng = geoOrigin.lng;
        await prisma.route.update({
          where: { id: routeId },
          data: { originLat, originLng },
        });
      }
    }

    if (originLat === null || originLng === null) {
      throw new AppError(
        422,
        'MISSING_ORIGIN_COORDINATES',
        'Não foi possível localizar as coordenadas do ponto de saída. Revise o endereço de partida da rota.'
      );
    }

    // Tenta geocodificar paradas sem coordenadas
    const geocodedPending: RoutingStopInput[] = [];
    const ungeocodedStopIds: string[] = [];

    for (const stop of pendingStops) {
      let lat = stop.delivery.lat;
      let lng = stop.delivery.lng;

      if (lat === null || lng === null) {
        const geo = await geocodingService.geocode(stop.delivery.addressText);
        if (geo) {
          lat = geo.lat;
          lng = geo.lng;
          await prisma.delivery.update({
            where: { id: stop.deliveryId },
            data: { lat, lng },
          });
        }
      }

      if (lat !== null && lng !== null) {
        geocodedPending.push({ id: stop.id, lat, lng });
      } else {
        ungeocodedStopIds.push(stop.id);
      }
    }

    if (geocodedPending.length === 0) {
      throw new AppError(
        422,
        'MISSING_STOP_COORDINATES',
        'Nenhuma parada possui coordenadas localizadas para otimização. Revise os endereços das entregas.'
      );
    }

    const opt = await routingService.optimize(
      {
        origin: { lat: originLat, lng: originLng },
        stops: geocodedPending,
        returnToBase: detail.returnToBase,
      },
      {
        providerOverride: options?.providerOverride,
        existingBaselineMeters: detail.baselineDistanceMeters,
      }
    );

    const finalOrderedStopIds = [
      ...lockedStops.map((s) => s.id),
      ...opt.orderedStopIds,
      ...ungeocodedStopIds,
    ];

    await prisma.$transaction(async (tx) => {
      for (let i = 0; i < finalOrderedStopIds.length; i++) {
        await tx.routeStop.update({
          where: { id: finalOrderedStopIds[i] },
          data: { sequenceOrder: i + 1 },
        });
      }

      await tx.route.update({
        where: { id: routeId },
        data: {
          estimatedDistanceMeters: opt.estimatedDistanceMeters,
          estimatedDurationSeconds: opt.estimatedDurationSeconds,
          baselineDistanceMeters: opt.baselineDistanceMeters,
          estimatedSavingsMeters: opt.estimatedSavingsMeters,
        },
      });
    });

    detail = (await routeRepository.findDetailById(tenantId, routeId))!;

    const warnings: string[] = [];
    if (opt.warning) {
      warnings.push(opt.warning);
    }
    if (ungeocodedStopIds.length > 0) {
      warnings.push(
        `${ungeocodedStopIds.length} parada(s) sem coordenadas foram mantidas ao final da lista.`
      );
    }

    return {
      ...serializeRouteDetail(detail),
      optimizationMeta: {
        provider: opt.provider,
        fallbackUsed: opt.fallbackUsed,
        baselineDistanceMeters: opt.baselineDistanceMeters,
        estimatedDistanceMeters: opt.estimatedDistanceMeters,
        estimatedSavingsMeters: opt.estimatedSavingsMeters,
        savingsPercent: opt.savingsPercent,
        estimatedDurationSeconds: opt.estimatedDurationSeconds,
        ungeocodedCount: ungeocodedStopIds.length,
        warning: warnings.length > 0 ? warnings.join(' ') : null,
      },
    };
  },

  /**
   * RF-010 / RN-008 / RN-011:
   * Reordena manualmente paradas pendentes, bloqueando qualquer movimentação de paradas COMPLETED,
   * e recalcula distância/tempo estimados.
   */
  async reorderStops(
    tenantId: string,
    routeId: string,
    input: ReorderRouteStopsInput,
    options?: { providerOverride?: RoutingProvider }
  ) {
    const existing = await routeRepository.findDetailById(tenantId, routeId);
    if (!existing) {
      throw new AppError(404, 'ROUTE_NOT_FOUND', 'Rota não encontrada nesta empresa.');
    }

    if (existing.status === 'COMPLETED' || existing.status === 'CANCELLED') {
      throw new AppError(
        409,
        'ROUTE_CLOSED',
        'Não é possível reordenar paradas de uma rota já concluída ou cancelada.'
      );
    }

    const currentIds = existing.stops.map((s) => s.id);
    const uniqueSubmitted = new Set(input.orderedStopIds);

    if (
      uniqueSubmitted.size !== currentIds.length ||
      input.orderedStopIds.length !== currentIds.length ||
      !currentIds.every((id) => uniqueSubmitted.has(id))
    ) {
      throw new AppError(
        400,
        'INVALID_STOP_ORDER',
        'A lista de paradas enviada deve conter exatamente todas as paradas ativas da rota.'
      );
    }

    // RN-008 / RN-011: paradas COMPLETED não podem mudar de posição
    for (let idx = 0; idx < existing.stops.length; idx++) {
      const stop = existing.stops[idx];
      if (stop.status === 'COMPLETED' && input.orderedStopIds[idx] !== stop.id) {
        throw new AppError(
          409,
          'COMPLETED_STOP_LOCKED',
          'Paradas já concluídas permanecem travadas e não podem ser reordenadas.'
        );
      }
    }

    await prisma.$transaction(async (tx) => {
      for (let i = 0; i < input.orderedStopIds.length; i++) {
        await tx.routeStop.update({
          where: { id: input.orderedStopIds[i] },
          data: { sequenceOrder: i + 1 },
        });
      }
    });

    const refreshed = await recalculateSequenceEstimates(tenantId, routeId, {
      resetBaseline: false,
      providerOverride: options?.providerOverride,
    });

    if (existing.status === 'PUBLISHED' || existing.status === 'IN_PROGRESS') {
      sseHub.publish(tenantId, 'route.updated', {
        routeId,
        driverId: existing.driverId,
        changeType: 'STOPS_REORDERED',
        timestamp: new Date().toISOString(),
      });
    }

    return serializeRouteDetail(refreshed!);
  },

  /**
   * RF-010 / RN-009:
   * Publica/Libera uma rota (DRAFT → PUBLISHED), tornando-a visível ao motorista
   * e atualizando as entregas vinculadas de PENDING para IN_ROUTE.
   */
  async publishRoute(tenantId: string, routeId: string) {
    const existing = await routeRepository.findDetailById(tenantId, routeId);
    if (!existing) {
      throw new AppError(404, 'ROUTE_NOT_FOUND', 'Rota não encontrada nesta empresa.');
    }

    assertRouteTransition(existing.status, 'PUBLISHED');

    if (existing.stops.length === 0) {
      throw new AppError(
        409,
        'ROUTE_WITHOUT_STOPS',
        'Adicione ao menos uma entrega antes de liberar a rota para o motorista.'
      );
    }

    if (!existing.driver.active) {
      throw new AppError(
        409,
        'DRIVER_INACTIVE',
        'O motorista atribuído está desativado. Troque o motorista antes de liberar a rota.'
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.route.update({
        where: { id: routeId },
        data: {
          status: 'PUBLISHED',
          publishedAt: new Date(),
        },
      });

      const stopDeliveryIds = existing.stops.map((s) => s.deliveryId);
      await tx.delivery.updateMany({
        where: {
          tenantId,
          id: { in: stopDeliveryIds },
          currentRouteId: routeId,
        },
        data: {
          status: 'IN_ROUTE',
        },
      });
    });

    const refreshed = (await routeRepository.findDetailById(tenantId, routeId))!;
    sseHub.publish(tenantId, 'route.published', {
      routeId,
      driverId: refreshed.driverId,
      status: 'PUBLISHED',
      timestamp: (refreshed.publishedAt ?? new Date()).toISOString(),
    });
    return serializeRouteDetail(refreshed);
  },

  /**
   * RN-009:
   * Retorna uma rota PUBLISHED sem entregas concluídas para DRAFT.
   */
  async unpublishRoute(tenantId: string, routeId: string) {
    const existing = await routeRepository.findDetailById(tenantId, routeId);
    if (!existing) {
      throw new AppError(404, 'ROUTE_NOT_FOUND', 'Rota não encontrada nesta empresa.');
    }

    assertRouteTransition(
      existing.status,
      'DRAFT',
      'Somente rotas no estado Liberada podem retornar para Rascunho.'
    );

    const hasCompleted = existing.stops.some((s) => s.status === 'COMPLETED');
    if (hasCompleted) {
      throw new AppError(
        409,
        'ROUTE_HAS_COMPLETED_STOPS',
        'Não é possível retornar para Rascunho uma rota que já possui entregas concluídas.'
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.route.update({
        where: { id: routeId },
        data: {
          status: 'DRAFT',
          publishedAt: null,
        },
      });

      const stopDeliveryIds = existing.stops.map((s) => s.deliveryId);
      await tx.delivery.updateMany({
        where: {
          tenantId,
          id: { in: stopDeliveryIds },
          currentRouteId: routeId,
        },
        data: {
          status: 'PENDING',
        },
      });
    });

    const refreshed = (await routeRepository.findDetailById(tenantId, routeId))!;
    sseHub.publish(tenantId, 'route.updated', {
      routeId,
      driverId: existing.driverId,
      changeType: 'UNPUBLISHED',
      timestamp: new Date().toISOString(),
    });
    return serializeRouteDetail(refreshed);
  },

  /**
   * RN-009:
   * Cancela uma rota DRAFT ou PUBLISHED (sem entregas concluídas), liberando entregas pendentes.
   */
  async cancelRoute(tenantId: string, routeId: string) {
    const existing = await routeRepository.findDetailById(tenantId, routeId);
    if (!existing) {
      throw new AppError(404, 'ROUTE_NOT_FOUND', 'Rota não encontrada nesta empresa.');
    }

    if (existing.status !== 'DRAFT' && existing.status !== 'PUBLISHED') {
      throw new AppError(
        409,
        'INVALID_ROUTE_TRANSITION',
        'Somente rotas em Rascunho ou Liberadas (sem execução iniciada) podem ser canceladas.'
      );
    }

    const hasCompleted = existing.stops.some((s) => s.status === 'COMPLETED');
    if (hasCompleted) {
      throw new AppError(
        409,
        'ROUTE_HAS_COMPLETED_STOPS',
        'Não é possível cancelar uma rota que já possui entregas concluídas.'
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.route.update({
        where: { id: routeId },
        data: {
          status: 'CANCELLED',
        },
      });

      await tx.routeStop.updateMany({
        where: { routeId, tenantId, status: 'PENDING' },
        data: { status: 'REMOVED' },
      });

      const stopDeliveryIds = existing.stops.map((s) => s.deliveryId);
      if (stopDeliveryIds.length > 0) {
        await tx.delivery.updateMany({
          where: {
            tenantId,
            id: { in: stopDeliveryIds },
            currentRouteId: routeId,
          },
          data: {
            currentRouteId: null,
            status: 'PENDING',
          },
        });
      }
    });

    const refreshed = (await routeRepository.findDetailById(tenantId, routeId))!;
    if (existing.status === 'PUBLISHED') {
      sseHub.publish(tenantId, 'route.updated', {
        routeId,
        driverId: existing.driverId,
        changeType: 'CANCELLED',
        timestamp: new Date().toISOString(),
      });
    }
    return serializeRouteDetail(refreshed);
  },

  /**
   * RF-011 / RN-011:
   * Troca o motorista responsável por uma rota DRAFT, PUBLISHED ou IN_PROGRESS.
   * Todas as entregas já concluídas preservam seu registro original em completedByDriverId;
   * o novo motorista assume imediatamente a visualização da rota e das paradas restantes.
   */
  async changeRouteDriver(
    tenantId: string,
    routeId: string,
    input: ChangeRouteDriverInput
  ) {
    const existing = await routeRepository.findDetailById(tenantId, routeId);
    if (!existing) {
      throw new AppError(404, 'ROUTE_NOT_FOUND', 'Rota não encontrada nesta empresa.');
    }

    if (existing.status === 'COMPLETED' || existing.status === 'CANCELLED') {
      throw new AppError(
        409,
        'ROUTE_CLOSED',
        'Não é possível trocar o motorista de uma rota já concluída ou cancelada.'
      );
    }

    const newDriver = await resolveActiveDriver(tenantId, input.driverId);
    const completedStops = existing.stops.filter((s) => s.status === 'COMPLETED');

    await prisma.$transaction(async (tx) => {
      // RN-011: garante preservação explícita de autoria nas paradas já concluídas antes da troca
      await tx.routeStop.updateMany({
        where: {
          tenantId,
          routeId,
          status: 'COMPLETED',
          completedByDriverId: null,
        },
        data: {
          completedByDriverId: existing.driverId,
        },
      });

      if (existing.driverId !== newDriver.id) {
        await tx.route.update({
          where: { id: routeId },
          data: {
            driverId: newDriver.id,
          },
        });
      }
    });

    const refreshed = (await routeRepository.findDetailById(tenantId, routeId))!;
    if (existing.status === 'PUBLISHED' || existing.status === 'IN_PROGRESS') {
      sseHub.publish(
        tenantId,
        'route.updated',
        {
          routeId,
          driverId: newDriver.id,
          previousDriverId: existing.driverId,
          changeType: 'DRIVER_CHANGED',
          timestamp: new Date().toISOString(),
        },
        [existing.driverId, newDriver.id]
      );
    }

    return {
      ...serializeRouteDetail(refreshed),
      driverChange: {
        previousDriverId: existing.driverId,
        previousDriverName: existing.driver.name,
        newDriverId: newDriver.id,
        newDriverName: newDriver.name,
        preservedCompletedStopsCount: completedStops.length,
      },
    };
  },

  /**
   * RF-011 / RN-011 / RN-013 / RN-016:
   * Encerra manualmente uma rota PUBLISHED ou IN_PROGRESS por imprevisto operacional.
   * - Paradas PENDING viram REMOVED e suas entregas voltam ao pool livre (PENDING, currentRouteId=null) com log.
   * - Paradas FAILED permanecem registradas na rota encerrada e suas entregas ficam livres (currentRouteId=null) para reagendamento.
   * - Paradas COMPLETED permanecem travadas com autoria original (completedByDriverId) e entrega COMPLETED desvinculada de rota ativa.
   */
  async closeRouteManually(
    tenantId: string,
    userId: string,
    routeId: string,
    input: CloseRouteInput = {}
  ) {
    const existing = await routeRepository.findDetailById(tenantId, routeId);
    if (!existing) {
      throw new AppError(404, 'ROUTE_NOT_FOUND', 'Rota não encontrada nesta empresa.');
    }

    assertRouteTransition(
      existing.status,
      'COMPLETED',
      'Somente rotas Liberadas ou Em Andamento podem ser encerradas manualmente.'
    );

    const pendingStops = existing.stops.filter((s) => s.status === 'PENDING');
    const failedStops = existing.stops.filter((s) => s.status === 'FAILED');
    const completedStops = existing.stops.filter((s) => s.status === 'COMPLETED');

    await prisma.$transaction(async (tx) => {
      // Preserva autoria original em concluídas (RN-011)
      await tx.routeStop.updateMany({
        where: {
          tenantId,
          routeId,
          status: 'COMPLETED',
          completedByDriverId: null,
        },
        data: {
          completedByDriverId: existing.driverId,
        },
      });

      // RN-016: paradas pendentes são desvinculadas (REMOVED) e entregas retornam ao pool livre (PENDING)
      for (const stop of pendingStops) {
        await tx.routeStop.update({
          where: { id: stop.id },
          data: { status: 'REMOVED' },
        });

        await tx.delivery.update({
          where: { id: stop.deliveryId },
          data: {
            status: 'PENDING',
            currentRouteId: null,
          },
        });

        await tx.deliveryStatusLog.create({
          data: {
            tenantId,
            deliveryId: stop.deliveryId,
            routeId,
            routeStopId: stop.id,
            changedByUserId: userId,
            previousStatus: stop.delivery.status,
            newStatus: 'PENDING',
            notes: input.notes
              ? `Rota encerrada manualmente pelo gestor: ${input.notes}`
              : 'Rota encerrada manualmente pelo gestor; entrega devolvida para reagendamento.',
          },
        });
      }

      // RN-013: entregas FAILED ficam livres para reagendamento (currentRouteId=null), preservando status FAILED e histórico na rota
      if (failedStops.length > 0) {
        await tx.delivery.updateMany({
          where: {
            tenantId,
            id: { in: failedStops.map((s) => s.deliveryId) },
            currentRouteId: routeId,
          },
          data: {
            currentRouteId: null,
            status: 'FAILED',
          },
        });
      }

      // Entregas COMPLETED preservam status COMPLETED e limpam vínculo de rota ativa
      if (completedStops.length > 0) {
        await tx.delivery.updateMany({
          where: {
            tenantId,
            id: { in: completedStops.map((s) => s.deliveryId) },
            currentRouteId: routeId,
          },
          data: {
            currentRouteId: null,
            status: 'COMPLETED',
          },
        });
      }

      await tx.route.update({
        where: { id: routeId },
        data: {
          status: 'COMPLETED',
          completedAt: new Date(),
        },
      });
    });

    const refreshed = (await routeRepository.findDetailById(tenantId, routeId))!;
    const completedAtIso = (refreshed.completedAt ?? new Date()).toISOString();
    sseHub.publish(tenantId, 'route.completed', {
      routeId,
      driverId: refreshed.driverId,
      completedAt: completedAtIso,
    });
    trackingWsHub.broadcastTrackingStatus(tenantId, routeId, {
      driverId: refreshed.driverId,
      consentStatus: refreshed.trackingConsentStatus,
      signalState: 'NO_CONSENT',
      timestamp: completedAtIso,
    });
    trackingWsHub.clearRouteSubscriptions(tenantId, routeId);

    return {
      ...serializeRouteDetail(refreshed),
      closureSummary: {
        returnedToPoolCount: pendingStops.length,
        completedCount: completedStops.length,
        failedCount: failedStops.length,
      },
    };
  },
};
