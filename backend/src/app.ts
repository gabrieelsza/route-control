import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import jwt from '@fastify/jwt';
import multipart from '@fastify/multipart';
import Fastify, { type FastifyInstance } from 'fastify';
import { env } from './config/env.js';
import { errorHandler } from './middlewares/errorHandler.js';
import { adminRoutes } from './routes/adminRoutes.js';
import { authRoutes } from './routes/authRoutes.js';
import { companyRoutes } from './routes/companyRoutes.js';
import { deliveryRoutes } from './routes/deliveryRoutes.js';
import { driverRoutes } from './routes/driverRoutes.js';
import { driversRoutes } from './routes/driversRoutes.js';
import { healthRoutes } from './routes/healthRoutes.js';
import { routeRoutes } from './routes/routeRoutes.js';

export function buildApp(): FastifyInstance {
  const app = Fastify({
    logger:
      env.NODE_ENV === 'test'
        ? false
        : {
            level: 'info',
            redact: ['req.headers.authorization', 'req.headers.cookie'],
          },
  });

  app.register(helmet, {
    contentSecurityPolicy: false,
  });

  app.register(cors, {
    origin: env.FRONTEND_URL,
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

  app.setErrorHandler(errorHandler);

  app.register(healthRoutes);
  app.register(authRoutes);
  app.register(adminRoutes);
  app.register(companyRoutes);
  app.register(driversRoutes);
  app.register(deliveryRoutes);
  app.register(routeRoutes);
  app.register(driverRoutes);

  return app;
}
