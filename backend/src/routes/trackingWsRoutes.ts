import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { WebSocket } from 'ws';
import { prisma } from '../config/prisma.js';
import { AUTH_COOKIE_NAME } from '../middlewares/authGuard.js';
import { wsClientMessageSchema } from '../schemas/trackingSchema.js';
import {
  computeTrackingSignal,
  extractLatestStopExecutedAt,
  trackingService,
} from '../services/trackingService.js';
import { trackingWsHub } from '../services/trackingWsHub.js';
import type { AuthPayload, UserRole } from '../types/auth.js';
import { isAllowedOrigin } from '../utils/corsOrigin.js';
import { AppError } from '../utils/errors.js';

const WS_HEARTBEAT_MS = 25_000;

function extractWsToken(request: FastifyRequest): string | null {
  const cookieToken = request.cookies?.[AUTH_COOKIE_NAME];
  if (cookieToken && cookieToken.trim().length > 0) {
    return cookieToken.trim();
  }

  const authHeader = request.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer.length > 0) {
      return bearer;
    }
  }

  const query = request.query as { ticket?: unknown } | undefined;
  if (typeof query?.ticket === 'string' && query.ticket.trim().length > 0) {
    return query.ticket.trim();
  }

  return null;
}

function safeSendJson(socket: WebSocket, payload: unknown): void {
  if (socket.readyState === socket.OPEN) {
    socket.send(JSON.stringify(payload));
  }
}

