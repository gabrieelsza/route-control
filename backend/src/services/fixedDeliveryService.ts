import { geocodingService } from '../providers/geocoding/geocodingService.js';
import { fixedDeliveryRepository } from '../repositories/fixedDeliveryRepository.js';
import type {
  CreateFixedDeliveryInput,
  ListFixedDeliveriesQuery,
  UpdateFixedDeliveryInput,
} from '../schemas/fixedDeliverySchema.js';
import { AppError } from '../utils/errors.js';
import { normalizeAddress } from '../utils/normalizeAddress.js';

type FixedDeliveryRecord = NonNullable<
  Awaited<ReturnType<typeof fixedDeliveryRepository.findById>>
>;

export function serializeFixedDelivery(item: FixedDeliveryRecord) {
  return {
    id: item.id,
    tenantId: item.tenantId,
    recipientName: item.recipientName,
    region: item.region,
    recipientPhone: item.recipientPhone,
    addressText: item.addressText,
    lat: item.lat,
    lng: item.lng,
    geocoded: item.lat !== null && item.lng !== null,
    orderCode: item.orderCode,
    isStandard: item.isStandard,
    productNotes: item.productNotes,
    notes: item.notes,
    active: item.active,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

export const fixedDeliveryService = {
  async listFixedDeliveries(tenantId: string, query: ListFixedDeliveriesQuery) {
    const result = await fixedDeliveryRepository.listByTenant(tenantId, query);
    return {
      items: result.items.map(serializeFixedDelivery),
      total: result.total,
      totalAll: result.totalAll,
      activeCount: result.activeCount,
      regions: result.regions,
    };
  },

  async getFixedDelivery(tenantId: string, id: string) {
    const item = await fixedDeliveryRepository.findById(tenantId, id);
    if (!item) {
      throw new AppError(
        404,
        'FIXED_DELIVERY_NOT_FOUND',
        'Entrega fixa não encontrada nesta empresa.'
      );
    }
    return serializeFixedDelivery(item);
  },

  async createFixedDelivery(tenantId: string, input: CreateFixedDeliveryInput) {
    const addressNormalized = normalizeAddress(input.addressText);
    const isPlaceholderAddress = /a confirmar/i.test(input.addressText);
    const geocode = isPlaceholderAddress ? null : await geocodingService.geocode(input.addressText);

    const created = await fixedDeliveryRepository.create(tenantId, {
      recipientName: input.recipientName,
      region: input.region ?? null,
      recipientPhone: input.recipientPhone ?? null,
      addressText: input.addressText,
      addressNormalized,
      lat: geocode ? geocode.lat : null,
      lng: geocode ? geocode.lng : null,
      orderCode: input.orderCode ?? null,
      isStandard: input.isStandard ?? true,
      productNotes: input.productNotes ?? null,
      notes: input.notes ?? null,
      active: input.active ?? true,
    });

    return {
      fixedDelivery: serializeFixedDelivery(created),
      geocode: {
        resolved: Boolean(geocode),
        provider: geocode?.provider ?? null,
        fromCache: geocode?.fromCache ?? false,
        warning: geocode
          ? null
          : 'Entrega fixa salva sem coordenadas automáticas. Revise o endereço quando confirmar o local.',
      },
    };
  },

  async updateFixedDelivery(tenantId: string, id: string, input: UpdateFixedDeliveryInput) {
    const existing = await fixedDeliveryRepository.findById(tenantId, id);
    if (!existing) {
      throw new AppError(
        404,
        'FIXED_DELIVERY_NOT_FOUND',
        'Entrega fixa não encontrada nesta empresa.'
      );
    }

    const addressChanged =
      input.addressText !== undefined && input.addressText.trim() !== existing.addressText;

    let addressNormalized: string | undefined;
    let lat: number | null | undefined;
    let lng: number | null | undefined;
    let geocodeInfo: {
      resolved: boolean;
      provider: string | null;
      fromCache: boolean;
      warning: string | null;
    } | null = null;

    if (addressChanged && input.addressText) {
      addressNormalized = normalizeAddress(input.addressText);
      const isPlaceholderAddress = /a confirmar/i.test(input.addressText);
      const geocoded = isPlaceholderAddress
        ? null
        : await geocodingService.geocode(input.addressText);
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

    const updated = await fixedDeliveryRepository.update(tenantId, id, {
      ...(input.recipientName !== undefined ? { recipientName: input.recipientName } : {}),
      ...(input.region !== undefined ? { region: input.region } : {}),
      ...(input.recipientPhone !== undefined ? { recipientPhone: input.recipientPhone } : {}),
      ...(input.addressText !== undefined ? { addressText: input.addressText } : {}),
      ...(addressNormalized !== undefined ? { addressNormalized } : {}),
      ...(lat !== undefined ? { lat } : {}),
      ...(lng !== undefined ? { lng } : {}),
      ...(input.orderCode !== undefined ? { orderCode: input.orderCode } : {}),
      ...(input.isStandard !== undefined ? { isStandard: input.isStandard } : {}),
      ...(input.productNotes !== undefined ? { productNotes: input.productNotes } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      ...(input.active !== undefined ? { active: input.active } : {}),
    });

    if (!updated) {
      throw new AppError(
        404,
        'FIXED_DELIVERY_NOT_FOUND',
        'Entrega fixa não encontrada nesta empresa.'
      );
    }

    return {
      fixedDelivery: serializeFixedDelivery(updated),
      ...(geocodeInfo ? { geocode: geocodeInfo } : {}),
    };
  },

  async deleteFixedDelivery(tenantId: string, id: string) {
    const deleted = await fixedDeliveryRepository.deleteHard(tenantId, id);
    if (!deleted) {
      throw new AppError(
        404,
        'FIXED_DELIVERY_NOT_FOUND',
        'Entrega fixa não encontrada nesta empresa.'
      );
    }
    return { action: 'DELETED' as const, id };
  },
};
