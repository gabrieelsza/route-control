import type { FastifyInstance } from 'fastify';
import { routeController } from '../controllers/routeController.js';
import { authGuard } from '../middlewares/authGuard.js';
import { requireRoles } from '../middlewares/roleGuard.js';
import { tenantGuard } from '../middlewares/tenantGuard.js';

export async function routeRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authGuard, tenantGuard, requireRoles('MANAGER')];

  app.get('/api/routes', { preHandler }, routeController.listRoutes);
  app.post('/api/routes', { preHandler }, routeController.createRoute);
  app.get<{ Params: { id: string } }>('/api/routes/:id', { preHandler }, routeController.getRoute);
  app.get<{ Params: { id: string } }>(
    '/api/routes/:id/live',
    { preHandler },
    routeController.getRouteLive
  );
  app.patch<{ Params: { id: string } }>(
    '/api/routes/:id',
    { preHandler },
    routeController.updateRoute
  );
  app.patch<{ Params: { id: string } }>(
    '/api/routes/:id/notes',
    { preHandler },
    routeController.updateRouteNotes
  );
  app.patch<{ Params: { id: string } }>(
    '/api/routes/:id/standard',
    { preHandler },
    routeController.updateRouteStandard
  );

  app.post<{ Params: { id: string } }>(
    '/api/routes/:id/stops',
    { preHandler },
    routeController.addStop
  );
  app.delete<{ Params: { id: string; stopId: string } }>(
    '/api/routes/:id/stops/:stopId',
    { preHandler },
    routeController.removeStop
  );
  app.patch<{ Params: { id: string } }>(
    '/api/routes/:id/stops/reorder',
    { preHandler },
    routeController.reorderStops
  );

  app.post<{ Params: { id: string } }>(
    '/api/routes/:id/optimize',
    { preHandler },
    routeController.optimizeRoute
  );
  app.post<{ Params: { id: string } }>(
    '/api/routes/:id/publish',
    { preHandler },
    routeController.publishRoute
  );
  app.post<{ Params: { id: string } }>(
    '/api/routes/:id/unpublish',
    { preHandler },
    routeController.unpublishRoute
  );
  app.patch<{ Params: { id: string } }>(
    '/api/routes/:id/driver',
    { preHandler },
    routeController.changeDriver
  );
  app.post<{ Params: { id: string } }>(
    '/api/routes/:id/close',
    { preHandler },
    routeController.closeRoute
  );
  app.post<{ Params: { id: string } }>(
    '/api/routes/:id/cancel',
    { preHandler },
    routeController.cancelRoute
  );
}