export async function trackingWsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/ws/tracking', { websocket: true }, async (socket, request) => {
    // 0. Validação de origem contra CSWSH em navegadores (TRD §5.3 / RNF-001)
    if (!isAllowedOrigin(request.headers.origin)) {
      socket.close(4403, 'Origem não autorizada.');
      return;
    }

    // 1. Autenticação obrigatória via Cookie HttpOnly ou Bearer (TRD §5.3 / RN-001)
    const token = extractWsToken(request);
    if (!token) {
      socket.close(4401, 'Sessão não autenticada.');
      return;
    }

    let decoded: AuthPayload;
    try {
      decoded = app.jwt.verify<AuthPayload>(token);
    } catch {
      socket.close(4401, 'Sessão expirada ou inválida.');
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      include: { tenant: true },
    });

    if (!user) {
      socket.close(4401, 'Usuário não encontrado.');
      return;
    }

    if (!user.active || !user.tenantId || !user.tenant || user.tenant.status !== 'ACTIVE') {
      socket.close(4403, 'Acesso bloqueado ou empresa suspensa.');
      return;
    }

    const role = user.role as UserRole;
    if (role !== 'MANAGER' && role !== 'DRIVER') {
      socket.close(4403, 'Perfil não autorizado para telemetria operacional.');
      return;
    }

    const tenantId = user.tenantId;
    const userId = user.id;

    const client = trackingWsHub.register({
      tenantId,
      userId,
      role,
      sendJson: (frame) => safeSendJson(socket, frame),
      close: (code, reason) => {
        if (socket.readyState === socket.OPEN || socket.readyState === socket.CONNECTING) {
          socket.close(code, reason);
        }
      },
    });

    // Heartbeat ping/pong 25s (TRD §5.3)
    const heartbeat = setInterval(() => {
      if (socket.readyState === socket.OPEN) {
        try {
          socket.ping();
        } catch {
          clearInterval(heartbeat);
          trackingWsHub.unregister(client.id);
        }
      }
    }, WS_HEARTBEAT_MS);

    socket.on('close', () => {
      clearInterval(heartbeat);
      trackingWsHub.unregister(client.id);
    });

    socket.on('error', () => {
      clearInterval(heartbeat);
      trackingWsHub.unregister(client.id);
    });

    socket.on('message', async (rawData) => {
      let parsedJson: unknown;
      try {
        const text = typeof rawData === 'string' ? rawData : rawData.toString('utf8');
        parsedJson = JSON.parse(text);
      } catch {
        safeSendJson(socket, {
          type: 'location.error',
          routeId: null,
          code: 'INVALID_PAYLOAD',
          message: 'Mensagem JSON inválida.',
        });
        return;
      }

      const parsed = wsClientMessageSchema.safeParse(parsedJson);
      if (!parsed.success) {
        safeSendJson(socket, {
          type: 'location.error',
          routeId:
            typeof (parsedJson as { routeId?: unknown })?.routeId === 'string'
              ? (parsedJson as { routeId: string }).routeId
              : null,
          code: 'INVALID_PAYLOAD',
          message: 'Payload de telemetria inválido.',
        });
        return;
      }

      const msg = parsed.data;

      if (msg.type === 'location.ping') {
        if (role !== 'DRIVER') {
          safeSendJson(socket, {
            type: 'location.error',
            routeId: msg.routeId,
            code: 'TRACKING_NOT_ALLOWED',
            message: 'Apenas motoristas podem enviar localização GPS.',
          });
          return;
        }

        try {
          const result = await trackingService.recordDriverLocation(tenantId, userId, msg.routeId, {
            lat: msg.lat,
            lng: msg.lng,
            accuracyMeters: msg.accuracyMeters ?? null,
            heading: msg.heading ?? null,
            speedMps: msg.speedMps ?? null,
            recordedAt: msg.recordedAt,
          });

          safeSendJson(socket, {
            type: 'location.ack',
            routeId: result.routeId,
            recordedAt: result.recordedAt,
          });
        } catch (err) {
          const code = err instanceof AppError ? err.code : 'TRACKING_NOT_ALLOWED';
          const message =
            err instanceof AppError
              ? err.message
              : 'Não foi possível registrar a localização.';
          safeSendJson(socket, {
            type: 'location.error',
            routeId: msg.routeId,
            code,
            message,
          });
        }
        return;
      }

      if (msg.type === 'tracking.subscribe') {
        if (role !== 'MANAGER') {
          safeSendJson(socket, {
            type: 'location.error',
            routeId: msg.routeId,
            code: 'FORBIDDEN',
            message: 'Apenas gestores podem assinar o acompanhamento ao vivo de rotas.',
          });
          return;
        }

        // RN-001: valida que a rota pertence ao tenantId do gestor antes de inscrever
        const route = await prisma.route.findFirst({
          where: { id: msg.routeId, tenantId },
          include: {
            stops: {
              where: { status: { not: 'REMOVED' } },
              select: { executedAt: true },
            },
          },
        });

        if (!route) {
          safeSendJson(socket, {
            type: 'location.error',
            routeId: msg.routeId,
            code: 'ROUTE_NOT_FOUND',
            message: 'Rota não encontrada nesta empresa.',
          });
          return;
        }

        trackingWsHub.subscribeRoute(client.id, route.id);

        const signal = computeTrackingSignal({
          routeStatus: route.status,
          trackingConsentStatus: route.trackingConsentStatus,
          startedAt: route.startedAt,
          lastLocationAt: route.lastLocationAt,
          lastStopExecutedAt: extractLatestStopExecutedAt(route.stops),
        });

        safeSendJson(socket, {
          type: 'driver.tracking_status',
          routeId: route.id,
          driverId: route.driverId,
          consentStatus: route.trackingConsentStatus,
          signalState: signal.signalState,
          timestamp: new Date().toISOString(),
        });

        if (
          route.trackingConsentStatus === 'GRANTED' &&
          route.lastLocationLat !== null &&
          route.lastLocationLng !== null &&
          route.lastLocationAt !== null
        ) {
          safeSendJson(socket, {
            type: 'driver.location',
            routeId: route.id,
            driverId: route.driverId,
            lat: route.lastLocationLat,
            lng: route.lastLocationLng,
            accuracyMeters: route.lastLocationAccuracyMeters,
            heading: route.lastLocationHeading,
            speedMps: route.lastLocationSpeedMps,
            recordedAt: route.lastLocationAt.toISOString(),
          });
        }
        return;
      }

      if (msg.type === 'tracking.unsubscribe') {
        trackingWsHub.unsubscribeRoute(client.id, msg.routeId);
      }
    });
  });
}
