import { execSync } from 'node:child_process';
import type { FastifyInstance } from 'fastify';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { normalizeAddress } from '../../src/utils/normalizeAddress.js';
import { hashPassword } from '../../src/utils/password.js';

describe('Pacote 4 (Integration) — Planejamento de Rotas, Otimização, Reordenação e Publicação', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    execSync('npx prisma migrate deploy', {
      env: { ...process.env, DATABASE_URL: 'file:./test.db' },
      stdio: 'pipe',
    });

    app = buildApp();
    await app.ready();
  });

  beforeEach(async () => {
    await prisma.routeLocationPing.deleteMany();
    await prisma.deliveryStatusLog.deleteMany();
    await prisma.routeStop.deleteMany();
    await prisma.delivery.deleteMany();
    await prisma.route.deleteMany();
    await prisma.user.deleteMany();
    await prisma.tenant.deleteMany();
    await prisma.geocodeCache.deleteMany();
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  async function seedBase() {
    const pwd = await hashPassword('Senha@123');

    const tenantA = await prisma.tenant.create({
      data: {
        name: 'Messias Entregas',
        status: 'ACTIVE',
        defaultOriginAddress: 'Av. Paulista, 1000 - São Paulo - SP',
        defaultOriginLat: -23.5649,
        defaultOriginLng: -46.652,
      },
    });

    const tenantB = await prisma.tenant.create({
      data: {
        name: 'Logística Beta',
        status: 'ACTIVE',
        defaultOriginAddress: 'Av. Brasil, 500 - São Paulo - SP',
        defaultOriginLat: -23.573,
        defaultOriginLng: -46.67,
      },
    });

    const managerA = await prisma.user.create({
      data: {
        tenantId: tenantA.id,
        name: 'Messias Gestor',
        email: 'messias@p4.local',
        passwordHash: pwd,
        role: 'MANAGER',
        active: true,
      },
    });

    const managerB = await prisma.user.create({
      data: {
        tenantId: tenantB.id,
        name: 'Gestor Beta',
        email: 'beta@p4.local',
        passwordHash: pwd,
        role: 'MANAGER',
        active: true,
      },
    });

    const driverA = await prisma.user.create({
      data: {
        tenantId: tenantA.id,
        name: 'Carlos Motorista',
        email: 'carlos@p4.local',
        passwordHash: pwd,
        role: 'DRIVER',
        active: true,
        vehicleInfo: 'Fiorino ABC-1234',
      },
    });

    const inactiveDriverA = await prisma.user.create({
      data: {
        tenantId: tenantA.id,
        name: 'Motorista Inativo',
        email: 'inativo@p4.local',
        passwordHash: pwd,
        role: 'DRIVER',
        active: false,
      },
    });

    const deliveries = await Promise.all([
      prisma.delivery.create({
        data: {
          tenantId: tenantA.id,
          recipientName: 'Cliente Sul Distante',
          addressText: 'Av. Santo Amaro, 3000 - São Paulo - SP',
          addressNormalized: normalizeAddress('Av. Santo Amaro, 3000 - São Paulo - SP'),
          lat: -23.625,
          lng: -46.672,
          status: 'PENDING',
        },
      }),
      prisma.delivery.create({
        data: {
          tenantId: tenantA.id,
          recipientName: 'Cliente Perto Paulista',
          addressText: 'Rua Augusta, 2100 - São Paulo - SP',
          addressNormalized: normalizeAddress('Rua Augusta, 2100 - São Paulo - SP'),
          lat: -23.562,
          lng: -46.662,
          status: 'PENDING',
        },
      }),
      prisma.delivery.create({
        data: {
          tenantId: tenantA.id,
          recipientName: 'Cliente Vila Mariana',
          addressText: 'Rua Domingos de Morais, 1800 - São Paulo - SP',
          addressNormalized: normalizeAddress('Rua Domingos de Morais, 1800 - São Paulo - SP'),
          lat: -23.591,
          lng: -46.636,
          status: 'PENDING',
        },
      }),
      prisma.delivery.create({
        data: {
          tenantId: tenantA.id,
          recipientName: 'Cliente Reagendamento',
          addressText: 'Rua Vergueiro, 2200 - São Paulo - SP',
          addressNormalized: normalizeAddress('Rua Vergueiro, 2200 - São Paulo - SP'),
          lat: -23.584,
          lng: -46.64,
          status: 'FAILED',
        },
      }),
    ]);

    return { tenantA, tenantB, managerA, managerB, driverA, inactiveDriverA, deliveries };
  }

  async function loginAs(email: string) {
    const res = await request(app.server)
      .post('/api/auth/login')
      .send({ email, password: 'Senha@123' });
    expect(res.status).toBe(200);
    return res.headers['set-cookie'];
  }

  it('RF-008 / RN-006 / RN-007 / RN-009 / RN-010: cria rascunho herdando base, bloqueia alocação duplicada, aceita múltiplas rotas no mesmo dia e oculta DRAFT do motorista', async () => {
    const { driverA, inactiveDriverA, deliveries } = await seedBase();
    const managerCookie = await loginAs('messias@p4.local');
    const driverCookie = await loginAs('carlos@p4.local');

    // Rejeita motorista inativo (RN-003)
    const inactiveRes = await request(app.server)
      .post('/api/routes')
      .set('Cookie', managerCookie)
      .send({
        title: 'Rota Inválida',
        routeDate: '2026-11-30',
        driverId: inactiveDriverA.id,
        deliveryIds: [deliveries[0].id],
      });
    expect(inactiveRes.status).toBe(409);
    expect(inactiveRes.body.error.code).toBe('DRIVER_INACTIVE');

    // Cria Rota Manhã em DRAFT omitindo originAddress e returnToBase (herda da empresa e default false — RN-007)
    const createMorning = await request(app.server)
      .post('/api/routes')
      .set('Cookie', managerCookie)
      .send({
        title: 'Rota Manhã',
        routeDate: '2026-11-30',
        driverId: driverA.id,
        deliveryIds: [deliveries[0].id, deliveries[1].id, deliveries[2].id],
      });

    expect(createMorning.status).toBe(201);
    expect(createMorning.body.route.status).toBe('DRAFT');
    expect(createMorning.body.route.originAddress).toBe('Av. Paulista, 1000 - São Paulo - SP');
    expect(createMorning.body.route.returnToBase).toBe(false);
    expect(createMorning.body.stops).toHaveLength(3);

    // RN-009: Motorista NÃO visualiza rota em Rascunho
    const driverListDraft = await request(app.server)
      .get('/api/driver/routes')
      .set('Cookie', driverCookie);
    expect(driverListDraft.status).toBe(200);
    expect(driverListDraft.body.items).toHaveLength(0);

    // RN-006: Impede alocar entrega já vinculada a outra rota ativa
    const dupRes = await request(app.server)
      .post('/api/routes')
      .set('Cookie', managerCookie)
      .send({
        title: 'Rota Tarde Conflito',
        routeDate: '2026-11-30',
        driverId: driverA.id,
        deliveryIds: [deliveries[0].id],
      });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('DELIVERY_ALREADY_ALLOCATED');

    // RN-010 + RF-007: Permite segunda rota no mesmo dia para o mesmo motorista reutilizando entrega FAILED
    const createAfternoon = await request(app.server)
      .post('/api/routes')
      .set('Cookie', managerCookie)
      .send({
        title: 'Rota Tarde — Reagendamentos',
        routeDate: '2026-11-30',
        driverId: driverA.id,
        deliveryIds: [deliveries[3].id],
        returnToBase: true,
      });
    expect(createAfternoon.status).toBe(201);
    expect(createAfternoon.body.route.returnToBase).toBe(true);

    // Log de reagendamento gravado para a entrega FAILED
    const logs = await prisma.deliveryStatusLog.findMany({
      where: { deliveryId: deliveries[3].id },
    });
    expect(logs).toHaveLength(1);
    expect(logs[0].previousStatus).toBe('FAILED');
    expect(logs[0].newStatus).toBe('PENDING');
  });

  it('RF-009 / RF-010 / RN-008 / RN-009: otimiza rota, reordena manualmente com recálculo, publica, despublica e cancela devolvendo entregas', async () => {
    const { driverA, deliveries } = await seedBase();
    const managerCookie = await loginAs('messias@p4.local');
    const driverCookie = await loginAs('carlos@p4.local');

    // Ordem propositalmente ruim: Sul Distante -> Perto Paulista -> Vila Mariana
    const created = await request(app.server)
      .post('/api/routes')
      .set('Cookie', managerCookie)
      .send({
        title: 'Rota Otimizável',
        routeDate: '2026-11-30',
        driverId: driverA.id,
        deliveryIds: [deliveries[0].id, deliveries[1].id, deliveries[2].id],
      });
    expect(created.status).toBe(201);
    const routeId = created.body.route.id as string;

    // Otimização (RF-009)
    const optRes = await request(app.server)
      .post(`/api/routes/${routeId}/optimize`)
      .set('Cookie', managerCookie);

    expect(optRes.status).toBe(200);
    expect(optRes.body.optimizationMeta.estimatedDistanceMeters).toBeLessThan(
      optRes.body.optimizationMeta.baselineDistanceMeters
    );
    expect(optRes.body.optimizationMeta.estimatedSavingsMeters).toBeGreaterThan(0);
    expect(optRes.body.stops[0].delivery.recipientName).toBe('Cliente Perto Paulista');

    // Reordenação manual (RF-010 / RN-008) invertendo a ordem
    const reversedStopIds = [...optRes.body.stops].reverse().map((s: { id: string }) => s.id);
    const reorderRes = await request(app.server)
      .patch(`/api/routes/${routeId}/stops/reorder`)
      .set('Cookie', managerCookie)
      .send({ orderedStopIds: reversedStopIds });

    expect(reorderRes.status).toBe(200);
    expect(reorderRes.body.stops.map((s: { id: string }) => s.id)).toEqual(reversedStopIds);
    expect(reorderRes.body.route.estimatedDistanceMeters).toBeGreaterThan(
      optRes.body.route.estimatedDistanceMeters
    );

    // Publicação DRAFT -> PUBLISHED (RF-010 / RN-009)
    const pubRes = await request(app.server)
      .post(`/api/routes/${routeId}/publish`)
      .set('Cookie', managerCookie);
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.route.status).toBe('PUBLISHED');
    expect(pubRes.body.stops[0].delivery.status).toBe('IN_ROUTE');

    // Agora o motorista enxerga a rota em /api/driver/routes
    const driverVisible = await request(app.server)
      .get('/api/driver/routes')
      .set('Cookie', driverCookie);
    expect(driverVisible.status).toBe(200);
    expect(driverVisible.body.items).toHaveLength(1);
    expect(driverVisible.body.items[0].id).toBe(routeId);

    // Retorno PUBLISHED -> DRAFT sem concluídas (RN-009)
    const unpubRes = await request(app.server)
      .post(`/api/routes/${routeId}/unpublish`)
      .set('Cookie', managerCookie);
    expect(unpubRes.status).toBe(200);
    expect(unpubRes.body.route.status).toBe('DRAFT');
    expect(unpubRes.body.stops[0].delivery.status).toBe('PENDING');

    // Remover 1 parada em DRAFT devolve entrega ao pool livre
    const stopToRemove = unpubRes.body.stops[0];
    const removeRes = await request(app.server)
      .delete(`/api/routes/${routeId}/stops/${stopToRemove.id}`)
      .set('Cookie', managerCookie);
    expect(removeRes.status).toBe(200);
    expect(removeRes.body.stops).toHaveLength(2);

    const freedDelivery = await prisma.delivery.findUnique({
      where: { id: stopToRemove.deliveryId },
    });
    expect(freedDelivery?.currentRouteId).toBeNull();
    expect(freedDelivery?.status).toBe('PENDING');

    // Cancelar rota devolve as demais entregas para PENDING livres
    const cancelRes = await request(app.server)
      .post(`/api/routes/${routeId}/cancel`)
      .set('Cookie', managerCookie);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.route.status).toBe('CANCELLED');

    const remainingFreed = await prisma.delivery.findMany({
      where: { id: { in: [deliveries[0].id, deliveries[1].id, deliveries[2].id] } },
    });
    expect(remainingFreed.every((d) => d.currentRouteId === null && d.status === 'PENDING')).toBe(
      true
    );
  });

  it('RN-008 / RN-011: bloqueia reordenação de parada já concluída (409 COMPLETED_STOP_LOCKED) e garante isolamento multi-tenant (RN-001)', async () => {
    const { driverA, deliveries } = await seedBase();
    const managerACookie = await loginAs('messias@p4.local');
    const managerBCookie = await loginAs('beta@p4.local');

    const created = await request(app.server)
      .post('/api/routes')
      .set('Cookie', managerACookie)
      .send({
        title: 'Rota Protegida',
        routeDate: '2026-11-30',
        driverId: driverA.id,
        deliveryIds: [deliveries[0].id, deliveries[1].id],
      });
    const routeId = created.body.route.id as string;
    const stop1Id = created.body.stops[0].id as string;
    const stop2Id = created.body.stops[1].id as string;

    // Simula parada 1 já concluída
    await prisma.routeStop.update({
      where: { id: stop1Id },
      data: { status: 'COMPLETED', executedAt: new Date() },
    });

    // Tenta mover parada concluída para posição 2 -> 409 COMPLETED_STOP_LOCKED
    const lockedRes = await request(app.server)
      .patch(`/api/routes/${routeId}/stops/reorder`)
      .set('Cookie', managerACookie)
      .send({ orderedStopIds: [stop2Id, stop1Id] });

    expect(lockedRes.status).toBe(409);
    expect(lockedRes.body.error.code).toBe('COMPLETED_STOP_LOCKED');

    // RN-001: Gestor da Empresa B não acessa nem modifica rota da Empresa A
    const crossGet = await request(app.server)
      .get(`/api/routes/${routeId}`)
      .set('Cookie', managerBCookie);
    expect(crossGet.status).toBe(404);

    const crossOptimize = await request(app.server)
      .post(`/api/routes/${routeId}/optimize`)
      .set('Cookie', managerBCookie);
    expect(crossOptimize.status).toBe(404);

    const crossPublish = await request(app.server)
      .post(`/api/routes/${routeId}/publish`)
      .set('Cookie', managerBCookie);
    expect(crossPublish.status).toBe(404);
  });
});
