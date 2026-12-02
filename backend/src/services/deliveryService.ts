import { geocodingService } from '../providers/geocoding/geocodingService.js';
import { deliveryRepository } from '../repositories/deliveryRepository.js';
import { tenantRepository } from '../repositories/tenantRepository.js';
import type {
  CreateDeliveryInput,
  ListDeliveriesQuery,
  UpdateDeliveryInput,
} from '../schemas/deliverySchema.js';
import { AppError } from '../utils/errors.js';
import { normalizeAddress } from '../utils/normalizeAddress.js';

type DeliveryWithRelations = NonNullable<
  Awaited<ReturnType<typeof deliveryRepository.findById>>
>;

export function serializeDelivery(delivery: DeliveryWithRelations) {
  const lastAttempt = delivery.routeStops[0] ?? null;

  return {
    id: delivery.id,
    tenantId: delivery.tenantId,
    recipientName: delivery.recipientName,
    recipientPhone: delivery.recipientPhone,
    addressText: delivery.addressText,
    lat: delivery.lat,
    lng: delivery.lng,
    geocoded: delivery.lat !== null && delivery.lng !== null,
    orderCode: delivery.orderCode,
    isStandard: delivery.isStandard,
    productNotes: delivery.productNotes,
    notes: delivery.notes,
    status: delivery.status,
    currentRouteId: delivery.currentRouteId,
    currentRoute: delivery.currentRoute
      ? {
          id: delivery.currentRoute.id,
          title: delivery.currentRoute.title,
          routeDate: delivery.currentRoute.routeDate,
          status: delivery.currentRoute.status,
          driverName: delivery.currentRoute.driver.name,
        }
      : null,
    attemptsCount: delivery._count.routeStops,
    lastAttempt: lastAttempt
      ? {
          stopId: lastAttempt.id,
          status: lastAttempt.status,
          failureReason: lastAttempt.failureReason,
          executionNotes: lastAttempt.executionNotes,
          receiverName: lastAttempt.receiverName,
          executedAt: lastAttempt.executedAt,
          routeId: lastAttempt.route.id,
          routeTitle: lastAttempt.route.title,
          routeDate: lastAttempt.route.routeDate,
          driverName: lastAttempt.completedByDriver?.name ?? null,
        }
      : null,
    canBeScheduled:
      delivery.currentRouteId === null &&
      (delivery.status === 'PENDING' || delivery.status === 'FAILED'),
    createdAt: delivery.createdAt,
    updatedAt: delivery.updatedAt,
  };
}

