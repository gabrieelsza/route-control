import type { FastifyRequest } from 'fastify';
import type { UserRole } from '../types/auth.js';
import { AppError } from '../utils/errors.js';

export function requireRoles(...allowedRoles: UserRole[]) {
  return async function roleGuard(request: FastifyRequest): Promise<void> {
    if (!request.auth) {
      throw new AppError(401, 'UNAUTHORIZED', 'Sessão não autenticada.');
    }

    if (!allowedRoles.includes(request.auth.role)) {
      throw new AppError(
        403,
        'FORBIDDEN',
        'Seu perfil não tem permissão para acessar este recurso.'
      );
    }
  };
}
