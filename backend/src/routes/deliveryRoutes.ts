import type { FastifyInstance } from 'fastify';
import { deliveryController } from '../controllers/deliveryController.js';
import { authGuard } from '../middlewares/authGuard.js';
import { requireRoles } from '../middlewares/roleGuard.js';
import { tenantGuard } from '../middlewares/tenantGuard.js';

export async function deliveryRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authGuard, tenantGuard, requireRoles('MANAGER')];

  // Importação em lote (rotas estáticas registradas antes de /:id)
  app.get(
    '/api/deliveries/import/template',
    { preHandler },
    deliveryController.downloadTemplate
  );
  app.post(
    '/api/deliveries/import/validate',
    { preHandler },
    deliveryController.validateImport
  );
  app.post(
    '/api/deliveries/import/confirm',
    { preHandler },
    deliveryController.confirmImport
  );

  // CRUD e filtros de entregas
  app.get('/api/deliveries', { preHandler }, deliveryController.listDeliveries);
  app.post('/api/deliveries', { preHandler }, deliveryController.createDelivery);
  app.get<{ Params: { id: string } }>(
    '/api/deliveries/:id',
    { preHandler },
    deliveryController.getDelivery
  );
  app.patch<{ Params: { id: string } }>(
    '/api/deliveries/:id',
    { preHandler },
    deliveryController.updateDelivery
  );
  app.delete<{ Params: { id: string } }>(
    '/api/deliveries/:id',
    { preHandler },
    deliveryController.deleteDelivery
  );
  app.post<{ Params: { id: string } }>(
    '/api/deliveries/:id/reopen',
    { preHandler },
    deliveryController.reopenDelivery
  );
}
