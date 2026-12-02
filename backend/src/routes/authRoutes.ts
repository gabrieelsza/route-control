import type { FastifyInstance } from 'fastify';
import { authController } from '../controllers/authController.js';
import { authGuard } from '../middlewares/authGuard.js';
import { loginRateLimit } from '../middlewares/loginRateLimit.js';

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/auth/login', { preHandler: [loginRateLimit] }, authController.login);

  app.post('/api/auth/logout', { preHandler: [authGuard] }, authController.logout);

  app.get('/api/auth/me', { preHandler: [authGuard] }, authController.me);

  app.post('/api/auth/ws-ticket', { preHandler: [authGuard] }, authController.wsTicket);
}
