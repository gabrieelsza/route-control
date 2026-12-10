import { prisma } from '../config/prisma.js';
import type { ListFixedDeliveriesQuery } from '../schemas/fixedDeliverySchema.js';
import { normalizeText } from '../utils/normalizeAddress.js';

export interface CreateFixedDeliveryRecordData {
  recipientName: string;
  region?: string | null;
  recipientPhone?: string | null;
  addressText: string;
  addressNormalized: string;
  lat: number | null;
  lng: number | null;
  orderCode?: string | null;
  isStandard?: boolean;
  productNotes?: string | null;
  notes?: string | null;
  active?: boolean;
}

export interface UpdateFixedDeliveryRecordData {
  recipientName?: string;
  region?: string | null;
  recipientPhone?: string | null;
  addressText?: string;
  addressNormalized?: string;
  lat?: number | null;
  lng?: number | null;
  orderCode?: string | null;
  isStandard?: boolean;
  productNotes?: string | null;
  notes?: string | null;
  active?: boolean;
}

export const fixedDeliveryRepository = {
  async listByTenant(tenantId: string, filters: ListFixedDeliveriesQuery) {
    const allForTenant = await prisma.fixedDelivery.findMany({
      where: {
        tenantId,
        ...(filters.activeOnly ? { active: true } : {}),
      },
      orderBy: [{ region: 'asc' }, { recipientName: 'asc' }],
    });

    const regionCounts = new Map<string, number>();
    let activeCount = 0;

    for (const item of allForTenant) {
      if (item.active) activeCount += 1;
      const regionName = item.region?.trim() || 'Sem região';
      regionCounts.set(regionName, (regionCounts.get(regionName) ?? 0) + 1);
    }

    const regions = Array.from(regionCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

    let filtered = allForTenant;

    if (filters.region) {
      const targetRegion = normalizeText(filters.region);
      filtered = filtered.filter((item) => {
        const itemRegion = normalizeText(item.region?.trim() || 'Sem região');
        return itemRegion === targetRegion;
      });
    }

    if (filters.search) {
      const q = normalizeText(filters.search);
      filtered = filtered.filter(
        (item) =>
          normalizeText(item.recipientName).includes(q) ||
          normalizeText(item.addressText).includes(q) ||
          (item.region ? normalizeText(item.region).includes(q) : false) ||
          (item.orderCode ? normalizeText(item.orderCode).includes(q) : false) ||
          (item.notes ? normalizeText(item.notes).includes(q) : false)
      );
    }

    return {
      items: filtered,
      total: filtered.length,
      totalAll: allForTenant.length,
      activeCount,
      regions,
    };
  },

  async findById(tenantId: string, id: string) {
    return prisma.fixedDelivery.findFirst({
      where: { id, tenantId },
    });
  },

  async create(tenantId: string, data: CreateFixedDeliveryRecordData) {
    return prisma.fixedDelivery.create({
      data: {
        tenantId,
        recipientName: data.recipientName,
        region: data.region ?? null,
        recipientPhone: data.recipientPhone ?? null,
        addressText: data.addressText,
        addressNormalized: data.addressNormalized,
        lat: data.lat,
        lng: data.lng,
        orderCode: data.orderCode ?? null,
        isStandard: data.isStandard ?? true,
        productNotes: data.productNotes ?? null,
        notes: data.notes ?? null,
        active: data.active ?? true,
      },
    });
  },

  async update(tenantId: string, id: string, data: UpdateFixedDeliveryRecordData) {
    const existing = await prisma.fixedDelivery.findFirst({
      where: { id, tenantId },
      select: { id: true },
    });

    if (!existing) {
      return null;
    }

    return prisma.fixedDelivery.update({
      where: { id: existing.id },
      data,
    });
  },

  async deleteHard(tenantId: string, id: string) {
    const existing = await prisma.fixedDelivery.findFirst({
      where: { id, tenantId },
      select: { id: true },
    });

    if (!existing) {
      return false;
    }

    await prisma.fixedDelivery.delete({
      where: { id: existing.id },
    });

    return true;
  },
};
