import type { FastifyRequest } from 'fastify';
import { AppError } from '../utils/errors.js';

/**
 * RN-001 e RN-002: garante contexto obrigatório de empresa ativa
 * em todas as operações de MANAGER e DRIVER.
 */
export async function tenantGuard(request: FastifyRequest): Promise<void> {
  if (!request.auth) {
    throw new AppError(401, 'UNAUTHORIZED', 'Sessão não autenticada.');
  }

  if (!request.auth.tenantId) {
    throw new AppError(
      403,
      'TENANT_CONTEXT_REQUIRED',
      'Este recurso requer vínculo com uma empresa ativa.'
    );
  }

  if (request.auth.tenantStatus !== 'ACTIVE') {
    throw new AppError(
      403,
      'TENANT_SUSPENDED',
      'O acesso da sua empresa está suspenso.'
    );
  }
}
