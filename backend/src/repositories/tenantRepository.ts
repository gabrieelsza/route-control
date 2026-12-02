import { prisma } from '../config/prisma.js';

export interface CreateTenantWithManagerData {
  name: string;
  document?: string;
  defaultOriginAddress?: string;
  manager: {
    name: string;
    email: string;
    passwordHash: string;
    phone?: string;
  };
}

export interface UpdateTenantData {
  name?: string;
  document?: string | null;
  defaultOriginAddress?: string | null;
  defaultOriginLat?: number | null;
  defaultOriginLng?: number | null;
  defaultProductNotes?: string | null;
}

export const tenantRepository = {
  async listAllWithCounts() {
    return prisma.tenant.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        _count: {
          select: {
            users: true,
            deliveries: true,
            routes: true,
          },
        },
        users: {
          where: { role: 'MANAGER' },
          orderBy: [{ active: 'desc' }, { createdAt: 'asc' }],
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            active: true,
          },
        },
      },
    });
  },

  async findById(tenantId: string) {
    return prisma.tenant.findUnique({
      where: { id: tenantId },
    });
  },

  async createWithInitialManager(data: CreateTenantWithManagerData) {
    return prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          name: data.name,
          document: data.document ?? null,
          defaultOriginAddress: data.defaultOriginAddress ?? null,
          status: 'ACTIVE',
        },
      });

      const manager = await tx.user.create({
        data: {
          tenantId: tenant.id,
          name: data.manager.name,
          email: data.manager.email,
          phone: data.manager.phone ?? null,
          passwordHash: data.manager.passwordHash,
          role: 'MANAGER',
          active: true,
        },
      });

      return { tenant, manager };
    });
  },

  async update(tenantId: string, data: UpdateTenantData) {
    return prisma.tenant.update({
      where: { id: tenantId },
      data,
    });
  },

  async updateStatus(tenantId: string, status: 'ACTIVE' | 'SUSPENDED') {
    return prisma.tenant.update({
      where: { id: tenantId },
      data: { status },
    });
  },

  async getCompanyOperationalSummary(tenantId: string) {
    const [tenant, managersCount, driversCount, pendingDeliveriesCount, activeRoutesCount] =
      await Promise.all([
        prisma.tenant.findUnique({ where: { id: tenantId } }),
        prisma.user.count({ where: { tenantId, role: 'MANAGER', active: true } }),
        prisma.user.count({ where: { tenantId, role: 'DRIVER', active: true } }),
        prisma.delivery.count({ where: { tenantId, status: 'PENDING' } }),
        prisma.route.count({
          where: { tenantId, status: { in: ['PUBLISHED', 'IN_PROGRESS'] } },
        }),
      ]);

    if (!tenant) {
      return null;
    }

    return {
      tenant,
      stats: {
        managersCount,
        driversCount,
        pendingDeliveriesCount,
        activeRoutesCount,
      },
    };
  },
};
