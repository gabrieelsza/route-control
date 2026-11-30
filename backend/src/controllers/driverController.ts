import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  createDriverSchema,
  listDriversQuerySchema,
  updateDriverSchema,
  updateDriverStatusSchema,
} from '../schemas/driverSchema.js';
import { driverService } from '../services/driverService.js';

export const driverController = {
  async listDrivers(request: FastifyRequest, reply: FastifyReply) {
    const tenantId = request.auth!.tenantId!;
    const query = listDriversQuerySchema.parse(request.query);
    const items = await driverService.listDrivers(tenantId, query);
    return reply.status(200).send({ items });
  },

  async createDriver(request: FastifyRequest, reply: FastifyReply) {
    const tenantId = request.auth!.tenantId!;
    const parsed = createDriverSchema.parse(request.body);
    const driver = await driverService.createDriver(tenantId, parsed);
    return reply.status(201).send({ driver });
  },

  async updateDriver(
    request: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply
  ) {
    const tenantId = request.auth!.tenantId!;
    const parsed = updateDriverSchema.parse(request.body);
    const driver = await driverService.updateDriver(tenantId, request.params.id, parsed);
    return reply.status(200).send({ driver });
  },

  async updateDriverStatus(
    request: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply
  ) {
    const tenantId = request.auth!.tenantId!;
    const parsed = updateDriverStatusSchema.parse(request.body);
    const result = await driverService.updateDriverStatus(
      tenantId,
      request.params.id,
      parsed
    );
    return reply.status(200).send(result);
  },
};
