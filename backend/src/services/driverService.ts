import { routeRepository } from '../repositories/routeRepository.js';
import { userRepository } from '../repositories/userRepository.js';
import type {
  CreateDriverInput,
  ListDriversQuery,
  UpdateDriverInput,
  UpdateDriverStatusInput,
} from '../schemas/driverSchema.js';
import { AppError } from '../utils/errors.js';
import { hashPassword } from '../utils/password.js';

function serializeDriver(
  user: {
    id: string;
    tenantId: string | null;
    name: string;
    email: string;
    phone: string | null;
    vehicleInfo: string | null;
    role: string;
    active: boolean;
    createdAt: Date;
    updatedAt: Date;
  },
  routeCounts?: { activeRoutes: number; totalRoutes: number }
) {
  return {
    id: user.id,
    tenantId: user.tenantId,
    name: user.name,
    email: user.email,
    phone: user.phone,
    vehicleInfo: user.vehicleInfo,
    role: user.role,
    active: user.active,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    ...(routeCounts ? { counts: routeCounts } : {}),
  };
}

export const driverService = {
  async listDrivers(tenantId: string, query: ListDriversQuery) {
    const drivers = await userRepository.listDriversByTenant(tenantId, query);

    return drivers.map((driver) => {
      const activeRoutes = driver.assignedRoutes.filter(
        (r) => r.status === 'PUBLISHED' || r.status === 'IN_PROGRESS'
      ).length;
      return serializeDriver(driver, {
        activeRoutes,
        totalRoutes: driver.assignedRoutes.length,
      });
    });
  },

  async createDriver(tenantId: string, input: CreateDriverInput) {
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
      vehicleInfo: input.vehicleInfo,
      passwordHash,
      role: 'DRIVER',
    });

    return serializeDriver(created, { activeRoutes: 0, totalRoutes: 0 });
  },

  async updateDriver(tenantId: string, driverId: string, input: UpdateDriverInput) {
    const existing = await userRepository.findDriverById(tenantId, driverId);
    if (!existing) {
      throw new AppError(404, 'DRIVER_NOT_FOUND', 'Motorista não encontrado nesta empresa.');
    }

    const passwordHash = input.password ? await hashPassword(input.password) : undefined;

    const updated = await userRepository.updateForTenant(tenantId, driverId, 'DRIVER', {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.vehicleInfo !== undefined ? { vehicleInfo: input.vehicleInfo } : {}),
      ...(passwordHash !== undefined ? { passwordHash } : {}),
    });

    if (!updated) {
      throw new AppError(404, 'DRIVER_NOT_FOUND', 'Motorista não encontrado nesta empresa.');
    }

    return serializeDriver(updated);
  },

  /**
   * RF-004 / RN-003: desativa (soft-disable) ou reativa motorista preservando histórico.
   * Quando desativado com rotas PUBLISHED ou IN_PROGRESS, retorna activeRoutesWarning.
   */
  async updateDriverStatus(
    tenantId: string,
    driverId: string,
    input: UpdateDriverStatusInput
  ) {
    const existing = await userRepository.findDriverById(tenantId, driverId);
    if (!existing) {
      throw new AppError(404, 'DRIVER_NOT_FOUND', 'Motorista não encontrado nesta empresa.');
    }

    const updated = await userRepository.updateForTenant(tenantId, driverId, 'DRIVER', {
      active: input.active,
    });

    if (!updated) {
      throw new AppError(404, 'DRIVER_NOT_FOUND', 'Motorista não encontrado nesta empresa.');
    }

    const activeRoutesWarning =
      input.active === false
        ? await routeRepository.listActiveRoutesForDriver(tenantId, driverId)
        : [];

    return {
      driver: serializeDriver(updated),
      activeRoutesWarning,
    };
  },
};
