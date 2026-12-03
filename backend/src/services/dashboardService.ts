import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import type { HistoryRoutesQuery } from '../schemas/dashboardSchema.js';
import { AppError } from '../utils/errors.js';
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
};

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
