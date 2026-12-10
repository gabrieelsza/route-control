import type { FastifyInstance } from 'fastify';
import supertest from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { hashPassword } from '../../src/utils/password.js';
import { SABIN_FIXED_DELIVERIES } from '../../prisma/sabinBrasiliaEntornoData.js';

describe('Entregas Fixas Reutilizáveis (RN-020) e Catálogo Sabin', () => {
  let app: FastifyInstance;

  async function cleanDb() {
    await prisma.routeLocationPing.deleteMany();
    await prisma.deliveryStatusLog.deleteMany();
    await prisma.routeStop.deleteMany();
    await prisma.delivery.deleteMany();
    await prisma.fixedDelivery.deleteMany();
    await prisma.route.deleteMany();
    await prisma.user.deleteMany();
    await prisma.tenant.deleteMany();
    await prisma.geocodeCache.deleteMany();
  }

  beforeAll(async () => {
    app = buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await cleanDb();
    await app.close();
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await cleanDb();
  });

  async function seedTenantWithManagerAndDriver(prefix: string) {
    const tenant = await prisma.tenant.create({
      data: {
        name: `Empresa ${prefix}`,
        status: 'ACTIVE',
        defaultOriginAddress: 'Av. Recanto das Emas, Quadra 201 - Brasília - DF',
        defaultOriginLat: -15.904,
        defaultOriginLng: -48.0738,
      },
    });

    const passwordHash = await hashPassword('Senha@123');
    await prisma.user.create({
      data: {
        tenantId: tenant.id,
        name: `Gestor ${prefix}`,
        email: `gestor.${prefix}@test.local`,
        passwordHash,
        role: 'MANAGER',
        active: true,
      },
    });

    const driver = await prisma.user.create({
      data: {
        tenantId: tenant.id,
        name: `Motorista ${prefix}`,
        email: `driver.${prefix}@test.local`,
        passwordHash,
        role: 'DRIVER',
        active: true,
      },
    });

    const loginRes = await supertest(app.server).post('/api/auth/login').send({
      email: `gestor.${prefix}@test.local`,
      password: 'Senha@123',
    });

    const cookie = loginRes.headers['set-cookie'];
    return { tenant, driver, cookie };
  }

  it('garante que o catálogo oficial do Messias possui todas as 97 unidades Sabin com IDs únicos', () => {
    expect(SABIN_FIXED_DELIVERIES).toHaveLength(97);
    const uniqueIds = new Set(SABIN_FIXED_DELIVERIES.map((u) => u.id));
    expect(uniqueIds.size).toBe(97);

    const pendingAddr = SABIN_FIXED_DELIVERIES.filter((u) => u.lat === null || u.lng === null);
    expect(pendingAddr).toHaveLength(1);
    expect(pendingAddr[0].recipientName).toContain('Águas Lindas');
  });

  it('permite CRUD, filtro por região/busca e isola entregas fixas entre empresas (RN-001)', async () => {
    const t1 = await seedTenantWithManagerAndDriver('messias');
    const t2 = await seedTenantWithManagerAndDriver('outra');

    const c1 = await supertest(app.server)
      .post('/api/fixed-deliveries')
      .set('Cookie', t1.cookie)
      .send({
        recipientName: 'Sabin — Centro Clínico Sul',
        region: 'Asa Sul',
        addressText: 'SHLS 716, Conjunto L, Bloco 2 - Asa Sul, Brasília - DF',
        orderCode: 'SAB-AS-01',
      });
    expect(c1.status).toBe(201);
    expect(c1.body.fixedDelivery.region).toBe('Asa Sul');
    expect(c1.body.fixedDelivery.geocoded).toBe(true);

    const c2 = await supertest(app.server)
      .post('/api/fixed-deliveries')
      .set('Cookie', t1.cookie)
      .send({
        recipientName: 'Sabin — Luziânia Centro',
        region: 'Luziânia (GO)',
        addressText: 'Praça da Matriz, 88, Edifício Tamboril - Centro, Luziânia - GO',
      });
    expect(c2.status).toBe(201);

    // Filtro por região
    const listAsaSul = await supertest(app.server)
      .get('/api/fixed-deliveries?region=Asa%20Sul')
      .set('Cookie', t1.cookie);
    expect(listAsaSul.status).toBe(200);
    expect(listAsaSul.body.total).toBe(1);
    expect(listAsaSul.body.totalAll).toBe(2);
    expect(listAsaSul.body.regions).toHaveLength(2);

    // Outro tenant não enxerga nem consegue editar/excluir
    const listT2 = await supertest(app.server)
      .get('/api/fixed-deliveries')
      .set('Cookie', t2.cookie);
    expect(listT2.status).toBe(200);
    expect(listT2.body.items).toHaveLength(0);

    const crossPatch = await supertest(app.server)
      .patch(`/api/fixed-deliveries/${c1.body.fixedDelivery.id}`)
      .set('Cookie', t2.cookie)
      .send({ recipientName: 'Invasão' });
    expect(crossPatch.status).toBe(404);

    // Atualização e exclusão pelo dono
    const patchRes = await supertest(app.server)
      .patch(`/api/fixed-deliveries/${c2.body.fixedDelivery.id}`)
      .set('Cookie', t1.cookie)
      .send({ notes: 'Conferir entrada lateral.' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.fixedDelivery.notes).toBe('Conferir entrada lateral.');

    const delRes = await supertest(app.server)
      .delete(`/api/fixed-deliveries/${c2.body.fixedDelivery.id}`)
      .set('Cookie', t1.cookie);
    expect(delRes.status).toBe(200);
    expect(delRes.body.action).toBe('DELETED');
  });

  it('cria múltiplas rotas reutilizando a mesma entrega fixa e permite incluir fixa em rota existente sem removê-la do catálogo', async () => {
    const t1 = await seedTenantWithManagerAndDriver('rotas');

    const fixed1 = await prisma.fixedDelivery.create({
      data: {
        tenantId: t1.tenant.id,
        recipientName: 'Sabin — Via Brasil',
        region: 'Asa Sul',
        addressText: 'SEPS 710/910, Conjunto D - Asa Sul, Brasília - DF',
        addressNormalized: 'seps 710/910, conjunto d - asa sul, brasilia - df',
        lat: -15.8168,
        lng: -47.9165,
        isStandard: true,
        active: true,
      },
    });

    const fixed2 = await prisma.fixedDelivery.create({
      data: {
        tenantId: t1.tenant.id,
        recipientName: 'Sabin — Medical Center',
        region: 'Asa Sul',
        addressText: 'SHLS 716, Edifício Medical Center - Asa Sul, Brasília - DF',
        addressNormalized: 'shls 716, edificio medical center - asa sul, brasilia - df',
        lat: -15.8271,
        lng: -47.9296,
        isStandard: true,
        active: true,
      },
    });

    // 1. Cria Rota A (Segunda) com fixed1
    const routeA = await supertest(app.server)
      .post('/api/routes')
      .set('Cookie', t1.cookie)
      .send({
        title: 'Rota Segunda',
        routeDate: '2026-12-14',
        driverId: t1.driver.id,
        deliveryIds: [],
        fixedDeliveryIds: [fixed1.id],
      });
    expect(routeA.status).toBe(201);
    expect(routeA.body.stops).toHaveLength(1);
    expect(routeA.body.stops[0].delivery.recipientName).toBe('Sabin — Via Brasil');
    expect(routeA.body.stops[0].delivery.lat).toBeCloseTo(-15.8168, 4);

    // 2. Adiciona fixed2 como parada na Rota A via POST /api/routes/:id/stops
    const addFixedStop = await supertest(app.server)
      .post(`/api/routes/${routeA.body.route.id}/stops`)
      .set('Cookie', t1.cookie)
      .send({ fixedDeliveryId: fixed2.id });
    expect(addFixedStop.status).toBe(201);
    expect(addFixedStop.body.stops).toHaveLength(2);

    // 3. Cria Rota B (Quarta) reutilizando a MESMA fixed1 — nunca bloqueia nem some!
    const routeB = await supertest(app.server)
      .post('/api/routes')
      .set('Cookie', t1.cookie)
      .send({
        title: 'Rota Quarta',
        routeDate: '2026-12-16',
        driverId: t1.driver.id,
        deliveryIds: [],
        fixedDeliveryIds: [fixed1.id, fixed2.id],
      });
    expect(routeB.status).toBe(201);
    expect(routeB.body.stops).toHaveLength(2);
    expect(routeB.body.stops[0].deliveryId).not.toBe(routeA.body.stops[0].deliveryId);

    // Catálogo fixo continua intacto com as 2 unidades
    const catalog = await supertest(app.server)
      .get('/api/fixed-deliveries')
      .set('Cookie', t1.cookie);
    expect(catalog.status).toBe(200);
    expect(catalog.body.totalAll).toBe(2);
  });
});
