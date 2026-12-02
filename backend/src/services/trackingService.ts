import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { locationPingRepository } from '../repositories/locationPingRepository.js';
import { routeRepository } from '../repositories/routeRepository.js';
import type {
  LocationPingInput,
  TrackingConsentStatus,
  TrackingSignalState,
} from '../schemas/trackingSchema.js';
import { AppError } from '../utils/errors.js';
import { trackingWsHub } from './trackingWsHub.js';

export const ONLINE_FRESHNESS_MINUTES = 2;

export interface SignalComputationInput {
  routeStatus: string;
  trackingConsentStatus: string;
  startedAt: Date | null;
  lastLocationAt: Date | null;
  lastStopExecutedAt: Date | null;
}

export interface SignalComputationResult {
  signalState: TrackingSignalState;
  inactiveMinutes: number | null;
  isInactiveAlert: boolean;
  inactivityThresholdMinutes: number;
}

/**
 * TRD §5.3 / RN-017 / PR-005:
 * Função pura e determinística para classificar o sinal GPS e detectar alerta de inatividade.
 * - NO_CONSENT: trackingConsentStatus !== 'GRANTED'
 * - NO_SIGNAL: GRANTED porém nenhum ping GPS recebido ainda (alerta se rota IN_PROGRESS sem atividade > limiar)
 * - ONLINE: último ping (ou atividade de parada) <= 2 min
 * - STALE: sem sinal recente (> 2 min); isInactiveAlert = true quando sem ping E sem atividade de parada >= limiar (padrão 5 min)
 */
export function computeTrackingSignal(
  input: SignalComputationInput,
  now: Date = new Date(),
  inactivityThresholdMinutes: number = env.TRACKING_INACTIVITY_THRESHOLD_MINUTES
): SignalComputationResult {
  if (input.trackingConsentStatus !== 'GRANTED') {
    return {
      signalState: 'NO_CONSENT',
      inactiveMinutes: null,
      isInactiveAlert: false,
      inactivityThresholdMinutes,
    };
  }

  const nowMs = now.getTime();
  const isInProgress = input.routeStatus === 'IN_PROGRESS';

  const latestActivityMs = Math.max(
    input.lastLocationAt ? input.lastLocationAt.getTime() : 0,
    input.lastStopExecutedAt ? input.lastStopExecutedAt.getTime() : 0
  );

  if (!input.lastLocationAt) {
    const referenceMs =
      latestActivityMs > 0
        ? latestActivityMs
        : input.startedAt
          ? input.startedAt.getTime()
          : null;

    const inactiveMinutes =
      referenceMs !== null ? Math.max(0, Math.floor((nowMs - referenceMs) / 60_000)) : null;

    const isInactiveAlert =
      isInProgress && inactiveMinutes !== null && inactiveMinutes >= inactivityThresholdMinutes;

    return {
      signalState: 'NO_SIGNAL',
      inactiveMinutes,
      isInactiveAlert,
      inactivityThresholdMinutes,
    };
  }

  const activityReferenceMs = latestActivityMs > 0 ? latestActivityMs : input.lastLocationAt.getTime();
  const elapsedMs = Math.max(0, nowMs - activityReferenceMs);
  const elapsedMinutesFloat = elapsedMs / 60_000;
  const inactiveMinutes = Math.floor(elapsedMinutesFloat);

  if (elapsedMinutesFloat <= ONLINE_FRESHNESS_MINUTES) {
    return {
      signalState: 'ONLINE',
      inactiveMinutes,
      isInactiveAlert: false,
      inactivityThresholdMinutes,
    };
  }

  return {
    signalState: 'STALE',
    inactiveMinutes,
    isInactiveAlert: isInProgress && elapsedMinutesFloat >= inactivityThresholdMinutes,
    inactivityThresholdMinutes,
  };
}

export function extractLatestStopExecutedAt(
  stops: Array<{ executedAt: Date | null }>
): Date | null {
  let latest: Date | null = null;
  for (const s of stops) {
    if (s.executedAt && (!latest || s.executedAt.getTime() > latest.getTime())) {
      latest = s.executedAt;
    }
  }
  return latest;
}

