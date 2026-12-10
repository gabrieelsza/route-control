import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  dashboardTodayQuerySchema,
  historyRoutesQuerySchema,
} from '../schemas/dashboardSchema.js';
import { dashboardService } from '../services/dashboardService.js';

export const dashboardController = {
  async getToday(request: FastifyRequest, reply: FastifyReply) {
    const tenantId = request.auth!.tenantId!;
    const query = dashboardTodayQuerySchema.parse(request.query ?? {});
    const result = await dashboardService.getTodayDashboard(tenantId, query.date);
    return reply.status(200).send(result);
  },

  async getLiveMap(request: FastifyRequest, reply: FastifyReply) {
    const tenantId = request.auth!.tenantId!;
    const query = dashboardTodayQuerySchema.parse(request.query ?? {});
    const result = await dashboardService.getLiveDeliveriesMap(tenantId, query.date);
    return reply.status(200).send(result);
  },

  async listHistoryRoutes(request: FastifyRequest, reply: FastifyReply) {
    const tenantId = request.auth!.tenantId!;
    const query = historyRoutesQuerySchema.parse(request.query ?? {});
    const result = await dashboardService.listHistoryRoutes(tenantId, query);
    return reply.status(200).send(result);
  },

  async getHistoryRouteDetail(
    request: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply
  ) {
    const tenantId = request.auth!.tenantId!;
    const result = await dashboardService.getHistoryRouteDetail(tenantId, request.params.id);
    return reply.status(200).send(result);
  },
};
