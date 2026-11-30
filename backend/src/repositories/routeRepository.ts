import { prisma } from '../config/prisma.js';

export const routeRepository = {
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
          select: { status: true },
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
