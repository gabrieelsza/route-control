import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  addRouteStopSchema,
  changeRouteDriverSchema,
  closeRouteSchema,
  createRouteSchema,
  listRoutesQuerySchema,
  reorderRouteStopsSchema,
  updateRouteNotesSchema,
  updateRouteSchema,
  updateRouteStandardSchema,
} from '../schemas/routeSchema.js';
import { routeService } from '../services/routeService.js';
import { trackingService } from '../services/trackingService.js';

export const routeController = {
  async listRoutes(request: FastifyRequest, reply: FastifyReply) {
    const query = listRoutesQuerySchema.parse(request.query);
    const result = await routeService.listRoutes(request.auth!.tenantId!, query);
    return reply.status(200).send(result);
  },

  async createRoute(request: FastifyRequest, reply: FastifyReply) {
    const input = createRouteSchema.parse(request.body);
    const result = await routeService.createRoute(
      request.auth!.tenantId!,
      request.auth!.userId,
      input
    );
    return reply.status(201).send(result);
  },

  async getRoute(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
    const result = await routeService.getRouteDetail(request.auth!.tenantId!, request.params.id);
    return reply.status(200).send(result);
  },

  async getRouteLive(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
    const result = await trackingService.getLiveRouteView(
      request.auth!.tenantId!,
      request.params.id
    );
    return reply.status(200).send(result);
  },

  async updateRoute(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
    const input = updateRouteSchema.parse(request.body);
    const result = await routeService.updateDraftRoute(
      request.auth!.tenantId!,
      request.params.id,
      input
    );
    return reply.status(200).send(result);
  },

  async updateRouteNotes(
    request: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply
  ) {
    const input = updateRouteNotesSchema.parse(request.body);
    const result = await routeService.updateRouteNotes(
      request.auth!.tenantId!,
      request.params.id,
      input
    );
    return reply.status(200).send(result);
  },

  async updateRouteStandard(
    request: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply
  ) {
    const input = updateRouteStandardSchema.parse(request.body);
    const result = await routeService.updateRouteStandard(
      request.auth!.tenantId!,
      request.params.id,
      input
    );
    return reply.status(200).send(result);
  },

  async addStop(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
    const input = addRouteStopSchema.parse(request.body);
    const result = await routeService.addStopToRoute(
      request.auth!.tenantId!,
      request.auth!.userId,
      request.params.id,
      input
    );
    return reply.status(201).send(result);
  },

  async removeStop(
    request: FastifyRequest<{ Params: { id: string; stopId: string } }>,
    reply: FastifyReply
  ) {
    const result = await routeService.removeStopFromRoute(
      request.auth!.tenantId!,
      request.auth!.userId,
      request.params.id,
      request.params.stopId
    );
    return reply.status(200).send(result);
  },

  async optimizeRoute(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
    const result = await routeService.optimizeRoute(request.auth!.tenantId!, request.params.id);
    return reply.status(200).send(result);
  },

  async reorderStops(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
    const input = reorderRouteStopsSchema.parse(request.body);
    const result = await routeService.reorderStops(
      request.auth!.tenantId!,
      request.params.id,
      input
    );
    return reply.status(200).send(result);
  },

  async publishRoute(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
    const result = await routeService.publishRoute(request.auth!.tenantId!, request.params.id);
    return reply.status(200).send(result);
  },

  async unpublishRoute(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
    const result = await routeService.unpublishRoute(request.auth!.tenantId!, request.params.id);
    return reply.status(200).send(result);
  },

  async cancelRoute(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
    const result = await routeService.cancelRoute(request.auth!.tenantId!, request.params.id);
    return reply.status(200).send(result);
  },

  async changeDriver(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
    const input = changeRouteDriverSchema.parse(request.body);
    const result = await routeService.changeRouteDriver(
      request.auth!.tenantId!,
      request.params.id,
      input
    );
    return reply.status(200).send(result);
  },

  async closeRoute(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
    const input = closeRouteSchema.parse(request.body ?? {});
    const result = await routeService.closeRouteManually(
      request.auth!.tenantId!,
      request.auth!.userId,
      request.params.id,
      input
    );
    return reply.status(200).send(result);
  },
};
