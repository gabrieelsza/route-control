import type { FastifyInstance } from 'fastify';
import { fixedDeliveryController } from '../controllers/fixedDeliveryController.js';
import { authGuard } from '../middlewares/authGuard.js';
import { requireRoles } from '../middlewares/roleGuard.js';
import { tenantGuard } from '../middlewares/tenantGuard.js';

export async function fixedDeliveryRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authGuard, tenantGuard, requireRoles('MANAGER')];

  app.get('/api/fixed-deliveries', { preHandler }, fixedDeliveryController.listFixedDeliveries);
  app.post('/api/fixed-deliveries', { preHandler }, fixedDeliveryController.createFixedDelivery);
  app.get<{ Params: { id: string } }>(
    '/api/fixed-deliveries/:id',
    { preHandler },
    fixedDeliveryController.getFixedDelivery
  );
  app.patch<{ Params: { id: string } }>(
    '/api/fixed-deliveries/:id',
    { preHandler },
    fixedDeliveryController.updateFixedDelivery
  );
  app.delete<{ Params: { id: string } }>(
    '/api/fixed-deliveries/:id',
    { preHandler },
    fixedDeliveryController.deleteFixedDelivery
  );
}
