import type { Writable } from 'node:stream';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import jwt from '@fastify/jwt';
import multipart from '@fastify/multipart';
import websocket from '@fastify/websocket';
import Fastify, { type FastifyInstance } from 'fastify';
import { env } from './config/env.js';
import { createLoggerOptions } from './config/logger.js';
import { isAllowedOrigin } from './utils/corsOrigin.js';
import { errorHandler } from './middlewares/errorHandler.js';
import { adminRoutes } from './routes/adminRoutes.js';
import { authRoutes } from './routes/authRoutes.js';
import { companyRoutes } from './routes/companyRoutes.js';
import { dashboardRoutes } from './routes/dashboardRoutes.js';
import { deliveryRoutes } from './routes/deliveryRoutes.js';
import { fixedDeliveryRoutes } from './routes/fixedDeliveryRoutes.js';
import { driverRoutes } from './routes/driverRoutes.js';
import { driversRoutes } from './routes/driversRoutes.js';
import { eventsRoutes } from './routes/eventsRoutes.js';
import { healthRoutes } from './routes/healthRoutes.js';
import { routeRoutes } from './routes/routeRoutes.js';
import { trackingWsRoutes } from './routes/trackingWsRoutes.js';

export interface BuildAppOptions {
  logStream?: Writable;
}

export function buildApp(options: BuildAppOptions = {}): FastifyInstance {
  const app = Fastify({
    logger: createLoggerOptions(env.NODE_ENV, options.logStream),
    trustProxy: true,
  });

  app.register(helmet, {
    contentSecurityPolicy: false,
    frameguard: { action: 'deny' },
    referrerPolicy: { policy: 'no-referrer' },
  });

  app.register(cors, {
    origin: (origin, cb) => {
      cb(null, isAllowedOrigin(origin));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  app.register(cookie);

  app.register(jwt, {
    secret: env.JWT_SECRET,
  });

  app.register(multipart, {
    limits: {
      fileSize: 5 * 1024 * 1024, // 5 MB (TRD §2)
      files: 1,
    },
  });

  app.register(websocket, {
    options: {
      maxPayload: 16 * 1024, // 16 KB — frames JSON leves de telemetria GPS
    },
  });

  // RNF-001: impede cache indevido de dados operacionais/sessão em proxies intermediários
  app.addHook('onSend', async (request, reply, payload) => {
    if (request.url.startsWith('/api/') && !reply.hasHeader('cache-control')) {
      reply.header('Cache-Control', 'no-store');
    }
    return payload;
  });

  // RNF-004 & RNF-002: log estruturado JSON sem vazar PII/senhas/tokens
  app.addHook('onResponse', async (request, reply) => {
    request.log.info(
      {
        requestId: request.id,
        tenantId: request.auth?.tenantId ?? null,
        userId: request.auth?.userId ?? null,
        route: request.routeOptions?.url ?? request.url.split('?')[0],
        method: request.method,
        statusCode: reply.statusCode,
        durationMs: Number(reply.elapsedTime.toFixed(2)),
      },
      'request completed'
    );
  });

  app.setNotFoundHandler((_request, reply) => {
    reply.status(404).send({
      error: {
        code: 'NOT_FOUND',
        message: 'Recurso não encontrado.',
        details: [],
      },
    });
  });

  app.setErrorHandler(errorHandler);

  app.register(healthRoutes);
  app.register(authRoutes);
  app.register(adminRoutes);
  app.register(companyRoutes);
  app.register(driversRoutes);
  app.register(deliveryRoutes);
  app.register(fixedDeliveryRoutes);
  app.register(routeRoutes);
  app.register(driverRoutes);
  app.register(dashboardRoutes);
  app.register(eventsRoutes);
  app.register(trackingWsRoutes);

  return app;
}