export const deliveryService = {
  async listDeliveries(tenantId: string, query: ListDeliveriesQuery) {
    const result = await deliveryRepository.listByTenant(tenantId, query);
    return {
      items: result.items.map(serializeDelivery),
      total: result.total,
      counts: result.counts,
    };
  },

  async getDelivery(tenantId: string, deliveryId: string) {
    const delivery = await deliveryRepository.findById(tenantId, deliveryId);
    if (!delivery) {
      throw new AppError(404, 'DELIVERY_NOT_FOUND', 'Entrega não encontrada nesta empresa.');
    }
    return serializeDelivery(delivery);
  },

  async createDelivery(tenantId: string, input: CreateDeliveryInput) {
    const addressNormalized = normalizeAddress(input.addressText);
    const geocode = await geocodingService.geocode(input.addressText);

    // RN-004 (v1.1): observação sobre produto é estritamente opcional por privacidade.
    // Se productNotes foi explicitamente informado (inclusive null/""), respeita o valor.
    // Apenas herda tenant.defaultProductNotes quando isStandard=true e useDefaultProductNotes=true com productNotes omitido.
    let resolvedProductNotes: string | null =
      input.productNotes !== undefined ? input.productNotes : null;

    if (
      input.productNotes === undefined &&
      input.isStandard &&
      input.useDefaultProductNotes
    ) {
      const tenant = await tenantRepository.findById(tenantId);
      resolvedProductNotes = tenant?.defaultProductNotes?.trim() || null;
    }

    const created = await deliveryRepository.create(tenantId, {
      recipientName: input.recipientName,
      recipientPhone: input.recipientPhone ?? null,
      addressText: input.addressText,
      addressNormalized,
      lat: geocode ? geocode.lat : null,
      lng: geocode ? geocode.lng : null,
      orderCode: input.orderCode ?? null,
      isStandard: input.isStandard ?? false,
      productNotes: resolvedProductNotes,
      notes: input.notes ?? null,
    });

    return {
      delivery: serializeDelivery(created),
      geocode: {
        resolved: Boolean(geocode),
        provider: geocode?.provider ?? null,
        fromCache: geocode?.fromCache ?? false,
        warning: geocode
          ? null
          : 'Endereço salvo sem coordenadas automáticas. Revise rua, número e cidade para otimização precisa.',
      },
    };
  },

  async updateDelivery(tenantId: string, deliveryId: string, input: UpdateDeliveryInput) {
    const existing = await deliveryRepository.findById(tenantId, deliveryId);
    if (!existing) {
      throw new AppError(404, 'DELIVERY_NOT_FOUND', 'Entrega não encontrada nesta empresa.');
    }

    // RF-005 Critério 3: entregas concluídas não podem ser adulteradas
    if (existing.status === 'COMPLETED') {
      throw new AppError(
        409,
        'DELIVERY_COMPLETED_LOCKED',
        'Entregas já concluídas não podem ser editadas.'
      );
    }

    if (existing.status === 'CANCELLED') {
      throw new AppError(
        409,
        'DELIVERY_CANCELLED_LOCKED',
        'Entregas canceladas não podem ser editadas.'
      );
    }

    const addressChanged =
      input.addressText !== undefined && input.addressText.trim() !== existing.addressText;

    let addressNormalized: string | undefined;
    let lat: number | null | undefined;
    let lng: number | null | undefined;
    let geocodeInfo: { resolved: boolean; provider: string | null; fromCache: boolean; warning: string | null } | null =
      null;

    if (addressChanged && input.addressText) {
      addressNormalized = normalizeAddress(input.addressText);
      const geocoded = await geocodingService.geocode(input.addressText);
      lat = geocoded ? geocoded.lat : null;
      lng = geocoded ? geocoded.lng : null;
      geocodeInfo = {
        resolved: Boolean(geocoded),
        provider: geocoded?.provider ?? null,
        fromCache: geocoded?.fromCache ?? false,
        warning: geocoded
          ? null
          : 'Novo endereço salvo sem coordenadas automáticas. Revise rua, número e cidade.',
      };
    }

    const updated = await deliveryRepository.update(tenantId, deliveryId, {
      ...(input.recipientName !== undefined ? { recipientName: input.recipientName } : {}),
      ...(input.recipientPhone !== undefined ? { recipientPhone: input.recipientPhone } : {}),
      ...(input.addressText !== undefined ? { addressText: input.addressText } : {}),
      ...(addressNormalized !== undefined ? { addressNormalized } : {}),
      ...(lat !== undefined ? { lat } : {}),
      ...(lng !== undefined ? { lng } : {}),
      ...(input.orderCode !== undefined ? { orderCode: input.orderCode } : {}),
      ...(input.isStandard !== undefined ? { isStandard: input.isStandard } : {}),
      ...(input.productNotes !== undefined ? { productNotes: input.productNotes } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
    });

    if (!updated) {
      throw new AppError(404, 'DELIVERY_NOT_FOUND', 'Entrega não encontrada nesta empresa.');
    }

    return {
      delivery: serializeDelivery(updated),
      ...(geocodeInfo ? { geocode: geocodeInfo } : {}),
    };
  },

  /**
   * RF-005: cancelar/excluir entrega não concluída.
   * - Bloqueia se COMPLETED (409) ou vinculada a rota ativa (409).
   * - Se houver histórico (routeStops ou statusLogs), marca CANCELLED preservando histórico.
   * - Se não houver histórico, remove fisicamente.
   */
  async deleteOrCancelDelivery(tenantId: string, userId: string, deliveryId: string) {
    const existing = await deliveryRepository.findById(tenantId, deliveryId);
    if (!existing) {
      throw new AppError(404, 'DELIVERY_NOT_FOUND', 'Entrega não encontrada nesta empresa.');
    }

    if (existing.status === 'COMPLETED') {
      throw new AppError(
        409,
        'DELIVERY_COMPLETED_LOCKED',
        'Entregas já concluídas não podem ser excluídas ou canceladas.'
      );
    }

    if (existing.currentRouteId !== null || existing.status === 'IN_ROUTE') {
      throw new AppError(
        409,
        'DELIVERY_IN_ACTIVE_ROUTE',
        'Esta entrega está vinculada a uma rota ativa. Remova-a da rota antes de cancelar ou excluir.'
      );
    }

    if (existing.status === 'CANCELLED') {
      return {
        action: 'CANCELLED' as const,
        delivery: serializeDelivery(existing),
      };
    }

    const hasHistory = existing._count.routeStops > 0 || existing._count.statusLogs > 0;
    if (hasHistory) {
      const cancelled = await deliveryRepository.cancelWithAuditLog(
        tenantId,
        existing.id,
        userId,
        existing.status
      );
      return {
        action: 'CANCELLED' as const,
        delivery: serializeDelivery(cancelled),
      };
    }

    await deliveryRepository.deleteHard(tenantId, existing.id);
    return {
      action: 'DELETED' as const,
      id: existing.id,
    };
  },

  /**
   * RF-007 Critério 3: reabre uma entrega FAILED (sem rota ativa) para PENDING,
   * preservando integralmente o histórico da tentativa anterior em route_stops e delivery_status_logs.
   */
  async reopenFailedDelivery(tenantId: string, userId: string, deliveryId: string) {
    const existing = await deliveryRepository.findById(tenantId, deliveryId);
    if (!existing) {
      throw new AppError(404, 'DELIVERY_NOT_FOUND', 'Entrega não encontrada nesta empresa.');
    }

    if (existing.status !== 'FAILED') {
      throw new AppError(
        409,
        'DELIVERY_NOT_FAILED',
        'Somente entregas marcadas como Não Realizada podem ser reabertas para reagendamento.'
      );
    }

    if (existing.currentRouteId !== null) {
      throw new AppError(
        409,
        'DELIVERY_IN_ACTIVE_ROUTE',
        'A entrega ainda está vinculada a uma rota ativa. Encerre a rota antes de reagendar.'
      );
    }

    const updated = await deliveryRepository.reopenFailedWithAuditLog(
      tenantId,
      existing.id,
      userId
    );

    return {
      delivery: serializeDelivery(updated),
    };
  },
};
