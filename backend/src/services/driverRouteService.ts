import { prisma } from '../config/prisma.js';
import { routeRepository } from '../repositories/routeRepository.js';
import {
  FAILURE_REASON_LABELS,
  type CompleteStopInput,
  type FailStopInput,
  type RevertStopInput,
  type StartRouteInput,
} from '../schemas/executionSchema.js';
import type { UpdateTrackingConsentInput } from '../schemas/trackingSchema.js';
import { AppError } from '../utils/errors.js';
import { assertRouteTransition } from '../utils/stateMachine.js';
import { sseHub } from './sseHub.js';
import { computeTrackingSignal, extractLatestStopExecutedAt } from './trackingService.js';
import { trackingWsHub } from './trackingWsHub.js';

type DriverRouteRecord = NonNullable<
  Awaited<ReturnType<typeof routeRepository.findOwnedByDriver>>
>;

function computeCounts(stops: Array<{ status: string }>) {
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

function serializeDriverRouteDetail(route: DriverRouteRecord) {
  const counts = computeCounts(route.stops);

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
      trackingConsentStatus: route.trackingConsentStatus,
      trackingConsentUpdatedAt: route.trackingConsentUpdatedAt,
      lastLocationAt: route.lastLocationAt,
      estimatedDistanceMeters: route.estimatedDistanceMeters,
      estimatedDurationSeconds: route.estimatedDurationSeconds,
      publishedAt: route.publishedAt,
      startedAt: route.startedAt,
      completedAt: route.completedAt,
      counts,
    },
    stops: route.stops.map((s) => ({
      id: s.id,
      routeId: s.routeId,
      deliveryId: s.deliveryId,
      sequenceOrder: s.sequenceOrder,
      status: s.status,
      completedByDriverId: s.completedByDriverId,
      completedByDriverName: s.completedByDriver?.name ?? null,
      executedAt: s.executedAt,
      receiverName: s.receiverName,
      failureReason: s.failureReason,
      executionNotes: s.executionNotes,
      delivery: {
        id: s.delivery.id,
        recipientName: s.delivery.recipientName,
        recipientPhone: s.delivery.recipientPhone,
        addressText: s.delivery.addressText,
        lat: s.delivery.lat,
        lng: s.delivery.lng,
        orderCode: s.delivery.orderCode,
        isStandard: s.delivery.isStandard,
        productNotes: s.delivery.productNotes,
        notes: s.delivery.notes,
        status: s.delivery.status,
      },
    })),
    allStopsResolved: counts.total > 0 && counts.pending === 0,
  };
}

function assertRouteInProgressForExecution(status: string): void {
  if (status === 'COMPLETED' || status === 'CANCELLED') {
    throw new AppError(
      409,
      'ROUTE_CLOSED',
      'Esta rota já foi encerrada e não pode mais ser alterada pelo motorista.'
    );
  }
  if (status !== 'IN_PROGRESS') {
    throw new AppError(
      409,
      'ROUTE_NOT_STARTED',
      'Inicie a rota antes de confirmar ou alterar o status das entregas.'
    );
  }
}

