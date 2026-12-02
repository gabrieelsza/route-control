import { prisma } from '../config/prisma.js';

export const MAX_LOCATION_PINGS_PER_ROUTE = 100; // TRD §4.2 / ADR-008

export interface RecordPingData {
  lat: number;
  lng: number;
  accuracyMeters: number | null;
  heading: number | null;
  speedMps: number | null;
  recordedAt: Date;
}

export const locationPingRepository = {
  /**
   * TRD §4.2 / ADR-008:
   * Persistência híbrida em transação:
   * 1. Atualiza routes.lastLocation* (leitura O(1) no painel/live)
   * 2. Insere ponto em route_location_pings
   * 3. Pruning automático mantendo até os últimos 100 pontos recentes por rota
   */
  async recordPingWithPruning(
    tenantId: string,
    routeId: string,
    driverId: string,
    data: RecordPingData,
    maxPoints = MAX_LOCATION_PINGS_PER_ROUTE
  ) {
    return prisma.$transaction(async (tx) => {
      await tx.route.update({
        where: { id: routeId },
        data: {
          lastLocationLat: data.lat,
          lastLocationLng: data.lng,
          lastLocationAccuracyMeters: data.accuracyMeters,
          lastLocationHeading: data.heading,
          lastLocationSpeedMps: data.speedMps,
          lastLocationAt: data.recordedAt,
        },
      });

      const created = await tx.routeLocationPing.create({
        data: {
          tenantId,
          routeId,
          driverId,
          lat: data.lat,
          lng: data.lng,
          accuracyMeters: data.accuracyMeters,
          heading: data.heading,
          speedMps: data.speedMps,
          recordedAt: data.recordedAt,
        },
      });

      // Mantém no máximo `maxPoints` pontos mais recentes por rota
      const staleRows = await tx.routeLocationPing.findMany({
        where: { tenantId, routeId },
        orderBy: [{ recordedAt: 'desc' }, { id: 'desc' }],
        skip: maxPoints,
        select: { id: true },
      });

      if (staleRows.length > 0) {
        await tx.routeLocationPing.deleteMany({
          where: {
            tenantId,
            id: { in: staleRows.map((row) => row.id) },
          },
        });
      }

      return created;
    });
  },

  async listRecentTrail(tenantId: string, routeId: string, limit = MAX_LOCATION_PINGS_PER_ROUTE) {
    const descRows = await prisma.routeLocationPing.findMany({
      where: { tenantId, routeId },
      orderBy: [{ recordedAt: 'desc' }, { id: 'desc' }],
      take: limit,
      select: {
        lat: true,
        lng: true,
        accuracyMeters: true,
        heading: true,
        speedMps: true,
        recordedAt: true,
      },
    });

    return descRows.reverse();
  },
};
