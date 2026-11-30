import { prisma } from '../config/prisma.js';

export interface CreateTenantUserData {
  name: string;
  email: string;
  passwordHash: string;
  phone?: string;
  vehicleInfo?: string;
  role: 'MANAGER' | 'DRIVER';
}

export interface UpdateTenantUserData {
  name?: string;
  phone?: string | null;
  vehicleInfo?: string | null;
  active?: boolean;
  passwordHash?: string;
}

export const userRepository = {
  async findByEmail(email: string) {
    return prisma.user.findUnique({
      where: { email },
    });
  },

  async findByEmailWithTenant(email: string) {
    return prisma.user.findUnique({
      where: { email },
      include: { tenant: true },
    });
  },

  async findByIdWithTenant(userId: string) {
    return prisma.user.findUnique({
      where: { id: userId },
      include: { tenant: true },
    });
  },

  async listManagersByTenant(tenantId: string) {
    return prisma.user.findMany({
      where: { tenantId, role: 'MANAGER' },
      orderBy: [{ active: 'desc' }, { name: 'asc' }],
    });
  },

  async findManagerById(tenantId: string, managerId: string) {
    return prisma.user.findFirst({
      where: { id: managerId, tenantId, role: 'MANAGER' },
    });
  },

  async countActiveManagers(tenantId: string) {
    return prisma.user.count({
      where: { tenantId, role: 'MANAGER', active: true },
    });
  },

  async listDriversByTenant(
    tenantId: string,
    filters?: { active?: boolean; search?: string }
  ) {
    const drivers = await prisma.user.findMany({
      where: {
        tenantId,
        role: 'DRIVER',
        ...(filters?.active !== undefined ? { active: filters.active } : {}),
      },
      orderBy: [{ active: 'desc' }, { name: 'asc' }],
      include: {
        assignedRoutes: {
          where: { tenantId },
          select: {
            id: true,
            status: true,
          },
        },
      },
    });

    if (!filters?.search) {
      return drivers;
    }

    const q = filters.search.toLowerCase();
    return drivers.filter(
      (driver) =>
        driver.name.toLowerCase().includes(q) ||
        driver.email.toLowerCase().includes(q) ||
        (driver.phone?.toLowerCase().includes(q) ?? false) ||
        (driver.vehicleInfo?.toLowerCase().includes(q) ?? false)
    );
  },

  async findDriverById(tenantId: string, driverId: string) {
    return prisma.user.findFirst({
      where: { id: driverId, tenantId, role: 'DRIVER' },
    });
  },

  async createForTenant(tenantId: string, data: CreateTenantUserData) {
    return prisma.user.create({
      data: {
        tenantId,
        name: data.name,
        email: data.email,
        phone: data.phone ?? null,
        vehicleInfo: data.vehicleInfo ?? null,
        passwordHash: data.passwordHash,
        role: data.role,
        active: true,
      },
    });
  },

  async updateForTenant(
    tenantId: string,
    userId: string,
    role: 'MANAGER' | 'DRIVER',
    data: UpdateTenantUserData
  ) {
    const existing = await prisma.user.findFirst({
      where: { id: userId, tenantId, role },
    });

    if (!existing) {
      return null;
    }

    return prisma.user.update({
      where: { id: existing.id },
      data,
    });
  },
};
