import { prisma } from '../config/prisma.js';
import { geocodingService } from '../providers/geocoding/geocodingService.js';
import type { RoutingProvider, RoutingStopInput } from '../providers/routing/routingProvider.js';
import { routingService } from '../providers/routing/routingService.js';
import { routeRepository, type RouteDetailRecord } from '../repositories/routeRepository.js';
import { tenantRepository } from '../repositories/tenantRepository.js';
import type {
  AddRouteStopInput,
  CreateRouteInput,
  ListRoutesQuery,
  ReorderRouteStopsInput,
  UpdateRouteInput,
} from '../schemas/routeSchema.js';
import { AppError } from '../utils/errors.js';
import { assertRouteTransition } from '../utils/stateMachine.js';

const MAX_STOPS_PER_ROUTE = 50; // TRD §6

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
  stops: Array<{ status: string }>;
}) {
  const baseline = route.baselineDistanceMeters;
  const savings = route.estimatedSavingsMeters;
  const savingsPercent =
    baseline && baseline > 0 && savings !== null && savings > 0
      ? Math.round((savings / baseline) * 1000) / 10
      : 0;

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
   * Cria rota em DRAFT, herdando endereço padrão da empresa (ou sobrescrevendo),
   * returnToBase=false por padrão e garantindo alocação única das entregas em transação.
   */
  async createRoute(tenantId: string, userId: string, input: CreateRouteInput) {
    await resolveActiveDriver(tenantId, input.driverId);

    const tenant = await tenantRepository.findById(tenantId);
    if (!tenant) {
      throw new AppError(404, 'TENANT_NOT_FOUND', 'Empresa não encontrada.');
    }

    // RN-007: herda endereço padrão da empresa se não informado
    let originAddress = input.originAddress?.trim() || tenant.defaultOriginAddress?.trim() || '';
    let originLat: number | null = null;
    let originLng: number | null = null;

    if (originAddress.length < 5) {
      throw new AppError(
        400,
        'ORIGIN_ADDRESS_REQUIRED',
        'Informe um ponto de saída válido ou configure o endereço padrão da empresa.'
      );
    }

    const usingTenantDefault =
      !input.originAddress ||
      input.originAddress.trim() === (tenant.defaultOriginAddress?.trim() ?? '');

    if (usingTenantDefault && tenant.defaultOriginLat !== null && tenant.defaultOriginLng !== null) {
      originLat = tenant.defaultOriginLat;
      originLng = tenant.defaultOriginLng;
    } else {
      const geo = await geocodingService.geocode(originAddress);
      if (geo) {
        originLat = geo.lat;
        originLng = geo.lng;
      }
    }

    if (input.deliveryIds.length > MAX_STOPS_PER_ROUTE) {
      throw new AppError(
        400,
        'MAX_STOPS_EXCEEDED',
        `Uma rota suporta no máximo ${MAX_STOPS_PER_ROUTE} paradas no MVP.`
      );
    }

    const createdRouteId = await prisma.$transaction(async (tx) => {
      // RN-006: valida todas as entregas dentro da transação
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
          title: input.title,
          routeDate: input.routeDate,
          status: 'DRAFT',
          originAddress,
          originLat,
          originLng,
          returnToBase: input.returnToBase ?? false,
        },
      });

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
            sequenceOrder: i + 1,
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
   * RF-008: Adiciona uma entrega disponível em rota em Rascunho (Pacote 5 expandirá para rotas ativas).
   */
  async addStopToRoute(tenantId: string, userId: string, routeId: string, input: AddRouteStopInput) {
    const existing = await routeRepository.findDetailById(tenantId, routeId);
    if (!existing) {
      throw new AppError(404, 'ROUTE_NOT_FOUND', 'Rota não encontrada nesta empresa.');
    }

    if (existing.status !== 'DRAFT') {
      throw new AppError(
        409,
        'ROUTE_NOT_DRAFT',
        'A inclusão de paradas neste fluxo está habilitada para rotas em Rascunho.'
      );
    }

    if (existing.stops.length >= MAX_STOPS_PER_ROUTE) {
      throw new AppError(
        400,
        'MAX_STOPS_EXCEEDED',
        `Uma rota suporta no máximo ${MAX_STOPS_PER_ROUTE} paradas no MVP.`
      );
    }

    await prisma.$transaction(async (tx) => {
      const delivery = await tx.delivery.findFirst({
        where: { id: input.deliveryId, tenantId },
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

      const nextSequence =
        existing.stops.length > 0
          ? Math.max(...existing.stops.map((s) => s.sequenceOrder)) + 1
          : 1;

      await tx.routeStop.create({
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
            changedByUserId: userId,
            previousStatus: 'FAILED',
            newStatus: 'PENDING',
            notes: 'Reagendada em nova rota.',
          },
        });
      }

      await tx.delivery.update({
        where: { id: delivery.id },
        data: {
          currentRouteId: routeId,
          status: 'PENDING',
        },
      });
    });

    const refreshed = await recalculateSequenceEstimates(tenantId, routeId, {
      resetBaseline: true,
    });
    return serializeRouteDetail(refreshed!);
  },

  /**
   * RF-008: Remove uma parada de rota em Rascunho e devolve a entrega ao pool livre.
   */
  async removeStopFromRoute(tenantId: string, routeId: string, stopId: string) {
    const existing = await routeRepository.findDetailById(tenantId, routeId);
    if (!existing) {
      throw new AppError(404, 'ROUTE_NOT_FOUND', 'Rota não encontrada nesta empresa.');
    }

    if (existing.status !== 'DRAFT') {
      throw new AppError(
        409,
        'ROUTE_NOT_DRAFT',
        'A remoção direta de paradas neste fluxo está habilitada para rotas em Rascunho.'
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
        'Paradas já concluídas não podem ser removidas.'
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.routeStop.delete({
        where: { id: stop.id },
      });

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
      resetBaseline: true,
    });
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
    return serializeRouteDetail(refreshed);
  },
};
