import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  createTenantSchema,
  updateTenantSchema,
  updateTenantStatusSchema,
} from '../schemas/tenantSchema.js';
import { tenantService } from '../services/tenantService.js';

export const adminController = {
  async listTenants(_request: FastifyRequest, reply: FastifyReply) {
    const items = await tenantService.listTenants();
    return reply.status(200).send({ items });
  },

  async createTenant(request: FastifyRequest, reply: FastifyReply) {
    const parsed = createTenantSchema.parse(request.body);
    const result = await tenantService.createTenantWithManager(parsed);
    return reply.status(201).send(result);
  },

  async updateTenant(
    request: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply
  ) {
    const parsed = updateTenantSchema.parse(request.body);
    const result = await tenantService.updateTenant(request.params.id, parsed);
    return reply.status(200).send(result);
  },

  async updateTenantStatus(
    request: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply
  ) {
    const parsed = updateTenantStatusSchema.parse(request.body);
    const result = await tenantService.updateTenantStatus(request.params.id, parsed);
    return reply.status(200).send(result);
  },
};
