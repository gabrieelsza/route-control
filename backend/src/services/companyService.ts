import { geocodingService } from '../providers/geocoding/geocodingService.js';
import { tenantRepository } from '../repositories/tenantRepository.js';
import { userRepository } from '../repositories/userRepository.js';
import type {
  CreateManagerInput,
  UpdateCompanyInput,
  UpdateManagerInput,
} from '../schemas/companySchema.js';
import { AppError } from '../utils/errors.js';
import { hashPassword } from '../utils/password.js';

function serializeManager(user: {
  id: string;
  tenantId: string | null;
  name: string;
  email: string;
  phone: string | null;
  role: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: user.id,
    tenantId: user.tenantId,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    active: user.active,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export const companyService = {
  async getCompanySummary(tenantId: string) {
    const summary = await tenantRepository.getCompanyOperationalSummary(tenantId);
    if (!summary) {
      throw new AppError(404, 'TENANT_NOT_FOUND', 'Empresa não encontrada.');
    }

    return {
      id: summary.tenant.id,
      name: summary.tenant.name,
      document: summary.tenant.document,
      status: summary.tenant.status,
      defaultOriginAddress: summary.tenant.defaultOriginAddress,
      defaultOriginLat: summary.tenant.defaultOriginLat,
      defaultOriginLng: summary.tenant.defaultOriginLng,
      defaultProductNotes: summary.tenant.defaultProductNotes,
      stats: summary.stats,
    };
  },

  async updateCompany(tenantId: string, input: UpdateCompanyInput) {
    const existing = await tenantRepository.findById(tenantId);
    if (!existing) {
      throw new AppError(404, 'TENANT_NOT_FOUND', 'Empresa não encontrada.');
    }

    const addressChanged =
      input.defaultOriginAddress !== undefined &&
      input.defaultOriginAddress !== existing.defaultOriginAddress;

    let resolvedLat: number | null | undefined = input.defaultOriginLat;
    let resolvedLng: number | null | undefined = input.defaultOriginLng;

    if (addressChanged && resolvedLat === undefined && resolvedLng === undefined) {
      if (input.defaultOriginAddress && input.defaultOriginAddress.trim().length >= 5) {
        const geocoded = await geocodingService.geocode(input.defaultOriginAddress);
        resolvedLat = geocoded ? geocoded.lat : null;
        resolvedLng = geocoded ? geocoded.lng : null;
      } else {
        resolvedLat = null;
        resolvedLng = null;
      }
    }

    const updated = await tenantRepository.update(tenantId, {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.document !== undefined ? { document: input.document } : {}),
      ...(input.defaultOriginAddress !== undefined
        ? { defaultOriginAddress: input.defaultOriginAddress }
        : {}),
      ...(resolvedLat !== undefined ? { defaultOriginLat: resolvedLat } : {}),
      ...(resolvedLng !== undefined ? { defaultOriginLng: resolvedLng } : {}),
      ...(input.defaultProductNotes !== undefined
        ? { defaultProductNotes: input.defaultProductNotes }
        : {}),
    });

    return {
      id: updated.id,
      name: updated.name,
      document: updated.document,
      status: updated.status,
      defaultOriginAddress: updated.defaultOriginAddress,
      defaultOriginLat: updated.defaultOriginLat,
      defaultOriginLng: updated.defaultOriginLng,
      defaultProductNotes: updated.defaultProductNotes,
    };
  },

  async listManagers(tenantId: string) {
    const managers = await userRepository.listManagersByTenant(tenantId);
    return managers.map(serializeManager);
  },

  async createManager(tenantId: string, input: CreateManagerInput) {
    const existingEmail = await userRepository.findByEmail(input.email);
    if (existingEmail) {
      throw new AppError(
        409,
        'EMAIL_ALREADY_IN_USE',
        'Já existe um usuário cadastrado com este e-mail.'
      );
    }

    const passwordHash = await hashPassword(input.password);
    const created = await userRepository.createForTenant(tenantId, {
      name: input.name,
      email: input.email,
      phone: input.phone,
      passwordHash,
      role: 'MANAGER',
    });

    return serializeManager(created);
  },

  async updateManager(tenantId: string, managerId: string, input: UpdateManagerInput) {
    const existing = await userRepository.findManagerById(tenantId, managerId);
    if (!existing) {
      throw new AppError(404, 'MANAGER_NOT_FOUND', 'Gestor não encontrado nesta empresa.');
    }

    // RF-003 Critério 3: não permite desativar o único gestor ativo da empresa
    if (input.active === false && existing.active) {
      const activeCount = await userRepository.countActiveManagers(tenantId);
      if (activeCount <= 1) {
        throw new AppError(
          409,
          'LAST_ACTIVE_MANAGER',
          'Não é possível desativar o único gestor ativo da empresa.'
        );
      }
    }

    const passwordHash = input.password ? await hashPassword(input.password) : undefined;

    const updated = await userRepository.updateForTenant(tenantId, managerId, 'MANAGER', {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.active !== undefined ? { active: input.active } : {}),
      ...(passwordHash !== undefined ? { passwordHash } : {}),
    });

    if (!updated) {
      throw new AppError(404, 'MANAGER_NOT_FOUND', 'Gestor não encontrado nesta empresa.');
    }

    return serializeManager(updated);
  },
};