export const driverRouteService = {
  /**
   * RF-012 / RN-001 / RN-009 / RN-010:
   * Lista rotas PUBLISHED e IN_PROGRESS atribuídas ao motorista autenticado.
   */
  async listMyRoutes(tenantId: string, driverId: string) {
    const routes = await routeRepository.listVisibleForDriver(tenantId, driverId);

    return {
      items: routes.map((r) => ({
        id: r.id,
        title: r.title,
        routeDate: r.routeDate,
        status: r.status,
        originAddress: r.originAddress,
        originLat: r.originLat,
        originLng: r.originLng,
        returnToBase: r.returnToBase,
        notes: r.notes,
        trackingConsentStatus: r.trackingConsentStatus,
        trackingConsentUpdatedAt: r.trackingConsentUpdatedAt,
        lastLocationAt: r.lastLocationAt,
        estimatedDistanceMeters: r.estimatedDistanceMeters,
        estimatedDurationSeconds: r.estimatedDurationSeconds,
        publishedAt: r.publishedAt,
        startedAt: r.startedAt,
        counts: computeCounts(r.stops),
      })),
    };
  },

  /**
   * RF-012 / RN-001 / RN-009:
   * Detalha uma rota visível (PUBLISHED ou IN_PROGRESS) do motorista.
   */
  async getMyRouteDetail(tenantId: string, driverId: string, routeId: string) {
    const route = await routeRepository.findVisibleByIdForDriver(tenantId, driverId, routeId);
    if (!route) {
      throw new AppError(404, 'ROUTE_NOT_FOUND', 'Rota não encontrada ou ainda não liberada.');
    }

    return serializeDriverRouteDetail(route);
  },

  /**
   * RF-013 / RN-009 / RN-017:
   * Inicia execução da rota (PUBLISHED → IN_PROGRESS) registrando startedAt
   * e opcionalmente o consentimento inicial de compartilhamento GPS.
   */
  async startRoute(
    tenantId: string,
    driverId: string,
    routeId: string,
    input: StartRouteInput = {}
  ) {
    const route = await routeRepository.findOwnedByDriver(tenantId, driverId, routeId);
    if (!route) {
      throw new AppError(404, 'ROUTE_NOT_FOUND', 'Rota não encontrada ou ainda não liberada.');
    }

    assertRouteTransition(
      route.status,
      'IN_PROGRESS',
      'Somente rotas no status Liberada podem ser iniciadas.'
    );

    const startedAt = new Date();
    const consentStatus = input.trackingConsent ?? route.trackingConsentStatus;
    const consentUpdatedAt = input.trackingConsent ? startedAt : route.trackingConsentUpdatedAt;

    await prisma.route.update({
      where: { id: route.id },
      data: {
        status: 'IN_PROGRESS',
        startedAt,
        ...(input.trackingConsent
          ? {
              trackingConsentStatus: input.trackingConsent,
              trackingConsentUpdatedAt: startedAt,
            }
          : {}),
      },
    });

    sseHub.publish(tenantId, 'route.started', {
      routeId: route.id,
      driverId,
      startedAt: startedAt.toISOString(),
      trackingConsentStatus: consentStatus,
    });

    if (input.trackingConsent) {
      const signal = computeTrackingSignal(
        {
          routeStatus: 'IN_PROGRESS',
          trackingConsentStatus: consentStatus,
          startedAt,
          lastLocationAt: route.lastLocationAt,
          lastStopExecutedAt: extractLatestStopExecutedAt(route.stops),
        },
        startedAt
      );
      trackingWsHub.broadcastTrackingStatus(tenantId, route.id, {
        driverId,
        consentStatus,
        signalState: signal.signalState,
        timestamp: (consentUpdatedAt ?? startedAt).toISOString(),
      });
    }

    const refreshed = (await routeRepository.findOwnedByDriver(tenantId, driverId, routeId))!;
    return serializeDriverRouteDetail(refreshed);
  },

  /**
   * RF-013 / RF-019 / RN-017:
   * Atualiza explicitamente o consentimento de compartilhamento de localização GPS
   * durante rota IN_PROGRESS (GRANTED, DENIED ou REVOKED).
   */
  async updateTrackingConsent(
    tenantId: string,
    driverId: string,
    routeId: string,
    input: UpdateTrackingConsentInput
  ) {
    const route = await routeRepository.findOwnedByDriver(tenantId, driverId, routeId);
    if (!route) {
      throw new AppError(404, 'ROUTE_NOT_FOUND', 'Rota não encontrada ou ainda não liberada.');
    }

    assertRouteInProgressForExecution(route.status);

    const now = new Date();
    await prisma.route.update({
      where: { id: route.id },
      data: {
        trackingConsentStatus: input.status,
        trackingConsentUpdatedAt: now,
      },
    });

    const refreshed = (await routeRepository.findOwnedByDriver(tenantId, driverId, routeId))!;
    const signal = computeTrackingSignal(
      {
        routeStatus: refreshed.status,
        trackingConsentStatus: refreshed.trackingConsentStatus,
        startedAt: refreshed.startedAt,
        lastLocationAt: refreshed.lastLocationAt,
        lastStopExecutedAt: extractLatestStopExecutedAt(refreshed.stops),
      },
      now
    );

    trackingWsHub.broadcastTrackingStatus(tenantId, route.id, {
      driverId,
      consentStatus: refreshed.trackingConsentStatus,
      signalState: signal.signalState,
      timestamp: now.toISOString(),
    });

    sseHub.publish(tenantId, 'route.updated', {
      routeId: route.id,
      driverId,
      changeType: 'TRACKING_CONSENT_UPDATED',
      timestamp: now.toISOString(),
    });

    return serializeDriverRouteDetail(refreshed);
  },

  /**
   * RF-014 / RF-015 / RN-012 / RN-013 / RN-014:
   * Confirma entrega de qualquer parada PENDING (mesmo fora da ordem) ou FAILED (nova tentativa).
   */
  async completeStop(
    tenantId: string,
    driverId: string,
    routeId: string,
    stopId: string,
    input: CompleteStopInput
  ) {
    const route = await routeRepository.findOwnedByDriver(tenantId, driverId, routeId);
    if (!route) {
      throw new AppError(404, 'ROUTE_NOT_FOUND', 'Rota não encontrada ou ainda não liberada.');
    }

    assertRouteInProgressForExecution(route.status);

    const stop = route.stops.find((s) => s.id === stopId);
    if (!stop) {
      throw new AppError(404, 'STOP_NOT_FOUND', 'Parada não encontrada nesta rota.');
    }

    if (stop.status === 'COMPLETED') {
      throw new AppError(
        409,
        'STOP_ALREADY_COMPLETED',
        'Esta entrega já foi confirmada como concluída.'
      );
    }

    const now = new Date();
    const receiverName = input.receiverName ?? null;
    const executionNotes = input.executionNotes ?? null;
    const isRetry = stop.status === 'FAILED';

    const noteParts: string[] = [];
    if (isRetry) {
      noteParts.push('Nova tentativa concluída em campo.');
    }
    if (receiverName) {
      noteParts.push(`Recebedor: ${receiverName}.`);
    }
    if (executionNotes) {
      noteParts.push(executionNotes);
    }

    await prisma.$transaction(async (tx) => {
      await tx.routeStop.update({
        where: { id: stop.id },
        data: {
          status: 'COMPLETED',
          completedByDriverId: driverId,
          executedAt: now,
          receiverName,
          executionNotes,
          failureReason: null,
        },
      });

      await tx.delivery.update({
        where: { id: stop.deliveryId },
        data: {
          status: 'COMPLETED',
        },
      });

      await tx.deliveryStatusLog.create({
        data: {
          tenantId,
          deliveryId: stop.deliveryId,
          routeId: route.id,
          routeStopId: stop.id,
          changedByUserId: driverId,
          previousStatus: stop.status,
          newStatus: 'COMPLETED',
          reason: isRetry ? 'RETRY_SUCCESS' : null,
          notes: noteParts.length > 0 ? noteParts.join(' ') : null,
        },
      });
    });

    sseHub.publish(tenantId, 'stop.updated', {
      routeId: route.id,
      stopId: stop.id,
      deliveryId: stop.deliveryId,
      status: 'COMPLETED',
      driverId,
      timestamp: now.toISOString(),
    });

    const refreshed = (await routeRepository.findOwnedByDriver(tenantId, driverId, routeId))!;
    return serializeDriverRouteDetail(refreshed);
  },

  /**
   * RF-015 / RN-012 / RN-013 / RN-014:
   * Registra ocorrência (Não Realizada) exigindo motivo padronizado (e observação se OTHER).
   */
  async failStop(
    tenantId: string,
    driverId: string,
    routeId: string,
    stopId: string,
    input: FailStopInput
  ) {
    const route = await routeRepository.findOwnedByDriver(tenantId, driverId, routeId);
    if (!route) {
      throw new AppError(404, 'ROUTE_NOT_FOUND', 'Rota não encontrada ou ainda não liberada.');
    }

    assertRouteInProgressForExecution(route.status);

    const stop = route.stops.find((s) => s.id === stopId);
    if (!stop) {
      throw new AppError(404, 'STOP_NOT_FOUND', 'Parada não encontrada nesta rota.');
    }

    if (stop.status === 'COMPLETED') {
      throw new AppError(
        409,
        'STOP_ALREADY_COMPLETED',
        'Esta parada já está concluída. Utilize a opção de corrigir status para alterá-la.'
      );
    }

    if (stop.status === 'FAILED') {
      throw new AppError(
        409,
        'STOP_ALREADY_FAILED',
        'Esta parada já possui uma ocorrência registrada. Utilize a opção de corrigir status para alterar.'
      );
    }

    const now = new Date();
    const executionNotes = input.executionNotes ?? null;

    await prisma.$transaction(async (tx) => {
      await tx.routeStop.update({
        where: { id: stop.id },
        data: {
          status: 'FAILED',
          completedByDriverId: null,
          executedAt: now,
          receiverName: null,
          failureReason: input.failureReason,
          executionNotes,
        },
      });

      await tx.delivery.update({
        where: { id: stop.deliveryId },
        data: {
          status: 'FAILED',
        },
      });

      await tx.deliveryStatusLog.create({
        data: {
          tenantId,
          deliveryId: stop.deliveryId,
          routeId: route.id,
          routeStopId: stop.id,
          changedByUserId: driverId,
          previousStatus: stop.status,
          newStatus: 'FAILED',
          reason: input.failureReason,
          notes: executionNotes ?? FAILURE_REASON_LABELS[input.failureReason],
        },
      });
    });

    sseHub.publish(tenantId, 'stop.updated', {
      routeId: route.id,
      stopId: stop.id,
      deliveryId: stop.deliveryId,
      status: 'FAILED',
      driverId,
      timestamp: now.toISOString(),
    });

    const refreshed = (await routeRepository.findOwnedByDriver(tenantId, driverId, routeId))!;
    return serializeDriverRouteDetail(refreshed);
  },

  /**
   * RF-016 / RN-015:
   * Desfaz ou corrige o status de uma entrega marcada por engano enquanto a rota estiver IN_PROGRESS.
   * Toda correção grava snapshot obrigatório em delivery_status_logs.
   * Bloqueada após encerramento da rota (409 ROUTE_CLOSED).
   */
  async revertStop(
    tenantId: string,
    driverId: string,
    routeId: string,
    stopId: string,
    input: RevertStopInput
  ) {
    const route = await routeRepository.findOwnedByDriver(tenantId, driverId, routeId);
    if (!route) {
      throw new AppError(404, 'ROUTE_NOT_FOUND', 'Rota não encontrada ou ainda não liberada.');
    }

    assertRouteInProgressForExecution(route.status);

    const stop = route.stops.find((s) => s.id === stopId);
    if (!stop) {
      throw new AppError(404, 'STOP_NOT_FOUND', 'Parada não encontrada nesta rota.');
    }

    if (stop.status === input.targetStatus) {
      throw new AppError(
        409,
        'SAME_STOP_STATUS',
        'A parada já está no status selecionado para correção.'
      );
    }

    const now = new Date();
    const receiverName = input.receiverName ?? null;
    const executionNotes = input.executionNotes ?? null;

    await prisma.$transaction(async (tx) => {
      if (input.targetStatus === 'PENDING') {
        await tx.routeStop.update({
          where: { id: stop.id },
          data: {
            status: 'PENDING',
            completedByDriverId: null,
            executedAt: null,
            receiverName: null,
            failureReason: null,
            executionNotes: null,
          },
        });

        await tx.delivery.update({
          where: { id: stop.deliveryId },
          data: {
            status: 'IN_ROUTE',
          },
        });
      } else if (input.targetStatus === 'COMPLETED') {
        await tx.routeStop.update({
          where: { id: stop.id },
          data: {
            status: 'COMPLETED',
            completedByDriverId: driverId,
            executedAt: now,
            receiverName,
            failureReason: null,
            executionNotes,
          },
        });

        await tx.delivery.update({
          where: { id: stop.deliveryId },
          data: {
            status: 'COMPLETED',
          },
        });
      } else {
        await tx.routeStop.update({
          where: { id: stop.id },
          data: {
            status: 'FAILED',
            completedByDriverId: null,
            executedAt: now,
            receiverName: null,
            failureReason: input.failureReason!,
            executionNotes,
          },
        });

        await tx.delivery.update({
          where: { id: stop.deliveryId },
          data: {
            status: 'FAILED',
          },
        });
      }

      const logNotes = executionNotes
        ? `Correção em campo pelo motorista: ${executionNotes}`
        : `Correção de status em campo pelo motorista (${stop.status} → ${input.targetStatus}).`;

      await tx.deliveryStatusLog.create({
        data: {
          tenantId,
          deliveryId: stop.deliveryId,
          routeId: route.id,
          routeStopId: stop.id,
          changedByUserId: driverId,
          previousStatus: stop.status,
          newStatus: input.targetStatus,
          reason: input.targetStatus === 'FAILED' ? input.failureReason! : 'DRIVER_REVERT',
          notes: logNotes,
        },
      });
    });

    sseHub.publish(tenantId, 'stop.updated', {
      routeId: route.id,
      stopId: stop.id,
      deliveryId: stop.deliveryId,
      status: input.targetStatus,
      driverId,
      timestamp: now.toISOString(),
    });

    const refreshed = (await routeRepository.findOwnedByDriver(tenantId, driverId, routeId))!;
    return serializeDriverRouteDetail(refreshed);
  },

  /**
   * RN-013 / RN-016:
   * Encerra a rota quando todas as paradas possuírem desfecho final (COMPLETED ou FAILED).
   * Rejeita com 409 PENDING_STOPS_REMAINING se ainda houver paradas pendentes.
   * Desvincula currentRouteId de entregas FAILED (liberando para reagendamento pelo gestor) e COMPLETED.
   */
  async finishRoute(tenantId: string, driverId: string, routeId: string) {
    const route = await routeRepository.findOwnedByDriver(tenantId, driverId, routeId);
    if (!route) {
      throw new AppError(404, 'ROUTE_NOT_FOUND', 'Rota não encontrada ou ainda não liberada.');
    }

    if (route.status === 'COMPLETED' || route.status === 'CANCELLED') {
      throw new AppError(
        409,
        'ROUTE_CLOSED',
        'Esta rota já foi encerrada anteriormente.'
      );
    }

    if (route.status !== 'IN_PROGRESS') {
      throw new AppError(
        409,
        'ROUTE_NOT_STARTED',
        'Inicie a rota antes de encerrá-la.'
      );
    }

    const pendingStops = route.stops.filter((s) => s.status === 'PENDING');
    if (pendingStops.length > 0) {
      throw new AppError(
        409,
        'PENDING_STOPS_REMAINING',
        `Ainda existem ${pendingStops.length} parada(s) pendente(s). Conclua ou registre ocorrência em todas antes de encerrar a rota.`
      );
    }

    const failedStops = route.stops.filter((s) => s.status === 'FAILED');
    const completedStops = route.stops.filter((s) => s.status === 'COMPLETED');

    await prisma.$transaction(async (tx) => {
      await tx.routeStop.updateMany({
        where: {
          tenantId,
          routeId: route.id,
          status: 'COMPLETED',
          completedByDriverId: null,
        },
        data: {
          completedByDriverId: driverId,
        },
      });

      if (failedStops.length > 0) {
        await tx.delivery.updateMany({
          where: {
            tenantId,
            id: { in: failedStops.map((s) => s.deliveryId) },
            currentRouteId: route.id,
          },
          data: {
            currentRouteId: null,
            status: 'FAILED',
          },
        });
      }

      if (completedStops.length > 0) {
        await tx.delivery.updateMany({
          where: {
            tenantId,
            id: { in: completedStops.map((s) => s.deliveryId) },
            currentRouteId: route.id,
          },
          data: {
            currentRouteId: null,
            status: 'COMPLETED',
          },
        });
      }

      const completedAt = new Date();
      await tx.route.update({
        where: { id: route.id },
        data: {
          status: 'COMPLETED',
          completedAt,
        },
      });
    });

    const refreshed = (await routeRepository.findOwnedByDriver(tenantId, driverId, routeId))!;
    const completedAtIso = (refreshed.completedAt ?? new Date()).toISOString();
    sseHub.publish(tenantId, 'route.completed', {
      routeId: route.id,
      driverId,
      completedAt: completedAtIso,
    });
    trackingWsHub.broadcastTrackingStatus(tenantId, route.id, {
      driverId,
      consentStatus: refreshed.trackingConsentStatus,
      signalState: 'NO_CONSENT',
      timestamp: completedAtIso,
    });
    trackingWsHub.clearRouteSubscriptions(tenantId, route.id);

    return {
      ...serializeDriverRouteDetail(refreshed),
      summary: {
        total: refreshed.stops.length,
        completed: completedStops.length,
        failed: failedStops.length,
      },
    };
  },
};
