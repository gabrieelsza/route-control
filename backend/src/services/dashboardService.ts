import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import type { HistoryRoutesQuery } from '../schemas/dashboardSchema.js';
import { AppError } from '../utils/errors.js';
import { estimateRoadDistanceMeters } from '../utils/haversine.js';
import { computeTrackingSignal, extractLatestStopExecutedAt } from './trackingService.js';

function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function computeStopCounts(stops: Array<{ status: string }>) {
  let completed = 0;
  let failed = 0;
  let pending = 0;
  for (const stop of stops) {
    if (stop.status === 'COMPLETED') completed += 1;
    else if (stop.status === 'FAILED') failed += 1;
    else if (stop.status === 'PENDING') pending += 1;
  }
  const total = stops.length;
  const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

  return {
    total,
    completed,
    failed,
    pending,
    completionRate,
  };
}

const ROUTE_STATUS_PRIORITY: Record<string, number> = {
  IN_PROGRESS: 0,
  PUBLISHED: 1,
  COMPLETED: 2,
  DRAFT: 3,
};

function roundKm(meters: number): number {
  return Math.round((meters / 1000) * 10) / 10;
}

function getDayBoundsUtc(dateStr: string): { start: Date; end: Date } {
  const [y, m, d] = dateStr.split('-').map(Number);
  const start = new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
  const end = new Date(y, (m || 1) - 1, d || 1, 23, 59, 59, 999);
  return { start, end };
}

function toMapDeliveryStatus(rawStatus: string): 'COMPLETED' | 'PENDING' | 'ISSUE' {
  if (rawStatus === 'COMPLETED') return 'COMPLETED';
  if (rawStatus === 'FAILED') return 'ISSUE';
  return 'PENDING';
}

