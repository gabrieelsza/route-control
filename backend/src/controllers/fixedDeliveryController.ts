import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  createFixedDeliverySchema,
  listFixedDeliveriesQuerySchema,
  updateFixedDeliverySchema,
} from '../schemas/fixedDeliverySchema.js';
import { fixedDeliveryService } from '../services/fixedDeliveryService.js';

export const fixedDeliveryController = {
  async listFixedDeliveries(request: FastifyRequest, reply: FastifyReply) {
    const query = listFixedDeliveriesQuerySchema.parse(request.query);
    const result = await fixedDeliveryService.listFixedDeliveries(request.auth!.tenantId!, query);
    return reply.status(200).send(result);
  },

  async getFixedDelivery(
    request: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply
  ) {
    const fixedDelivery = await fixedDeliveryService.getFixedDelivery(
      request.auth!.tenantId!,
      request.params.id
    );
    return reply.status(200).send({ fixedDelivery });
  },

  async createFixedDelivery(request: FastifyRequest, reply: FastifyReply) {
    const body = createFixedDeliverySchema.parse(request.body);
    const result = await fixedDeliveryService.createFixedDelivery(request.auth!.tenantId!, body);
    return reply.status(201).send(result);
  },

  async updateFixedDelivery(
    request: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply
  ) {
    const body = updateFixedDeliverySchema.parse(request.body);
    const result = await fixedDeliveryService.updateFixedDelivery(
      request.auth!.tenantId!,
      request.params.id,
      body
    );
    return reply.status(200).send(result);
  },

  async deleteFixedDelivery(
    request: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply
  ) {
    const result = await fixedDeliveryService.deleteFixedDelivery(
      request.auth!.tenantId!,
      request.params.id
    );
    return reply.status(200).send(result);
  },
};
