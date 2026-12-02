import type { FastifyInstance } from 'fastify';
import { driverRouteController } from '../controllers/driverRouteController.js';
import { authGuard } from '../middlewares/authGuard.js';
import { requireRoles } from '../middlewares/roleGuard.js';
import { tenantGuard } from '../middlewares/tenantGuard.js';

export async function driverRoutes(app: FastifyInstance): Promise<void> {
  const driverPreHandler = [authGuard, tenantGuard, requireRoles('DRIVER')];

  app.get('/api/driver/routes', { preHandler: driverPreHandler }, driverRouteController.listMyRoutes);

  app.get<{ Params: { id: string } }>(
    '/api/driver/routes/:id',
    { preHandler: driverPreHandler },
    driverRouteController.getMyRouteDetail
  );

  app.post<{ Params: { id: string } }>(
    '/api/driver/routes/:id/start',
    { preHandler: driverPreHandler },
    driverRouteController.startRoute
  );

  app.patch<{ Params: { id: string } }>(
    '/api/driver/routes/:id/tracking-consent',
    { preHandler: driverPreHandler },
    driverRouteController.updateTrackingConsent
  );

  app.post<{ Params: { id: string } }>(
    '/api/driver/routes/:id/location',
    { preHandler: driverPreHandler },
    driverRouteController.postLocation
  );

  app.post<{ Params: { id: string; stopId: string } }>(
    '/api/driver/routes/:id/stops/:stopId/complete',
    { preHandler: driverPreHandler },
    driverRouteController.completeStop
  );

  app.post<{ Params: { id: string; stopId: string } }>(
    '/api/driver/routes/:id/stops/:stopId/fail',
    { preHandler: driverPreHandler },
    driverRouteController.failStop
  );

  app.post<{ Params: { id: string; stopId: string } }>(
    '/api/driver/routes/:id/stops/:stopId/revert',
    { preHandler: driverPreHandler },
    driverRouteController.revertStop
  );

  app.post<{ Params: { id: string } }>(
    '/api/driver/routes/:id/finish',
    { preHandler: driverPreHandler },
    driverRouteController.finishRoute
  );
}
