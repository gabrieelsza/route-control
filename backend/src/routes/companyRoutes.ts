import type { FastifyInstance } from 'fastify';
import { companyController } from '../controllers/companyController.js';
import { authGuard } from '../middlewares/authGuard.js';
import { requireRoles } from '../middlewares/roleGuard.js';
import { tenantGuard } from '../middlewares/tenantGuard.js';

export async function companyRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authGuard, tenantGuard, requireRoles('MANAGER')];

  app.get('/api/company', { preHandler }, companyController.getCompany);
  app.patch('/api/company', { preHandler }, companyController.updateCompany);

  app.get('/api/company/managers', { preHandler }, companyController.listManagers);
  app.post('/api/company/managers', { preHandler }, companyController.createManager);
  app.patch<{ Params: { id: string } }>(
    '/api/company/managers/:id',
    { preHandler },
    companyController.updateManager
  );
}
