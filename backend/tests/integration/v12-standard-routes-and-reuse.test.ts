import { execSync } from 'node:child_process';
import type { FastifyInstance } from 'fastify';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { sseHub } from '../../src/services/sseHub.js';
import { hashPassword } from '../../src/utils/password.js';

describe('v1.2 — Rotas Padrão, Reutilização de Rotas e Criação Simplificada sem Título Obrigatório', () => {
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
    sseHub.clearAll();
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
    sseHub.clearAll();
    await app.close();
    await prisma.$disconnect();
  });

  async function seedTenantWithManagerAndDriver(suffix = 'a') {
    const normalizedSuffix = suffix.toLowerCase();
    const pwdHash = await hashPassword('Senha@123');
    const tenant = await prisma.tenant.create({
      data: {
        name: `Empresa ${normalizedSuffix.toUpperCase()}`,
        status: 'ACTIVE',
        defaultOriginAddress: 'Av. Recanto das Emas, Quadra 201 - Brasília - DF',
        defaultOriginLat: -15.904,
        defaultOriginLng: -48.0738,
      },
    });

    const manager = await prisma.user.create({
      data: {
        tenantId: tenant.id,
        name: `Gestor ${normalizedSuffix.toUpperCase()}`,
        email: `gestor-v12-${normalizedSuffix}@teste.local`,
        passwordHash: pwdHash,
        role: 'MANAGER',
        active: true,
      },
    });

    const driver = await prisma.user.create({
      data: {
        tenantId: tenant.id,
        name: `Motorista ${normalizedSuffix.toUpperCase()}`,
        email: `motorista-v12-${normalizedSuffix}@teste.local`,
        passwordHash: pwdHash,
        role: 'DRIVER',
        vehicleInfo: 'Fiorino',
        active: true,
      },
    });

    const managerLogin = await request(app.server)
      .post('/api/auth/login')
      .set('X-Auth-Client', 'bearer')
      .send({ email: manager.email, password: 'Senha@123' })
      .expect(200);

    return {
      tenant,
      manager,
      driver,
      managerToken: managerLogin.body.token as string,
    };
  }

  it('permite criar rota selecionando entregas disponíveis sem informar título (gera título automático e herda ponto de saída padrão)', async () => {
    const { tenant, driver, managerToken } = await seedTenantWithManagerAndDriver('auto');

    const delivery = await prisma.delivery.create({
      data: {
        tenantId: tenant.id,
        recipientName: 'Sabin — Asa Sul',
        addressText: 'SHLS 716, Conjunto L, Bloco 2 - Asa Sul, Brasília - DF',
        addressNormalized: 'shls 716 conjunto l bloco 2 asa sul brasilia df',
        lat: -15.8261,
        lng: -47.9267,
        status: 'PENDING',
      },
    });

    const res = await request(app.server)
      .post('/api/routes')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        routeDate: '2026-12-03',
        driverId: driver.id,
        deliveryIds: [delivery.id],
        isStandard: true,
      })
      .expect(201);

    expect(res.body.route.title).toBe('Rota 03/12/2026');
    expect(res.body.route.originAddress).toBe('Av. Recanto das Emas, Quadra 201 - Brasília - DF');
    expect(res.body.route.isStandard).toBe(true);
    expect(res.body.stops).toHaveLength(1);
    expect(res.body.stops[0].delivery.recipientName).toBe('Sabin — Asa Sul');
  });

  it('marca e desmarca rota (inclusive concluída) como Rota Padrão, filtra por standardOnly e isola por tenant', async () => {
    const tenantA = await seedTenantWithManagerAndDriver('std-a');
    const tenantB = await seedTenantWithManagerAndDriver('std-b');

    const completedRoute = await prisma.route.create({
      data: {
        tenantId: tenantA.tenant.id,
        driverId: tenantA.driver.id,
        title: 'Circuito Sabin Manhã',
        routeDate: '2026-12-02',
        status: 'COMPLETED',
        originAddress: 'Av. Recanto das Emas, Quadra 201 - Brasília - DF',
        originLat: -15.904,
        originLng: -48.0738,
        returnToBase: false,
        isStandard: false,
      },
    });

    const regularRoute = await prisma.route.create({
      data: {
        tenantId: tenantA.tenant.id,
        driverId: tenantA.driver.id,
        title: 'Entrega Avulsa',
        routeDate: '2026-12-02',
        status: 'DRAFT',
        originAddress: 'Av. Recanto das Emas, Quadra 201 - Brasília - DF',
        returnToBase: false,
        isStandard: false,
      },
    });

    // Marca rota concluída como Rota Padrão
    const toggleOn = await request(app.server)
      .patch(`/api/routes/${completedRoute.id}/standard`)
      .set('Authorization', `Bearer ${tenantA.managerToken}`)
      .send({ isStandard: true })
      .expect(200);
    expect(toggleOn.body.route.isStandard).toBe(true);

    // Lista apenas Rotas Padrão
    const stdList = await request(app.server)
      .get('/api/routes?standardOnly=true')
      .set('Authorization', `Bearer ${tenantA.managerToken}`)
      .expect(200);
    expect(stdList.body.items).toHaveLength(1);
    expect(stdList.body.items[0].id).toBe(completedRoute.id);

    // Histórico também expõe isStandard=true
    const historyRes = await request(app.server)
      .get('/api/history/routes')
      .set('Authorization', `Bearer ${tenantA.managerToken}`)
      .expect(200);
    expect(historyRes.body.items[0].isStandard).toBe(true);

    // Outro tenant não pode alterar Rota Padrão do tenant A (RN-001)
    await request(app.server)
      .patch(`/api/routes/${completedRoute.id}/standard`)
      .set('Authorization', `Bearer ${tenantB.managerToken}`)
      .send({ isStandard: false })
      .expect(404);

    // Desmarca Rota Padrão
    const toggleOff = await request(app.server)
      .patch(`/api/routes/${completedRoute.id}/standard`)
      .set('Authorization', `Bearer ${tenantA.managerToken}`)
      .send({ isStandard: false })
      .expect(200);
    expect(toggleOff.body.route.isStandard).toBe(false);
    expect(regularRoute.isStandard).toBe(false);
  });

  it('reutiliza rota padrão/concluída clonando paradas selecionadas como novas entregas PENDING sem corromper o histórico e combina com entregas disponíveis', async () => {
    const tenantA = await seedTenantWithManagerAndDriver('reuse-a');
    const tenantB = await seedTenantWithManagerAndDriver('reuse-b');

    const sourceRoute = await prisma.route.create({
      data: {
        tenantId: tenantA.tenant.id,
        driverId: tenantA.driver.id,
        title: 'Rota Sabin Padrão 2 Paradas',
        routeDate: '2026-12-01',
        status: 'COMPLETED',
        originAddress: 'Base Especial Taguatinga - DF',
        originLat: -15.835,
        originLng: -48.056,
        returnToBase: true,
        isStandard: true,
        notes: 'Retirar malote térmico na bancada 1.',
      },
    });

    const del1 = await prisma.delivery.create({
      data: {
        tenantId: tenantA.tenant.id,
        recipientName: 'Sabin — Águas Claras',
        recipientPhone: '(61) 3329-8001',
        addressText: 'Av. das Araucárias, Lote 1835 - Águas Claras, Brasília - DF',
        addressNormalized: 'av das araucarias lote 1835 aguas claras brasilia df',
        lat: -15.8371,
        lng: -48.0273,
        isStandard: true,
        productNotes: 'Malote térmico lacrado',
        status: 'COMPLETED',
      },
    });

    const del2 = await prisma.delivery.create({
      data: {
        tenantId: tenantA.tenant.id,
        recipientName: 'Sabin — Sudoeste',
        addressText: 'CLSW 105, Bloco B - Sudoeste, Brasília - DF',
        addressNormalized: 'clsw 105 bloco b sudoeste brasilia df',
        lat: -15.7985,
        lng: -47.9242,
        status: 'COMPLETED',
      },
    });

    const stop1 = await prisma.routeStop.create({
      data: {
        tenantId: tenantA.tenant.id,
        routeId: sourceRoute.id,
        deliveryId: del1.id,
        sequenceOrder: 1,
        status: 'COMPLETED',
        completedByDriverId: tenantA.driver.id,
        receiverName: 'Recepção Maria',
      },
    });

    await prisma.routeStop.create({
      data: {
        tenantId: tenantA.tenant.id,
        routeId: sourceRoute.id,
        deliveryId: del2.id,
        sequenceOrder: 2,
        status: 'COMPLETED',
        completedByDriverId: tenantA.driver.id,
      },
    });

    const extraAvailableDelivery = await prisma.delivery.create({
      data: {
        tenantId: tenantA.tenant.id,
        recipientName: 'Sabin — Lago Norte (Extra)',
        addressText: 'SHIN CA 4 - Lago Norte, Brasília - DF',
        addressNormalized: 'shin ca 4 lago norte brasilia df',
        lat: -15.721,
        lng: -47.8842,
        status: 'PENDING',
      },
    });

    // Reutiliza apenas stop1 da rota padrão + 1 entrega avulsa, omitindo título/origem/returnToBase/notes para validar herança
    const reusedRes = await request(app.server)
      .post('/api/routes')
      .set('Authorization', `Bearer ${tenantA.managerToken}`)
      .send({
        routeDate: '2026-12-03',
        driverId: tenantA.driver.id,
        sourceRouteId: sourceRoute.id,
        sourceStopIds: [stop1.id],
        deliveryIds: [extraAvailableDelivery.id],
      })
      .expect(201);

    expect(reusedRes.body.route.title).toBe('Rota Sabin Padrão 2 Paradas');
    expect(reusedRes.body.route.originAddress).toBe('Base Especial Taguatinga - DF');
    expect(reusedRes.body.route.originLat).toBe(-15.835);
    expect(reusedRes.body.route.returnToBase).toBe(true);
    expect(reusedRes.body.route.notes).toBe('Retirar malote térmico na bancada 1.');
    expect(reusedRes.body.stops).toHaveLength(2);

    // Parada 1 foi clonada como nova entrega PENDING preservando coordenadas e dados
    expect(reusedRes.body.stops[0].delivery.id).not.toBe(del1.id);
    expect(reusedRes.body.stops[0].delivery.recipientName).toBe('Sabin — Águas Claras');
    expect(reusedRes.body.stops[0].delivery.lat).toBe(-15.8371);
    expect(reusedRes.body.stops[0].delivery.isStandard).toBe(true);
    expect(reusedRes.body.stops[0].delivery.productNotes).toBe('Malote térmico lacrado');
    expect(reusedRes.body.stops[0].delivery.status).toBe('PENDING');

    // Parada 2 é a entrega avulsa vinculada normalmente
    expect(reusedRes.body.stops[1].delivery.id).toBe(extraAvailableDelivery.id);

    // Histórico original permanece 100% intacto
    const origDel1 = await prisma.delivery.findUnique({ where: { id: del1.id } });
    expect(origDel1?.status).toBe('COMPLETED');
    expect(origDel1?.currentRouteId).toBeNull();

    // Outro tenant não pode reutilizar rota do tenant A
    await request(app.server)
      .post('/api/routes')
      .set('Authorization', `Bearer ${tenantB.managerToken}`)
      .send({
        routeDate: '2026-12-03',
        driverId: tenantB.driver.id,
        sourceRouteId: sourceRoute.id,
      })
      .expect(404);
  });
});
