import type { FastifyInstance } from 'fastify';
import { userRepository } from '../repositories/userRepository.js';
import type { LoginInput } from '../schemas/authSchema.js';
import type { AuthPayload, UserRole } from '../types/auth.js';
import { AppError } from '../utils/errors.js';
import { verifyPassword } from '../utils/password.js';

export const authService = {
  async login(app: FastifyInstance, input: LoginInput) {
    const user = await userRepository.findByEmailWithTenant(input.email);

    if (!user) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'E-mail ou senha inválidos.');
    }

    const passwordValid = await verifyPassword(input.password, user.passwordHash);
    if (!passwordValid) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'E-mail ou senha inválidos.');
    }

    if (!user.active) {
      throw new AppError(
        403,
        'USER_INACTIVE',
        'Seu usuário está desativado. Entre em contato com o gestor da sua empresa.'
      );
    }

    if (user.role !== 'SUPER_ADMIN') {
      if (!user.tenant || user.tenant.status !== 'ACTIVE') {
        throw new AppError(
          403,
          'TENANT_SUSPENDED',
          'O acesso da sua empresa está temporariamente suspenso. Contate o administrador da plataforma.'
        );
      }
    }

    const payload: AuthPayload = {
      userId: user.id,
      role: user.role as UserRole,
      tenantId: user.tenantId,
    };

    const token = app.jwt.sign(payload, { expiresIn: '12h' });

    return {
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role as UserRole,
        tenantId: user.tenantId,
        tenantName: user.tenant?.name ?? null,
      },
    };
  },

  async getCurrentSession(userId: string) {
    const user = await userRepository.findByIdWithTenant(userId);
    if (!user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Sessão inválida.');
    }

    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role as UserRole,
        vehicleInfo: user.vehicleInfo,
        tenantId: user.tenantId,
        tenantName: user.tenant?.name ?? null,
      },
      tenant: user.tenant
        ? {
            id: user.tenant.id,
            name: user.tenant.name,
            document: user.tenant.document,
            status: user.tenant.status,
            defaultOriginAddress: user.tenant.defaultOriginAddress,
            defaultOriginLat: user.tenant.defaultOriginLat,
            defaultOriginLng: user.tenant.defaultOriginLng,
            defaultProductNotes: user.tenant.defaultProductNotes,
          }
        : null,
    };
  },
};
