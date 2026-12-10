import type { FastifyInstance } from 'fastify';
import { dashboardController } from '../controllers/dashboardController.js';
import { authGuard } from '../middlewares/authGuard.js';
import { requireRoles } from '../middlewares/roleGuard.js';
import { tenantGuard } from '../middlewares/tenantGuard.js';

export async function dashboardRoutes(app: FastifyInstance): Promise<void> {
  const managerPreHandler = [authGuard, tenantGuard, requireRoles('MANAGER')];

  app.get(
    '/api/dashboard/today',
    { preHandler: managerPreHandler },
    dashboardController.getToday
  );

  app.get(
    '/api/dashboard/live-map',
    { preHandler: managerPreHandler },
    dashboardController.getLiveMap
  );

  app.get(
    '/api/history/routes',
    { preHandler: managerPreHandler },
    dashboardController.listHistoryRoutes
  );

  app.get<{ Params: { id: string } }>(
    '/api/history/routes/:id',
    { preHandler: managerPreHandler },
    dashboardController.getHistoryRouteDetail
  );
}
