import type { FastifyInstance } from 'fastify';
import { driverController } from '../controllers/driverController.js';
import { authGuard } from '../middlewares/authGuard.js';
import { requireRoles } from '../middlewares/roleGuard.js';
import { tenantGuard } from '../middlewares/tenantGuard.js';

export async function driversRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authGuard, tenantGuard, requireRoles('MANAGER')];

  app.get('/api/drivers', { preHandler }, driverController.listDrivers);
  app.post('/api/drivers', { preHandler }, driverController.createDriver);
  app.patch<{ Params: { id: string } }>(
    '/api/drivers/:id',
    { preHandler },
    driverController.updateDriver
  );
  app.patch<{ Params: { id: string } }>(
    '/api/drivers/:id/status',
    { preHandler },
    driverController.updateDriverStatus
  );
}
