import type { FastifyInstance } from 'fastify';

export async function healthRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/health', async () => {
    return {
      status: 'ok',
      service: 'controle-rotas-backend',
      timestamp: new Date().toISOString(),
    };
  });
}