export const dashboardService = {
  /**
   * RF-017 / RN-001 / RNF-003:
   * Painel consolidado do dia por motorista com totais gerais,
   * visão agrupada por motorista e drill-down completo de paradas.
   */
  async getTodayDashboard(tenantId: string, requestedDate?: string) {
    const date = requestedDate ?? getTodayIsoDate();

    const [routes, draftRoutesCount] = await Promise.all([
      prisma.route.findMany({
        where: {
          tenantId,
          routeDate: date,
          status: { in: ['PUBLISHED', 'IN_PROGRESS', 'COMPLETED'] },
        },
        include: {
          driver: {
            select: {
              id: true,
              name: true,
              phone: true,
              vehicleInfo: true,
              active: true,
            },
          },
          stops: {
            where: { status: { not: 'REMOVED' } },
            orderBy: { sequenceOrder: 'asc' },
            include: {
              delivery: {
                select: {
                  id: true,
                  recipientName: true,
                  recipientPhone: true,
                  addressText: true,
                  orderCode: true,
                  isStandard: true,
                  productNotes: true,
                  notes: true,
                  status: true,
                  currentRouteId: true,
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
        },
        orderBy: [{ createdAt: 'asc' }],
      }),
      prisma.route.count({
        where: {
          tenantId,
          routeDate: date,
          status: 'DRAFT',
        },
      }),
    ]);

    const sortedRoutes = [...routes].sort((a, b) => {
      const pA = ROUTE_STATUS_PRIORITY[a.status] ?? 9;
      const pB = ROUTE_STATUS_PRIORITY[b.status] ?? 9;
      if (pA !== pB) return pA - pB;
      return a.createdAt.getTime() - b.createdAt.getTime();
    });

    let totalDeliveries = 0;
    let completed = 0;
    let pending = 0;
    let failed = 0;
    let publishedRoutesCount = 0;
    let inProgressRoutesCount = 0;
    let completedRoutesCount = 0;

    const driverMap = new Map<
      string,
      {
        driverId: string;
        driverName: string;
        vehicleInfo: string | null;
        driverActive: boolean;
        routesCount: number;
        activeRoutesCount: number;
        total: number;
        completed: number;
        pending: number;
        failed: number;
        routes: Array<{
          id: string;
          title: string;
          status: string;
          startedAt: Date | null;
          completedAt: Date | null;
          tracking: {
            consentStatus: string;
            signalState: string;
            lastLocationAt: Date | null;
            inactiveMinutes: number | null;
            isInactiveAlert: boolean;
          };
          counts: ReturnType<typeof computeStopCounts>;
        }>;
      }
    >();

    const activeRoutes = sortedRoutes.map((route) => {
      const counts = computeStopCounts(route.stops);
      const signal = computeTrackingSignal({
        routeStatus: route.status,
        trackingConsentStatus: route.trackingConsentStatus,
        startedAt: route.startedAt,
        lastLocationAt: route.lastLocationAt,
        lastStopExecutedAt: extractLatestStopExecutedAt(route.stops),
      });

      totalDeliveries += counts.total;
      completed += counts.completed;
      pending += counts.pending;
      failed += counts.failed;

      if (route.status === 'PUBLISHED') publishedRoutesCount += 1;
      else if (route.status === 'IN_PROGRESS') inProgressRoutesCount += 1;
      else if (route.status === 'COMPLETED') completedRoutesCount += 1;

      const existingDriver = driverMap.get(route.driverId);
      const isActiveRoute = route.status === 'PUBLISHED' || route.status === 'IN_PROGRESS';

      const driverRouteEntry = {
        id: route.id,
        title: route.title,
        status: route.status,
        startedAt: route.startedAt,
        completedAt: route.completedAt,
        tracking: {
          consentStatus: route.trackingConsentStatus,
          signalState: signal.signalState,
          lastLocationAt: route.lastLocationAt,
          inactiveMinutes: signal.inactiveMinutes,
          isInactiveAlert: signal.isInactiveAlert,
        },
        counts,
      };

      if (existingDriver) {
        existingDriver.routesCount += 1;
        if (isActiveRoute) existingDriver.activeRoutesCount += 1;
        existingDriver.total += counts.total;
        existingDriver.completed += counts.completed;
        existingDriver.pending += counts.pending;
        existingDriver.failed += counts.failed;
        existingDriver.routes.push(driverRouteEntry);
      } else {
        driverMap.set(route.driverId, {
          driverId: route.driver.id,
          driverName: route.driver.name,
          vehicleInfo: route.driver.vehicleInfo,
          driverActive: route.driver.active,
          routesCount: 1,
          activeRoutesCount: isActiveRoute ? 1 : 0,
          total: counts.total,
          completed: counts.completed,
          pending: counts.pending,
          failed: counts.failed,
          routes: [driverRouteEntry],
        });
      }

      return {
        id: route.id,
        title: route.title,
        routeDate: route.routeDate,
        status: route.status,
        originAddress: route.originAddress,
        returnToBase: route.returnToBase,
        isStandard: route.isStandard,
        notes: route.notes,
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
        publishedAt: route.publishedAt,
        startedAt: route.startedAt,
        completedAt: route.completedAt,
        driver: route.driver,
        counts,
        stops: route.stops.map((s) => ({
          id: s.id,
          sequenceOrder: s.sequenceOrder,
          status: s.status,
          executedAt: s.executedAt,
          receiverName: s.receiverName,
          failureReason: s.failureReason,
          executionNotes: s.executionNotes,
          completedByDriverId: s.completedByDriverId,
          completedByDriverName: s.completedByDriver?.name ?? null,
          delivery: {
            id: s.delivery.id,
            recipientName: s.delivery.recipientName,
            recipientPhone: s.delivery.recipientPhone,
            addressText: s.delivery.addressText,
            orderCode: s.delivery.orderCode,
            isStandard: s.delivery.isStandard,
            productNotes: s.delivery.productNotes,
            notes: s.delivery.notes,
            status: s.delivery.status,
            canBeScheduled:
              s.delivery.status === 'FAILED' && s.delivery.currentRouteId === null,
          },
        })),
      };
    });

    type DashboardAlert = {
      id: string;
      kind: 'INACTIVITY' | 'STOP_FAILED';
      severity: 'warning' | 'danger';
      routeId: string;
      routeTitle: string;
      driverName: string;
      title: string;
      detail: string | null;
      timestamp: string;
    };

    const alerts: DashboardAlert[] = [];
    const nowIso = new Date().toISOString();

    for (const r of activeRoutes) {
      if (r.status === 'IN_PROGRESS' && r.tracking.isInactiveAlert) {
        alerts.push({
          id: `inactivity-${r.id}`,
          kind: 'INACTIVITY',
          severity: 'warning',
          routeId: r.id,
          routeTitle: r.title,
          driverName: r.driver.name,
          title: `${r.driver.name} sem sinal/atualização há ${r.tracking.inactiveMinutes ?? r.tracking.inactivityThresholdMinutes} min`,
          detail: `Rota "${r.title}" em andamento sem ping GPS recente nem atualização de entrega.`,
          timestamp: r.tracking.lastLocationAt?.toISOString() ?? r.startedAt?.toISOString() ?? nowIso,
        });
      }

      for (const stop of r.stops) {
        if (stop.status === 'FAILED') {
          alerts.push({
            id: `failed-${stop.id}`,
            kind: 'STOP_FAILED',
            severity: 'danger',
            routeId: r.id,
            routeTitle: r.title,
            driverName: r.driver.name,
            title: `Ocorrência em ${stop.delivery.recipientName}`,
            detail: stop.executionNotes ?? stop.failureReason ?? null,
            timestamp: stop.executedAt?.toISOString() ?? nowIso,
          });
        }
      }
    }

    const byDriver = Array.from(driverMap.values())
      .map((entry) => ({
        ...entry,
        completionRate:
          entry.total > 0 ? Math.round((entry.completed / entry.total) * 100) : 0,
      }))
      .sort((a, b) => {
        if (b.activeRoutesCount !== a.activeRoutesCount) {
          return b.activeRoutesCount - a.activeRoutesCount;
        }
        if (b.failed !== a.failed) {
          return b.failed - a.failed;
        }
        return a.driverName.localeCompare(b.driverName, 'pt-BR');
      });

    return {
      date,
      totals: {
        routesCount: sortedRoutes.length,
        publishedRoutesCount,
        inProgressRoutesCount,
        completedRoutesCount,
        draftRoutesCount,
        totalDeliveries,
        completed,
        pending,
        failed,
        completionRate:
          totalDeliveries > 0 ? Math.round((completed / totalDeliveries) * 100) : 0,
      },
      byDriver,
      activeRoutes,
      alerts,
    };
  },

  /**
   * Mapa único em tempo real de todas as unidades de entrega do dia:
   * Retorna todas as entregas numeradas (rotas do dia + entregas avulsas criadas no dia),
   * status normalizado (COMPLETED=verde, PENDING=amarelo, ISSUE=vermelho),
   * descrição detalhada, distância em km (da base e do trecho) e dados da rota vinculada.
   */
  async getLiveDeliveriesMap(tenantId: string, requestedDate?: string) {
    const date = requestedDate ?? getTodayIsoDate();
    const { start: dayStart, end: dayEnd } = getDayBoundsUtc(date);

    const [tenant, routes, unallocatedDeliveries] = await Promise.all([
      prisma.tenant.findUnique({
        where: { id: tenantId },
        select: {
          defaultOriginAddress: true,
          defaultOriginLat: true,
          defaultOriginLng: true,
        },
      }),
      prisma.route.findMany({
        where: {
          tenantId,
          routeDate: date,
          status: { in: ['IN_PROGRESS', 'PUBLISHED', 'COMPLETED', 'DRAFT'] },
        },
        include: {
          driver: {
            select: {
              id: true,
              name: true,
              phone: true,
              vehicleInfo: true,
              active: true,
            },
          },
          stops: {
            where: { status: { not: 'REMOVED' } },
            orderBy: { sequenceOrder: 'asc' },
            include: {
              delivery: {
                select: {
                  id: true,
                  recipientName: true,
                  recipientPhone: true,
                  addressText: true,
                  lat: true,
                  lng: true,
                  orderCode: true,
                  isStandard: true,
                  productNotes: true,
                  notes: true,
                  status: true,
                },
              },
            },
          },
        },
        orderBy: [{ createdAt: 'asc' }],
      }),
      prisma.delivery.findMany({
        where: {
          tenantId,
          currentRouteId: null,
          status: { in: ['PENDING', 'FAILED'] },
          createdAt: { gte: dayStart, lte: dayEnd },
        },
        orderBy: [{ createdAt: 'asc' }],
        select: {
          id: true,
          recipientName: true,
          recipientPhone: true,
          addressText: true,
          lat: true,
          lng: true,
          orderCode: true,
          isStandard: true,
          productNotes: true,
          notes: true,
          status: true,
        },
      }),
    ]);

    const sortedRoutes = [...routes].sort((a, b) => {
      const pA = ROUTE_STATUS_PRIORITY[a.status] ?? 9;
      const pB = ROUTE_STATUS_PRIORITY[b.status] ?? 9;
      if (pA !== pB) return pA - pB;
      return a.createdAt.getTime() - b.createdAt.getTime();
    });

    const basePoint =
      tenant?.defaultOriginLat != null && tenant?.defaultOriginLng != null
        ? { lat: tenant.defaultOriginLat, lng: tenant.defaultOriginLng }
        : null;

    const includedDeliveryIds = new Set<string>();
    let mapNumber = 0;
    let completedCount = 0;
    let pendingCount = 0;
    let issuesCount = 0;
    let geocodedCount = 0;

    type LiveMapDeliveryItem = {
      id: string;
      mapNumber: number;
      deliveryId: string;
      recipientName: string;
      mapStatus: 'COMPLETED' | 'PENDING' | 'ISSUE';
      rawStatus: string;
      lat: number | null;
      lng: number | null;
      distanceKm: number | null;
      legDistanceKm: number | null;
      description: {
        orderCode: string | null;
        productNotes: string | null;
        notes: string | null;
        addressText: string;
        recipientPhone: string | null;
        isStandard: boolean;
        failureReason: string | null;
        executionNotes: string | null;
        receiverName: string | null;
        executedAt: Date | null;
      };
      route: {
        id: string;
        title: string;
        status: string;
        driverName: string;
        vehicleInfo: string | null;
        sequenceOrder: number;
        totalStops: number;
        estimatedDistanceKm: number | null;
        estimatedDurationSeconds: number | null;
      } | null;
    };

    const deliveries: LiveMapDeliveryItem[] = [];

    const routeSummaries = sortedRoutes.map((route) => {
      const routeOrigin =
        route.originLat != null && route.originLng != null
          ? { lat: route.originLat, lng: route.originLng }
          : basePoint;

      let prevPoint = routeOrigin;
      const totalStops = route.stops.length;
      const routeEstimatedKm =
        route.estimatedDistanceMeters != null ? roundKm(route.estimatedDistanceMeters) : null;

      const pathCoordinates: Array<{ lat: number; lng: number }> = [];
      if (routeOrigin) {
        pathCoordinates.push(routeOrigin);
      }

      for (const stop of route.stops) {
        includedDeliveryIds.add(stop.delivery.id);
        mapNumber += 1;

        const mapStatus = toMapDeliveryStatus(stop.status);
        if (mapStatus === 'COMPLETED') completedCount += 1;
        else if (mapStatus === 'ISSUE') issuesCount += 1;
        else pendingCount += 1;

        const hasCoords = stop.delivery.lat != null && stop.delivery.lng != null;
        if (hasCoords) {
          geocodedCount += 1;
          pathCoordinates.push({ lat: stop.delivery.lat!, lng: stop.delivery.lng! });
        }

        const currentPoint = hasCoords
          ? { lat: stop.delivery.lat!, lng: stop.delivery.lng! }
          : null;

        const distanceKm =
          currentPoint && routeOrigin
            ? roundKm(estimateRoadDistanceMeters(routeOrigin, currentPoint))
            : null;

        const legDistanceKm =
          currentPoint && prevPoint
            ? roundKm(estimateRoadDistanceMeters(prevPoint, currentPoint))
            : distanceKm;

        if (currentPoint) {
          prevPoint = currentPoint;
        }

        deliveries.push({
          id: stop.id,
          mapNumber,
          deliveryId: stop.delivery.id,
          recipientName: stop.delivery.recipientName,
          mapStatus,
          rawStatus: stop.status,
          lat: stop.delivery.lat,
          lng: stop.delivery.lng,
          distanceKm,
          legDistanceKm,
          description: {
            orderCode: stop.delivery.orderCode,
            productNotes: stop.delivery.productNotes,
            notes: stop.delivery.notes,
            addressText: stop.delivery.addressText,
            recipientPhone: stop.delivery.recipientPhone,
            isStandard: stop.delivery.isStandard,
            failureReason: stop.failureReason,
            executionNotes: stop.executionNotes,
            receiverName: stop.receiverName,
            executedAt: stop.executedAt,
          },
          route: {
            id: route.id,
            title: route.title,
            status: route.status,
            driverName: route.driver.name,
            vehicleInfo: route.driver.vehicleInfo,
            sequenceOrder: stop.sequenceOrder,
            totalStops,
            estimatedDistanceKm: routeEstimatedKm,
            estimatedDurationSeconds: route.estimatedDurationSeconds,
          },
        });
      }

      const lastLocation =
        route.status === 'IN_PROGRESS' &&
        route.trackingConsentStatus === 'GRANTED' &&
        route.lastLocationLat != null &&
        route.lastLocationLng != null
          ? {
              lat: route.lastLocationLat,
              lng: route.lastLocationLng,
              recordedAt: route.lastLocationAt,
            }
          : null;

      return {
        id: route.id,
        title: route.title,
        status: route.status,
        driverName: route.driver.name,
        vehicleInfo: route.driver.vehicleInfo,
        totalStops,
        estimatedDistanceKm: routeEstimatedKm,
        originLat: route.originLat,
        originLng: route.originLng,
        lastLocation,
        pathCoordinates,
      };
    });

    for (const del of unallocatedDeliveries) {
      if (includedDeliveryIds.has(del.id)) continue;
      mapNumber += 1;

      const mapStatus = toMapDeliveryStatus(del.status);
      if (mapStatus === 'COMPLETED') completedCount += 1;
      else if (mapStatus === 'ISSUE') issuesCount += 1;
      else pendingCount += 1;

      const hasCoords = del.lat != null && del.lng != null;
      if (hasCoords) {
        geocodedCount += 1;
      }

      const distanceKm =
        hasCoords && basePoint
          ? roundKm(estimateRoadDistanceMeters(basePoint, { lat: del.lat!, lng: del.lng! }))
          : null;

      deliveries.push({
        id: `unallocated-${del.id}`,
        mapNumber,
        deliveryId: del.id,
        recipientName: del.recipientName,
        mapStatus,
        rawStatus: del.status,
        lat: del.lat,
        lng: del.lng,
        distanceKm,
        legDistanceKm: distanceKm,
        description: {
          orderCode: del.orderCode,
          productNotes: del.productNotes,
          notes: del.notes,
          addressText: del.addressText,
          recipientPhone: del.recipientPhone,
          isStandard: del.isStandard,
          failureReason: null,
          executionNotes: null,
          receiverName: null,
          executedAt: null,
        },
        route: null,
      });
    }

    return {
      date,
      base: tenant
        ? {
            address: tenant.defaultOriginAddress,
            lat: tenant.defaultOriginLat,
            lng: tenant.defaultOriginLng,
          }
        : null,
      summary: {
        total: deliveries.length,
        completed: completedCount,
        pending: pendingCount,
        issues: issuesCount,
        geocodedCount,
        ungeocodedCount: deliveries.length - geocodedCount,
        routesCount: routeSummaries.length,
      },
      routes: routeSummaries,
      deliveries,
    };
  },

  /**
   * RF-018 / RN-001 / RN-003:
   * Lista rotas encerradas (COMPLETED) da empresa com filtros opcionais por período e motorista.
   * Preserva integralmente o histórico de motoristas desativados.
   */
  async listHistoryRoutes(tenantId: string, query: HistoryRoutesQuery) {
    const where: Prisma.RouteWhereInput = {
      tenantId,
      status: 'COMPLETED',
      ...(query.driverId ? { driverId: query.driverId } : {}),
    };

    if (query.dateFrom || query.dateTo) {
      where.routeDate = {
        ...(query.dateFrom ? { gte: query.dateFrom } : {}),
        ...(query.dateTo ? { lte: query.dateTo } : {}),
      };
    }

    const [routes, drivers] = await Promise.all([
      prisma.route.findMany({
        where,
        orderBy: [{ routeDate: 'desc' }, { completedAt: 'desc' }, { createdAt: 'desc' }],
        include: {
          driver: {
            select: {
              id: true,
              name: true,
              vehicleInfo: true,
              active: true,
            },
          },
          stops: {
            where: { status: { not: 'REMOVED' } },
            select: {
              status: true,
              delivery: {
                select: {
                  status: true,
                  currentRouteId: true,
                },
              },
            },
          },
        },
      }),
      prisma.user.findMany({
        where: {
          tenantId,
          role: 'DRIVER',
        },
        orderBy: [{ active: 'desc' }, { name: 'asc' }],
        select: {
          id: true,
          name: true,
          vehicleInfo: true,
          active: true,
        },
      }),
    ]);

    return {
      items: routes.map((route) => {
        const counts = computeStopCounts(route.stops);
        const reschedulableFailedCount = route.stops.filter(
          (s) =>
            s.status === 'FAILED' &&
            s.delivery.status === 'FAILED' &&
            s.delivery.currentRouteId === null
        ).length;

        return {
          id: route.id,
          title: route.title,
          routeDate: route.routeDate,
          status: route.status,
          originAddress: route.originAddress,
          returnToBase: route.returnToBase,
          isStandard: route.isStandard,
          notes: route.notes,
          estimatedDistanceMeters: route.estimatedDistanceMeters,
          estimatedDurationSeconds: route.estimatedDurationSeconds,
          startedAt: route.startedAt,
          completedAt: route.completedAt,
          driver: route.driver,
          counts,
          reschedulableFailedCount,
        };
      }),
      drivers,
    };
  },

  /**
   * RF-018 / RN-001 / RN-011 / RN-013 / RN-015 / RN-018:
   * Detalha uma rota encerrada com todas as paradas (desfecho, horário, recebedor,
   * motivo de falha, autoria original e disponibilidade p/ reagendar) e logs de auditoria.
   */
  async getHistoryRouteDetail(tenantId: string, routeId: string) {
    const route = await prisma.route.findFirst({
      where: {
        id: routeId,
        tenantId,
        status: 'COMPLETED',
      },
      include: {
        driver: {
          select: {
            id: true,
            name: true,
            phone: true,
            vehicleInfo: true,
            active: true,
          },
        },
        stops: {
          where: { status: { not: 'REMOVED' } },
          orderBy: { sequenceOrder: 'asc' },
          include: {
            delivery: {
              select: {
                id: true,
                recipientName: true,
                recipientPhone: true,
                addressText: true,
                orderCode: true,
                isStandard: true,
                productNotes: true,
                notes: true,
                status: true,
                currentRouteId: true,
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
      },
    });

    if (!route) {
      throw new AppError(
        404,
        'HISTORY_ROUTE_NOT_FOUND',
        'Rota encerrada não encontrada no histórico desta empresa.'
      );
    }

    const logs = await prisma.deliveryStatusLog.findMany({
      where: {
        tenantId,
        routeId: route.id,
      },
      orderBy: { createdAt: 'asc' },
      include: {
        delivery: {
          select: {
            id: true,
            recipientName: true,
            orderCode: true,
          },
        },
        changedBy: {
          select: {
            id: true,
            name: true,
            role: true,
          },
        },
      },
    });

    const counts = computeStopCounts(route.stops);

    return {
      route: {
        id: route.id,
        title: route.title,
        routeDate: route.routeDate,
        status: route.status,
        originAddress: route.originAddress,
        returnToBase: route.returnToBase,
        isStandard: route.isStandard,
        notes: route.notes,
        estimatedDistanceMeters: route.estimatedDistanceMeters,
        estimatedDurationSeconds: route.estimatedDurationSeconds,
        publishedAt: route.publishedAt,
        startedAt: route.startedAt,
        completedAt: route.completedAt,
        driver: route.driver,
        counts,
      },
      stops: route.stops.map((s) => ({
        id: s.id,
        sequenceOrder: s.sequenceOrder,
        status: s.status,
        executedAt: s.executedAt,
        receiverName: s.receiverName,
        failureReason: s.failureReason,
        executionNotes: s.executionNotes,
        completedByDriverId: s.completedByDriverId,
        completedByDriverName: s.completedByDriver?.name ?? null,
        delivery: {
          id: s.delivery.id,
          recipientName: s.delivery.recipientName,
          recipientPhone: s.delivery.recipientPhone,
          addressText: s.delivery.addressText,
          orderCode: s.delivery.orderCode,
          isStandard: s.delivery.isStandard,
          productNotes: s.delivery.productNotes,
          notes: s.delivery.notes,
          status: s.delivery.status,
          canBeScheduled:
            s.delivery.status === 'FAILED' && s.delivery.currentRouteId === null,
        },
      })),
      logs: logs.map((log) => ({
        id: log.id,
        deliveryId: log.deliveryId,
        recipientName: log.delivery.recipientName,
        orderCode: log.delivery.orderCode,
        changedByUserId: log.changedByUserId,
        changedByName: log.changedBy.name,
        changedByRole: log.changedBy.role,
        previousStatus: log.previousStatus,
        newStatus: log.newStatus,
        reason: log.reason,
        notes: log.notes,
        createdAt: log.createdAt,
      })),
    };
  },
};
