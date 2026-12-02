import type { FastifyInstance } from 'fastify';
import { authGuard } from '../middlewares/authGuard.js';
import { requireRoles } from '../middlewares/roleGuard.js';
import { tenantGuard } from '../middlewares/tenantGuard.js';
import { sseHub } from '../services/sseHub.js';
import { isAllowedOrigin } from '../utils/corsOrigin.js';

const HEARTBEAT_INTERVAL_MS = 25_000;

export async function eventsRoutes(app: FastifyInstance): Promise<void> {
  /**
   * TRD §5.2 / RF-017:
   * Stream SSE nativo HTTP autenticado via cookie HttpOnly (ou Bearer),
   * escopado obrigatoriamente por tenantId e, para motoristas, pelo userId.
   */
  app.get(
    '/api/events/stream',
    { preHandler: [authGuard, tenantGuard, requireRoles('MANAGER', 'DRIVER')] },
    async (request, reply) => {
      const tenantId = request.auth!.tenantId!;
      const userId = request.auth!.userId;
      const role = request.auth!.role;

      reply.hijack();

      const origin = request.headers.origin;
      const headers: Record<string, string> = {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      };

      if (origin && isAllowedOrigin(origin)) {
        headers['Access-Control-Allow-Origin'] = origin;
        headers['Access-Control-Allow-Credentials'] = 'true';
        headers.Vary = 'Origin';
      }

      reply.raw.writeHead(200, headers);
      reply.raw.write(
        `event: connected\ndata: ${JSON.stringify({
          status: 'connected',
          timestamp: new Date().toISOString(),
        })}\n\n`
      );

      let closed = false;

      const writeEvent = (eventName: string, payload: unknown) => {
        if (closed || reply.raw.writableEnded) return;
        reply.raw.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
      };

      const client = sseHub.register({
        tenantId,
        userId,
        role,
        send: writeEvent,
        close: () => {
          if (!closed && !reply.raw.writableEnded) {
            closed = true;
            reply.raw.end();
          }
        },
      });

      const heartbeat = setInterval(() => {
        if (closed || reply.raw.writableEnded) {
          cleanup();
          return;
        }
        try {
          reply.raw.write(': ping\n\n');
        } catch {
          cleanup();
        }
      }, HEARTBEAT_INTERVAL_MS);

      heartbeat.unref();

      const cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        sseHub.unregister(client.id);
      };

      request.raw.on('close', cleanup);
      reply.raw.on('close', cleanup);
      reply.raw.on('error', cleanup);
    }
  );
}
