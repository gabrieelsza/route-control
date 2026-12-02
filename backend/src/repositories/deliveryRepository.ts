import { prisma } from '../config/prisma.js';
import type { DeliveryStatus, ListDeliveriesQuery } from '../schemas/deliverySchema.js';
import { normalizeText } from '../utils/normalizeAddress.js';

export interface CreateDeliveryRecordData {
  recipientName: string;
  recipientPhone?: string | null;
  addressText: string;
  addressNormalized: string;
  lat: number | null;
  lng: number | null;
  orderCode?: string | null;
  isStandard?: boolean;
  productNotes?: string | null;
  notes?: string | null;
}

export interface UpdateDeliveryRecordData {
  recipientName?: string;
  recipientPhone?: string | null;
  addressText?: string;
  addressNormalized?: string;
  lat?: number | null;
  lng?: number | null;
  orderCode?: string | null;
  isStandard?: boolean;
  productNotes?: string | null;
  notes?: string | null;
}

const deliveryInclude = {
  currentRoute: {
    select: {
      id: true,
      title: true,
      routeDate: true,
      status: true,
      driver: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  },
  routeStops: {
    orderBy: { createdAt: 'desc' as const },
    take: 3,
    select: {
      id: true,
      status: true,
      failureReason: true,
      executionNotes: true,
      receiverName: true,
      executedAt: true,
      createdAt: true,
      route: {
        select: {
          id: true,
          title: true,
          routeDate: true,
          status: true,
        },
      },
      completedByDriver: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  },
  _count: {
    select: {
      routeStops: true,
      statusLogs: true,
    },
  },
};

export const deliveryRepository = {
  async listByTenant(tenantId: string, filters: ListDeliveriesQuery) {
    const createdAtFilter: { gte?: Date; lte?: Date } = {};
    if (filters.dateFrom) {
      createdAtFilter.gte = new Date(`${filters.dateFrom}T00:00:00.000Z`);
    }
    if (filters.dateTo) {
      createdAtFilter.lte = new Date(`${filters.dateTo}T23:59:59.999Z`);
    }

    const where = {
      tenantId,
      ...(filters.availableOnly
        ? {
            currentRouteId: null,
            status: filters.status
              ? filters.status
              : { in: ['PENDING', 'FAILED'] as DeliveryStatus[] },
          }
        : filters.status
          ? { status: filters.status }
          : {}),
      ...(Object.keys(createdAtFilter).length > 0 ? { createdAt: createdAtFilter } : {}),
    };

    const [deliveries, groupedCounts] = await Promise.all([
      prisma.delivery.findMany({
        where,
        include: deliveryInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      }),
      prisma.delivery.groupBy({
        by: ['status'],
        where: { tenantId },
        _count: { _all: true },
      }),
    ]);

    const filtered = filters.search
      ? deliveries.filter((delivery) => {
          const q = normalizeText(filters.search!);
          return (
            normalizeText(delivery.recipientName).includes(q) ||
            normalizeText(delivery.addressText).includes(q) ||
            (delivery.orderCode ? normalizeText(delivery.orderCode).includes(q) : false) ||
            (delivery.recipientPhone ? normalizeText(delivery.recipientPhone).includes(q) : false) ||
            (delivery.productNotes ? normalizeText(delivery.productNotes).includes(q) : false) ||
            (delivery.notes ? normalizeText(delivery.notes).includes(q) : false)
          );
        })
      : deliveries;

    const counts = {
      all: 0,
      PENDING: 0,
      IN_ROUTE: 0,
      COMPLETED: 0,
      FAILED: 0,
      CANCELLED: 0,
    };

    for (const row of groupedCounts) {
      const c = row._count._all;
      counts.all += c;
      if (row.status in counts) {
        counts[row.status as DeliveryStatus] = c;
      }
    }

    return {
      items: filtered,
      total: filtered.length,
      counts,
    };
  },

  async findById(tenantId: string, deliveryId: string) {
    return prisma.delivery.findFirst({
      where: { id: deliveryId, tenantId },
      include: deliveryInclude,
    });
  },

  async create(tenantId: string, data: CreateDeliveryRecordData) {
    return prisma.delivery.create({
      data: {
        tenantId,
        recipientName: data.recipientName,
        recipientPhone: data.recipientPhone ?? null,
        addressText: data.addressText,
        addressNormalized: data.addressNormalized,
        lat: data.lat,
        lng: data.lng,
        orderCode: data.orderCode ?? null,
        isStandard: data.isStandard ?? false,
        productNotes: data.productNotes ?? null,
        notes: data.notes ?? null,
        status: 'PENDING',
        currentRouteId: null,
      },
      include: deliveryInclude,
    });
  },

  async createManyInTransaction(tenantId: string, rows: CreateDeliveryRecordData[]) {
    return prisma.$transaction(async (tx) => {
      const created = [];
      for (const row of rows) {
        const item = await tx.delivery.create({
          data: {
            tenantId,
            recipientName: row.recipientName,
            recipientPhone: row.recipientPhone ?? null,
            addressText: row.addressText,
            addressNormalized: row.addressNormalized,
            lat: row.lat,
            lng: row.lng,
            orderCode: row.orderCode ?? null,
            isStandard: row.isStandard ?? false,
            productNotes: row.productNotes ?? null,
            notes: row.notes ?? null,
            status: 'PENDING',
            currentRouteId: null,
          },
          include: deliveryInclude,
        });
        created.push(item);
      }
      return created;
    });
  },

  async update(tenantId: string, deliveryId: string, data: UpdateDeliveryRecordData) {
    const existing = await prisma.delivery.findFirst({
      where: { id: deliveryId, tenantId },
      select: { id: true },
    });

    if (!existing) {
      return null;
    }

    return prisma.delivery.update({
      where: { id: existing.id },
      data,
      include: deliveryInclude,
    });
  },

  async cancelWithAuditLog(
    tenantId: string,
    deliveryId: string,
    userId: string,
    previousStatus: string
  ) {
    return prisma.$transaction(async (tx) => {
      const updated = await tx.delivery.update({
        where: { id: deliveryId },
        data: {
          status: 'CANCELLED',
          currentRouteId: null,
        },
        include: deliveryInclude,
      });

      await tx.deliveryStatusLog.create({
        data: {
          tenantId,
          deliveryId,
          changedByUserId: userId,
          previousStatus,
          newStatus: 'CANCELLED',
          notes: 'Entrega cancelada pelo gestor.',
        },
      });

      return updated;
    });
  },

  async reopenFailedWithAuditLog(tenantId: string, deliveryId: string, userId: string) {
    return prisma.$transaction(async (tx) => {
      const updated = await tx.delivery.update({
        where: { id: deliveryId },
        data: {
          status: 'PENDING',
          currentRouteId: null,
        },
        include: deliveryInclude,
      });

      await tx.deliveryStatusLog.create({
        data: {
          tenantId,
          deliveryId,
          changedByUserId: userId,
          previousStatus: 'FAILED',
          newStatus: 'PENDING',
          notes: 'Entrega reaberta pelo gestor para reagendamento em nova rota.',
        },
      });

      return updated;
    });
  },

  async deleteHard(tenantId: string, deliveryId: string) {
    const existing = await prisma.delivery.findFirst({
      where: { id: deliveryId, tenantId },
      select: { id: true },
    });

    if (!existing) {
      return false;
    }

    await prisma.delivery.delete({
      where: { id: existing.id },
    });

    return true;
  },
};
