import type { FastifyInstance } from 'fastify';
import { adminController } from '../controllers/adminController.js';
import { authGuard } from '../middlewares/authGuard.js';
import { requireRoles } from '../middlewares/roleGuard.js';

export async function adminRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authGuard, requireRoles('SUPER_ADMIN')];

  app.get('/api/admin/tenants', { preHandler }, adminController.listTenants);
  app.post('/api/admin/tenants', { preHandler }, adminController.createTenant);
  app.patch<{ Params: { id: string } }>(
    '/api/admin/tenants/:id',
    { preHandler },
    adminController.updateTenant
  );
  app.patch<{ Params: { id: string } }>(
    '/api/admin/tenants/:id/status',
    { preHandler },
    adminController.updateTenantStatus
  );
}
