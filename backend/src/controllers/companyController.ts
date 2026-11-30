import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  createManagerSchema,
  updateCompanySchema,
  updateManagerSchema,
} from '../schemas/companySchema.js';
import { companyService } from '../services/companyService.js';

export const companyController = {
  async getCompany(request: FastifyRequest, reply: FastifyReply) {
    const tenantId = request.auth!.tenantId!;
    const summary = await companyService.getCompanySummary(tenantId);
    return reply.status(200).send(summary);
  },

  async updateCompany(request: FastifyRequest, reply: FastifyReply) {
    const tenantId = request.auth!.tenantId!;
    const parsed = updateCompanySchema.parse(request.body);
    const updated = await companyService.updateCompany(tenantId, parsed);
    return reply.status(200).send(updated);
  },

  async listManagers(request: FastifyRequest, reply: FastifyReply) {
    const tenantId = request.auth!.tenantId!;
    const items = await companyService.listManagers(tenantId);
    return reply.status(200).send({ items });
  },

  async createManager(request: FastifyRequest, reply: FastifyReply) {
    const tenantId = request.auth!.tenantId!;
    const parsed = createManagerSchema.parse(request.body);
    const manager = await companyService.createManager(tenantId, parsed);
    return reply.status(201).send({ manager });
  },

  async updateManager(
    request: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply
  ) {
    const tenantId = request.auth!.tenantId!;
    const parsed = updateManagerSchema.parse(request.body);
    const manager = await companyService.updateManager(
      tenantId,
      request.params.id,
      parsed
    );
    return reply.status(200).send({ manager });
  },
};