export const trackingService = {
  /**
   * RF-013 / RF-019 / RN-016 / RN-017 / RNF-002:
   * Registra um ping GPS do motorista (via WS ou fallback REST).
   * Rejeita com 409 TRACKING_NOT_ALLOWED se a rota não estiver IN_PROGRESS
   * ou se trackingConsentStatus !== 'GRANTED'.
   */
  async recordDriverLocation(
    tenantId: string,
    driverId: string,
    routeId: string,
    input: LocationPingInput
  ) {
    const route = await prisma.route.findFirst({
      where: {
        id: routeId,
        tenantId,
        driverId,
      },
      select: {
        id: true,
        status: true,
        trackingConsentStatus: true,
      },
    });

    if (!route) {
      throw new AppError(404, 'ROUTE_NOT_FOUND', 'Rota não encontrada para este motorista.');
    }

    if (route.status !== 'IN_PROGRESS') {
      throw new AppError(
        409,
        'TRACKING_NOT_ALLOWED',
        'O envio de localização é permitido exclusivamente enquanto a rota está Em Andamento.'
      );
    }

    if (route.trackingConsentStatus !== 'GRANTED') {
      throw new AppError(
        409,
        'TRACKING_NOT_ALLOWED',
        'O compartilhamento de localização requer consentimento ativo do motorista.'
      );
    }

    const parsedRecordedAt = input.recordedAt ? new Date(input.recordedAt) : new Date();
    const now = new Date();
    // Evita timestamps absurdos no futuro (> 2 min à frente do relógio do servidor)
    const safeRecordedAt =
      Number.isNaN(parsedRecordedAt.getTime()) ||
      parsedRecordedAt.getTime() > now.getTime() + 2 * 60_000
        ? now
        : parsedRecordedAt;

    const ping = await locationPingRepository.recordPingWithPruning(tenantId, routeId, driverId, {
      lat: input.lat,
      lng: input.lng,
      accuracyMeters: input.accuracyMeters ?? null,
      heading: input.heading ?? null,
      speedMps: input.speedMps ?? null,
      recordedAt: safeRecordedAt,
    });

    const recordedAtIso = ping.recordedAt.toISOString();

    trackingWsHub.broadcastLocation(tenantId, routeId, {
      driverId,
      lat: ping.lat,
      lng: ping.lng,
      accuracyMeters: ping.accuracyMeters,
      heading: ping.heading,
      speedMps: ping.speedMps,
      recordedAt: recordedAtIso,
    });

    return {
      routeId,
      recordedAt: recordedAtIso,
      lat: ping.lat,
      lng: ping.lng,
      accuracyMeters: ping.accuracyMeters,
      heading: ping.heading,
      speedMps: ping.speedMps,
    };
  },

  /**
   * RF-019 / RN-001 / RN-017:
   * Visão ao vivo de uma rota para o Gestor (modal "Acompanhar ao Vivo"):
   * posição GPS atual, trilha recente (até 100 pontos), status determinístico do sinal,
   * progresso das paradas e feed cronológico de eventos/alertas.
   */
  async getLiveRouteView(tenantId: string, routeId: string, now: Date = new Date()) {
    const route = await routeRepository.findDetailById(tenantId, routeId);
    if (!route) {
      throw new AppError(404, 'ROUTE_NOT_FOUND', 'Rota não encontrada nesta empresa.');
    }

    const [recentTrail, logs] = await Promise.all([
      locationPingRepository.listRecentTrail(tenantId, routeId),
      prisma.deliveryStatusLog.findMany({
        where: { tenantId, routeId },
        orderBy: { createdAt: 'desc' },
        take: 30,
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
      }),
    ]);

    const lastStopExecutedAt = extractLatestStopExecutedAt(route.stops);
    const signal = computeTrackingSignal(
      {
        routeStatus: route.status,
        trackingConsentStatus: route.trackingConsentStatus,
        startedAt: route.startedAt,
        lastLocationAt: route.lastLocationAt,
        lastStopExecutedAt,
      },
      now
    );

    let completed = 0;
    let failed = 0;
    let pending = 0;
    for (const s of route.stops) {
      if (s.status === 'COMPLETED') completed += 1;
      else if (s.status === 'FAILED') failed += 1;
      else if (s.status === 'PENDING') pending += 1;
    }
    const total = route.stops.length;
    const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

    type LiveFeedEvent = {
      id: string;
      kind: 'INACTIVITY_ALERT' | 'STOP_COMPLETED' | 'STOP_FAILED' | 'STOP_UPDATED' | 'ROUTE_STARTED';
      severity: 'info' | 'success' | 'warning' | 'danger';
      title: string;
      detail: string | null;
      timestamp: string;
    };

    const feed: LiveFeedEvent[] = [];

    if (signal.isInactiveAlert) {
      feed.push({
        id: `inactivity-${route.id}`,
        kind: 'INACTIVITY_ALERT',
        severity: 'warning',
        title: `Inatividade detectada (${signal.inactiveMinutes ?? signal.inactivityThresholdMinutes} min sem atualização)`,
        detail:
          'Sem ping GPS nem atualização de parada acima da janela de tolerância configurada.',
        timestamp: now.toISOString(),
      });
    }

    for (const log of logs) {
      if (log.newStatus === 'COMPLETED') {
        feed.push({
          id: log.id,
          kind: 'STOP_COMPLETED',
          severity: 'success',
          title: `Entrega concluída: ${log.delivery.recipientName}`,
          detail: log.notes ?? `Confirmada por ${log.changedBy.name}`,
          timestamp: log.createdAt.toISOString(),
        });
      } else if (log.newStatus === 'FAILED') {
        feed.push({
          id: log.id,
          kind: 'STOP_FAILED',
          severity: 'danger',
          title: `Ocorrência registrada: ${log.delivery.recipientName}`,
          detail: log.notes ?? log.reason ?? `Registrada por ${log.changedBy.name}`,
          timestamp: log.createdAt.toISOString(),
        });
      } else {
        feed.push({
          id: log.id,
          kind: 'STOP_UPDATED',
          severity: 'info',
          title: `Atualização em ${log.delivery.recipientName} (${log.previousStatus} → ${log.newStatus})`,
          detail: log.notes ?? `Por ${log.changedBy.name}`,
          timestamp: log.createdAt.toISOString(),
        });
      }
    }

    if (route.startedAt) {
      feed.push({
        id: `started-${route.id}`,
        kind: 'ROUTE_STARTED',
        severity: 'info',
        title: `Rota iniciada por ${route.driver.name}`,
        detail:
          route.trackingConsentStatus === 'GRANTED'
            ? 'Compartilhamento de localização GPS autorizado.'
            : 'Executando sem compartilhamento de localização GPS.',
        timestamp: route.startedAt.toISOString(),
      });
    }

    return {
      route: {
        id: route.id,
        title: route.title,
        routeDate: route.routeDate,
        status: route.status,
        originAddress: route.originAddress,
        originLat: route.originLat,
        originLng: route.originLng,
        returnToBase: route.returnToBase,
        notes: route.notes,
        startedAt: route.startedAt,
        completedAt: route.completedAt,
        driver: route.driver,
      },
      tracking: {
        consentStatus: route.trackingConsentStatus as TrackingConsentStatus,
        consentUpdatedAt: route.trackingConsentUpdatedAt,
        lastLocation:
          route.lastLocationLat !== null &&
          route.lastLocationLng !== null &&
          route.lastLocationAt !== null
            ? {
                lat: route.lastLocationLat,
                lng: route.lastLocationLng,
                accuracyMeters: route.lastLocationAccuracyMeters,
                heading: route.lastLocationHeading,
                speedMps: route.lastLocationSpeedMps,
                recordedAt: route.lastLocationAt,
              }
            : null,
        signalState: signal.signalState,
        inactiveMinutes: signal.inactiveMinutes,
        isInactiveAlert: signal.isInactiveAlert,
        inactivityThresholdMinutes: signal.inactivityThresholdMinutes,
        recentTrail,
      },
      progress: {
        total,
        completed,
        pending,
        failed,
        completionRate,
      },
      stops: route.stops.map((stop) => ({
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
      feed,
    };
  },
};
