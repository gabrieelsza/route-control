import { tenantRepository } from '../repositories/tenantRepository.js';
import { userRepository } from '../repositories/userRepository.js';
import type {
  CreateTenantInput,
  UpdateTenantInput,
  UpdateTenantStatusInput,
} from '../schemas/tenantSchema.js';
import { AppError } from '../utils/errors.js';
import { hashPassword } from '../utils/password.js';

export const tenantService = {
  async listTenants() {
    const tenants = await tenantRepository.listAllWithCounts();

    return tenants.map((t) => ({
      id: t.id,
      name: t.name,
      document: t.document,
      status: t.status,
      defaultOriginAddress: t.defaultOriginAddress,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
      managers: t.users,
      counts: {
        users: t._count.users,
        deliveries: t._count.deliveries,
        routes: t._count.routes,
      },
    }));
  },

  async createTenantWithManager(input: CreateTenantInput) {
    const existingEmail = await userRepository.findByEmail(input.manager.email);
    if (existingEmail) {
      throw new AppError(
        409,
        'EMAIL_ALREADY_IN_USE',
        'Já existe um usuário cadastrado com este e-mail.'
      );
    }

    const passwordHash = await hashPassword(input.manager.password);

    const { tenant, manager } = await tenantRepository.createWithInitialManager({
      name: input.name,
      document: input.document,
      defaultOriginAddress: input.defaultOriginAddress,
      manager: {
        name: input.manager.name,
        email: input.manager.email,
        phone: input.manager.phone,
        passwordHash,
      },
    });

    return {
      tenant: {
        id: tenant.id,
        name: tenant.name,
        document: tenant.document,
        status: tenant.status,
        defaultOriginAddress: tenant.defaultOriginAddress,
        createdAt: tenant.createdAt,
        updatedAt: tenant.updatedAt,
      },
      manager: {
        id: manager.id,
        tenantId: manager.tenantId,
        name: manager.name,
        email: manager.email,
        phone: manager.phone,
        role: manager.role,
        active: manager.active,
        createdAt: manager.createdAt,
      },
    };
  },

  async updateTenant(tenantId: string, input: UpdateTenantInput) {
    const existing = await tenantRepository.findById(tenantId);
    if (!existing) {
      throw new AppError(404, 'TENANT_NOT_FOUND', 'Empresa não encontrada.');
    }

    const addressChanged =
      input.defaultOriginAddress !== undefined &&
      input.defaultOriginAddress !== existing.defaultOriginAddress;

    const updated = await tenantRepository.update(tenantId, {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.document !== undefined ? { document: input.document } : {}),
      ...(input.defaultOriginAddress !== undefined
        ? {
            defaultOriginAddress: input.defaultOriginAddress,
            ...(addressChanged ? { defaultOriginLat: null, defaultOriginLng: null } : {}),
          }
        : {}),
    });

    return {
      tenant: {
        id: updated.id,
        name: updated.name,
        document: updated.document,
        status: updated.status,
        defaultOriginAddress: updated.defaultOriginAddress,
        createdAt: updated.createdAt,
        updatedAt: updated.updatedAt,
      },
    };
  },

  async updateTenantStatus(tenantId: string, input: UpdateTenantStatusInput) {
    const existing = await tenantRepository.findById(tenantId);
    if (!existing) {
      throw new AppError(404, 'TENANT_NOT_FOUND', 'Empresa não encontrada.');
    }

    const updated = await tenantRepository.updateStatus(tenantId, input.status);

    return {
      tenant: {
        id: updated.id,
        name: updated.name,
        document: updated.document,
        status: updated.status,
        defaultOriginAddress: updated.defaultOriginAddress,
        createdAt: updated.createdAt,
        updatedAt: updated.updatedAt,
      },
    };
  },
};
