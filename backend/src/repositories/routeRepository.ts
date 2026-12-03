import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import type { ListRoutesQuery } from '../schemas/routeSchema.js';

const routeDetailInclude = {
  driver: {
    select: {
      id: true,
      name: true,
      phone: true,
      vehicleInfo: true,
      active: true,
    },
  },
  stops: {
    where: { status: { not: 'REMOVED' } },
    orderBy: { sequenceOrder: 'asc' as const },
    include: {
      delivery: true,
      completedByDriver: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  },
} satisfies Prisma.RouteInclude;

export type RouteDetailRecord = Prisma.RouteGetPayload<{
  include: typeof routeDetailInclude;
}>;

export const routeRepository = {
  /**
   * RF-008 / RN-001 / RN-010:
   * Lista rotas da empresa com filtros opcionais por data, status e motorista.
   */
  async listByTenant(tenantId: string, query: ListRoutesQuery) {
    const where: Prisma.RouteWhereInput = {
      tenantId,
      ...(query.date ? { routeDate: query.date } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.driverId ? { driverId: query.driverId } : {}),
      ...(query.standardOnly ? { isStandard: true } : {}),
    };

    const items = await prisma.route.findMany({
      where,
      orderBy: [{ routeDate: 'desc' }, { createdAt: 'desc' }],
      include: {
        driver: {
          select: {
            id: true,
            name: true,
            vehicleInfo: true,
            active: true,
          },
        },
        stops: {
          where: { status: { not: 'REMOVED' } },
          select: { status: true, executedAt: true },
        },
      },
    });

    if (!query.search) {
      return items;
    }

    const term = query.search
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

    return items.filter((route) => {
      const hay = `${route.title} ${route.driver.name} ${route.originAddress}`
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      return hay.includes(term);
    });
  },

  async findDetailById(tenantId: string, routeId: string): Promise<RouteDetailRecord | null> {
    return prisma.route.findFirst({
      where: { id: routeId, tenantId },
      include: routeDetailInclude,
    });
  },

  /**
   * RF-012 / RN-001 / RN-009 / RN-010:
   * Lista exclusivamente rotas PUBLISHED ou IN_PROGRESS do motorista dentro do seu tenant.
   * Rotas DRAFT nunca são retornadas.
   */
  async listVisibleForDriver(tenantId: string, driverId: string) {
    return prisma.route.findMany({
      where: {
        tenantId,
        driverId,
        status: { in: ['PUBLISHED', 'IN_PROGRESS'] },
      },
      orderBy: [{ routeDate: 'asc' }, { createdAt: 'asc' }],
      include: {
        _count: {
          select: {
            stops: {
              where: { status: { not: 'REMOVED' } },
            },
          },
        },
        stops: {
          where: { status: { not: 'REMOVED' } },
          select: { status: true, executedAt: true },
        },
      },
    });
  },

  async findVisibleByIdForDriver(tenantId: string, driverId: string, routeId: string) {
    return prisma.route.findFirst({
      where: {
        id: routeId,
        tenantId,
        driverId,
        status: { in: ['PUBLISHED', 'IN_PROGRESS'] },
      },
      include: {
        stops: {
          where: { status: { not: 'REMOVED' } },
          orderBy: { sequenceOrder: 'asc' },
          include: {
            delivery: true,
            completedByDriver: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
    });
  },

  /**
   * Busca rota atribuída ao motorista dentro do tenant excluindo apenas DRAFT (RN-009),
   * permitindo distinguir corretamente 404 (não existe / outro motorista / rascunho)
   * de 409 (rota já encerrada/cancelada conforme RN-015).
   */
  async findOwnedByDriver(tenantId: string, driverId: string, routeId: string) {
    return prisma.route.findFirst({
      where: {
        id: routeId,
        tenantId,
        driverId,
        status: { not: 'DRAFT' },
      },
      include: {
        stops: {
          where: { status: { not: 'REMOVED' } },
          orderBy: { sequenceOrder: 'asc' },
          include: {
            delivery: true,
            completedByDriver: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
    });
  },

  /**
   * RN-003: lista rotas PUBLISHED ou IN_PROGRESS vinculadas a um motorista
   * para alertar o gestor ao desativá-lo.
   */
  async listActiveRoutesForDriver(tenantId: string, driverId: string) {
    return prisma.route.findMany({
      where: {
        tenantId,
        driverId,
        status: { in: ['PUBLISHED', 'IN_PROGRESS'] },
      },
      orderBy: [{ routeDate: 'asc' }, { createdAt: 'asc' }],
      select: {
        id: true,
        title: true,
        routeDate: true,
        status: true,
      },
    });
  },
};
