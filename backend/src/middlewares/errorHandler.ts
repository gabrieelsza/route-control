import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { ZodError } from 'zod';
import { AppError } from '../utils/errors.js';

export function errorHandler(
  error: FastifyError | Error,
  request: FastifyRequest,
  reply: FastifyReply
): void {
  if (error instanceof AppError) {
    reply.status(error.statusCode).send({
      error: {
        code: error.code,
        message: error.message,
        details: error.details ?? [],
      },
    });
    return;
  }

  if (error instanceof ZodError) {
    reply.status(400).send({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Dados inválidos na requisição.',
        details: error.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        })),
      },
    });
    return;
  }

  const fastifyError = error as FastifyError;
  if (fastifyError.code === 'FST_REQ_FILE_TOO_LARGE' || fastifyError.statusCode === 413) {
    reply.status(413).send({
      error: {
        code: 'FILE_TOO_LARGE',
        message: 'O arquivo enviado excede o limite máximo permitido de 5 MB.',
        details: [],
      },
    });
    return;
  }

  if (
    fastifyError.code === 'FST_ERR_CTP_INVALID_JSON_BODY' ||
    fastifyError.code === 'FST_ERR_CTP_EMPTY_JSON_BODY' ||
    fastifyError.code === 'FST_ERR_CTP_INVALID_MEDIA_TYPE' ||
    fastifyError.statusCode === 400
  ) {
    reply.status(400).send({
      error: {
        code: 'INVALID_REQUEST',
        message: 'Corpo da requisição inválido ou malformado.',
        details: [],
      },
    });
    return;
  }

  request.log.error(
    {
      requestId: request.id,
      tenantId: request.auth?.tenantId ?? null,
      userId: request.auth?.userId ?? null,
      err: {
        name: error.name,
        message: error.message,
      },
      route: request.routeOptions?.url ?? request.url.split('?')[0],
      method: request.method,
    },
    'Erro interno não tratado'
  );

  reply.status(500).send({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Erro interno do servidor. Tente novamente em instantes.',
      details: [],
    },
  });
}
