import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  completeStopSchema,
  failStopSchema,
  revertStopSchema,
  startRouteSchema,
} from '../schemas/executionSchema.js';
import {
  locationPingPayloadSchema,
  updateTrackingConsentSchema,
} from '../schemas/trackingSchema.js';
import { driverRouteService } from '../services/driverRouteService.js';
import { trackingService } from '../services/trackingService.js';

export const driverRouteController = {
  async listMyRoutes(request: FastifyRequest, reply: FastifyReply) {
    const tenantId = request.auth!.tenantId!;
    const driverId = request.auth!.userId;
    const result = await driverRouteService.listMyRoutes(tenantId, driverId);
    return reply.status(200).send(result);
  },

  async getMyRouteDetail(
    request: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply
  ) {
    const tenantId = request.auth!.tenantId!;
    const driverId = request.auth!.userId;
    const result = await driverRouteService.getMyRouteDetail(
      tenantId,
      driverId,
      request.params.id
    );
    return reply.status(200).send(result);
  },

  async startRoute(
    request: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply
  ) {
    const tenantId = request.auth!.tenantId!;
    const driverId = request.auth!.userId;
    const payload = startRouteSchema.parse(request.body ?? {});
    const result = await driverRouteService.startRoute(
      tenantId,
      driverId,
      request.params.id,
      payload
    );
    return reply.status(200).send(result);
  },

  async updateTrackingConsent(
    request: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply
  ) {
    const tenantId = request.auth!.tenantId!;
    const driverId = request.auth!.userId;
    const payload = updateTrackingConsentSchema.parse(request.body ?? {});
    const result = await driverRouteService.updateTrackingConsent(
      tenantId,
      driverId,
      request.params.id,
      payload
    );
    return reply.status(200).send(result);
  },

  async postLocation(
    request: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply
  ) {
    const tenantId = request.auth!.tenantId!;
    const driverId = request.auth!.userId;
    const payload = locationPingPayloadSchema.parse(request.body ?? {});
    const result = await trackingService.recordDriverLocation(
      tenantId,
      driverId,
      request.params.id,
      payload
    );
    return reply.status(200).send(result);
  },

  async completeStop(
    request: FastifyRequest<{ Params: { id: string; stopId: string } }>,
    reply: FastifyReply
  ) {
    const tenantId = request.auth!.tenantId!;
    const driverId = request.auth!.userId;
    const payload = completeStopSchema.parse(request.body ?? {});
    const result = await driverRouteService.completeStop(
      tenantId,
      driverId,
      request.params.id,
      request.params.stopId,
      payload
    );
    return reply.status(200).send(result);
  },

  async failStop(
    request: FastifyRequest<{ Params: { id: string; stopId: string } }>,
    reply: FastifyReply
  ) {
    const tenantId = request.auth!.tenantId!;
    const driverId = request.auth!.userId;
    const payload = failStopSchema.parse(request.body ?? {});
    const result = await driverRouteService.failStop(
      tenantId,
      driverId,
      request.params.id,
      request.params.stopId,
      payload
    );
    return reply.status(200).send(result);
  },

  async revertStop(
    request: FastifyRequest<{ Params: { id: string; stopId: string } }>,
    reply: FastifyReply
  ) {
    const tenantId = request.auth!.tenantId!;
    const driverId = request.auth!.userId;
    const payload = revertStopSchema.parse(request.body ?? {});
    const result = await driverRouteService.revertStop(
      tenantId,
      driverId,
      request.params.id,
      request.params.stopId,
      payload
    );
    return reply.status(200).send(result);
  },

  async finishRoute(
    request: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply
  ) {
    const tenantId = request.auth!.tenantId!;
    const driverId = request.auth!.userId;
    const result = await driverRouteService.finishRoute(tenantId, driverId, request.params.id);
    return reply.status(200).send(result);
  },
};
