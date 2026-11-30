import type { FastifyInstance } from 'fastify';
import { authGuard } from '../middlewares/authGuard.js';
import { requireRoles } from '../middlewares/roleGuard.js';
import { tenantGuard } from '../middlewares/tenantGuard.js';
import { routeRepository } from '../repositories/routeRepository.js';
import { AppError } from '../utils/errors.js';

export async function driverRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/api/driver/routes',
    { preHandler: [authGuard, tenantGuard, requireRoles('DRIVER')] },
    async (request, reply) => {
      const tenantId = request.auth!.tenantId!;
      const driverId = request.auth!.userId;

      const routes = await routeRepository.listVisibleForDriver(tenantId, driverId);

      return reply.status(200).send({
        items: routes.map((r) => {
          const totalStops = r.stops.length;
          const completedStops = r.stops.filter((s) => s.status === 'COMPLETED').length;
          const failedStops = r.stops.filter((s) => s.status === 'FAILED').length;
          const pendingStops = r.stops.filter((s) => s.status === 'PENDING').length;

          return {
            id: r.id,
            title: r.title,
            routeDate: r.routeDate,
            status: r.status,
            originAddress: r.originAddress,
            returnToBase: r.returnToBase,
            estimatedDistanceMeters: r.estimatedDistanceMeters,
            estimatedDurationSeconds: r.estimatedDurationSeconds,
            publishedAt: r.publishedAt,
            startedAt: r.startedAt,
            counts: {
              total: totalStops,
              completed: completedStops,
              failed: failedStops,
              pending: pendingStops,
            },
          };
        }),
      });
    }
  );

  app.get<{ Params: { id: string } }>(
    '/api/driver/routes/:id',
    { preHandler: [authGuard, tenantGuard, requireRoles('DRIVER')] },
    async (request, reply) => {
      const tenantId = request.auth!.tenantId!;
      const driverId = request.auth!.userId;
      const route = await routeRepository.findVisibleByIdForDriver(
        tenantId,
        driverId,
        request.params.id
      );

      if (!route) {
        throw new AppError(404, 'ROUTE_NOT_FOUND', 'Rota não encontrada ou ainda não liberada.');
      }

      return reply.status(200).send({
        route: {
          id: route.id,
          title: route.title,
          routeDate: route.routeDate,
          status: route.status,
          originAddress: route.originAddress,
          returnToBase: route.returnToBase,
          estimatedDistanceMeters: route.estimatedDistanceMeters,
          estimatedDurationSeconds: route.estimatedDurationSeconds,
        },
        stops: route.stops.map((s) => ({
          id: s.id,
          sequenceOrder: s.sequenceOrder,
          status: s.status,
          delivery: {
            id: s.delivery.id,
            recipientName: s.delivery.recipientName,
            recipientPhone: s.delivery.recipientPhone,
            addressText: s.delivery.addressText,
            orderCode: s.delivery.orderCode,
            notes: s.delivery.notes,
          },
        })),
      });
    }
  );
}
