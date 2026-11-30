import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  confirmImportSchema,
  createDeliverySchema,
  listDeliveriesQuerySchema,
  updateDeliverySchema,
} from '../schemas/deliverySchema.js';
import { deliveryService } from '../services/deliveryService.js';
import { importService } from '../services/importService.js';
import { AppError } from '../utils/errors.js';

export const deliveryController = {
  async listDeliveries(request: FastifyRequest, reply: FastifyReply) {
    const query = listDeliveriesQuerySchema.parse(request.query);
    const result = await deliveryService.listDeliveries(request.auth!.tenantId!, query);
    return reply.status(200).send(result);
  },

  async getDelivery(
    request: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply
  ) {
    const delivery = await deliveryService.getDelivery(
      request.auth!.tenantId!,
      request.params.id
    );
    return reply.status(200).send({ delivery });
  },

  async createDelivery(request: FastifyRequest, reply: FastifyReply) {
    const body = createDeliverySchema.parse(request.body);
    const result = await deliveryService.createDelivery(request.auth!.tenantId!, body);
    return reply.status(201).send(result);
  },

  async updateDelivery(
    request: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply
  ) {
    const body = updateDeliverySchema.parse(request.body);
    const result = await deliveryService.updateDelivery(
      request.auth!.tenantId!,
      request.params.id,
      body
    );
    return reply.status(200).send(result);
  },

  async deleteDelivery(
    request: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply
  ) {
    const result = await deliveryService.deleteOrCancelDelivery(
      request.auth!.tenantId!,
      request.auth!.userId,
      request.params.id
    );
    return reply.status(200).send(result);
  },

  async reopenDelivery(
    request: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply
  ) {
    const result = await deliveryService.reopenFailedDelivery(
      request.auth!.tenantId!,
      request.auth!.userId,
      request.params.id
    );
    return reply.status(200).send(result);
  },

  async downloadTemplate(_request: FastifyRequest, reply: FastifyReply) {
    const csv = importService.getTemplateCsv();
    return reply
      .status(200)
      .header('Content-Type', 'text/csv; charset=utf-8')
      .header('Content-Disposition', 'attachment; filename="modelo-entregas.csv"')
      .send(csv);
  },

  async validateImport(request: FastifyRequest, reply: FastifyReply) {
    let filePart;
    try {
      filePart = await request.file();
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'FST_REQ_FILE_TOO_LARGE') {
        throw new AppError(
          413,
          'FILE_TOO_LARGE',
          'O arquivo excede o limite máximo permitido de 5 MB.'
        );
      }
      throw new AppError(
        400,
        'INVALID_MULTIPART_UPLOAD',
        'Envie a planilha usando multipart/form-data no campo "file".'
      );
    }

    if (!filePart) {
      throw new AppError(
        400,
        'FILE_REQUIRED',
        'Nenhum arquivo enviado. Selecione uma planilha .csv ou .xlsx.'
      );
    }

    const buffer = await filePart.toBuffer();
    if (buffer.length === 0) {
      throw new AppError(400, 'EMPTY_FILE', 'O arquivo enviado está vazio.');
    }

    const result = await importService.validateUpload(buffer, filePart.filename);
    return reply.status(200).send(result);
  },

  async confirmImport(request: FastifyRequest, reply: FastifyReply) {
    const body = confirmImportSchema.parse(request.body);
    const result = await importService.confirmImport(request.auth!.tenantId!, body.rows);
    return reply.status(201).send(result);
  },
};
