import type { FastifyRequest } from 'fastify';
import { prisma } from '../config/prisma.js';
import type { AuthPayload, UserRole } from '../types/auth.js';
import { AppError } from '../utils/errors.js';

export const AUTH_COOKIE_NAME = 'rotas_token';

function extractToken(request: FastifyRequest): string | null {
  const cookieToken = request.cookies?.[AUTH_COOKIE_NAME];
  if (cookieToken && cookieToken.trim().length > 0) {
    return cookieToken.trim();
  }

  const authHeader = request.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer.length > 0) {
      return bearer;
    }
  }

  return null;
}

export async function authGuard(request: FastifyRequest): Promise<void> {
  const token = extractToken(request);
  if (!token) {
    throw new AppError(401, 'UNAUTHORIZED', 'Sessão não autenticada. Faça login para continuar.');
  }

  let decoded: AuthPayload;
  try {
    decoded = request.server.jwt.verify<AuthPayload>(token);
  } catch {
    throw new AppError(401, 'INVALID_TOKEN', 'Sessão expirada ou inválida. Faça login novamente.');
  }

  if (decoded.purpose === 'ws_tracking') {
    throw new AppError(401, 'INVALID_TOKEN', 'Token restrito ao canal de telemetria.');
  }

  const user = await prisma.user.findUnique({
    where: { id: decoded.userId },
    include: { tenant: true },
  });

  if (!user) {
    throw new AppError(401, 'UNAUTHORIZED', 'Usuário não encontrado.');
  }

  // RN-003: revogação imediata de usuário inativo
  if (!user.active) {
    throw new AppError(
      403,
      'USER_INACTIVE',
      'Seu usuário está desativado. Entre em contato com o gestor da sua empresa.'
    );
  }

  // RN-002: bloqueio imediato de empresa suspensa
  if (user.role !== 'SUPER_ADMIN') {
    if (!user.tenant || user.tenant.status !== 'ACTIVE') {
      throw new AppError(
        403,
        'TENANT_SUSPENDED',
        'O acesso da sua empresa está temporariamente suspenso. Contate o administrador da plataforma.'
      );
    }
  }

  request.auth = {
    userId: user.id,
    role: user.role as UserRole,
    tenantId: user.tenantId,
    name: user.name,
    email: user.email,
    tenantName: user.tenant?.name ?? null,
    tenantStatus: user.tenant?.status ?? null,
  };
}
