import { execSync } from 'node:child_process';
import http from 'node:http';
import type { FastifyInstance } from 'fastify';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { sseHub } from '../../src/services/sseHub.js';
import { normalizeAddress } from '../../src/utils/normalizeAddress.js';
import { hashPassword } from '../../src/utils/password.js';

describe('Pacote 7 (Integration) — Painel do Dia em Tempo Real (SSE) e Histórico Operacional (RF-017, RF-018, RNF-003)', () => {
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

  async function seedData() {
    const pwd = await hashPassword('Senha@123');

    const superAdmin = await prisma.user.create({
      data: {
        name: 'Super Admin',
        email: 'admin@p7.local',
        passwordHash: pwd,
        role: 'SUPER_ADMIN',
        active: true,
      },
    });

    const tenantA = await prisma.tenant.create({
      data: {
        name: 'Messias Entregas',
        status: 'ACTIVE',
        defaultOriginAddress: 'Av. Paulista, 1000 - São Paulo - SP',
      },
    });

    const tenantB = await prisma.tenant.create({
      data: {
        name: 'Transportadora Beta',
        status: 'ACTIVE',
        defaultOriginAddress: 'Av. Brasil, 500 - São Paulo - SP',
      },
    });

    const managerA = await prisma.user.create({
      data: {
        tenantId: tenantA.id,
        name: 'Messias Gestor',
        email: 'messias@p7.local',
        passwordHash: pwd,
        role: 'MANAGER',
        active: true,
      },
    });

    const managerB = await prisma.user.create({
      data: {
        tenantId: tenantB.id,
        name: 'Gestor Beta',
        email: 'beta@p7.local',
        passwordHash: pwd,
        role: 'MANAGER',
        active: true,
      },
    });

    const driverCarlos = await prisma.user.create({
      data: {
        tenantId: tenantA.id,
        name: 'Carlos Henrique',
        email: 'carlos@p7.local',
        passwordHash: pwd,
        role: 'DRIVER',
        vehicleInfo: 'Fiorino',
        active: true,
      },
    });

    const driverJoaoInactive = await prisma.user.create({
      data: {
        tenantId: tenantA.id,
        name: 'João Antigo',
        email: 'joao@p7.local',
        passwordHash: pwd,
        role: 'DRIVER',
        vehicleInfo: 'Moto',
        active: false,
      },
    });

    const driverBeta = await prisma.user.create({
      data: {
        tenantId: tenantB.id,
        name: 'Motorista Beta',
        email: 'driver.beta@p7.local',
        passwordHash: pwd,
        role: 'DRIVER',
        active: true,
      },
    });

    // Entregas de hoje (2026-11-30) em Tenant A
    const d1 = await prisma.delivery.create({
      data: {
        tenantId: tenantA.id,
        recipientName: 'Padaria Sol',
        addressText: 'Rua Augusta, 100 - SP',
        addressNormalized: normalizeAddress('Rua Augusta, 100 - SP'),
        orderCode: 'PED-701',
        status: 'COMPLETED',
      },
    });

    const d2 = await prisma.delivery.create({
      data: {
        tenantId: tenantA.id,
        recipientName: 'Mercado Lua',
        addressText: 'Rua Bela Cintra, 200 - SP',
        addressNormalized: normalizeAddress('Rua Bela Cintra, 200 - SP'),
        orderCode: 'PED-702',
        status: 'IN_ROUTE',
      },
    });

    const d3 = await prisma.delivery.create({
      data: {
        tenantId: tenantA.id,
        recipientName: 'Farmácia Estrela',
        addressText: 'Alameda Santos, 300 - SP',
        addressNormalized: normalizeAddress('Alameda Santos, 300 - SP'),
        orderCode: 'PED-703',
        status: 'FAILED',
      },
    });

    // Entrega de rota histórica (2026-11-28) do motorista desativado João
    const dHist1 = await prisma.delivery.create({
      data: {
        tenantId: tenantA.id,
        recipientName: 'Cliente Histórico Concluído',
        addressText: 'Av. Rebouças, 900 - SP',
        addressNormalized: normalizeAddress('Av. Rebouças, 900 - SP'),
        orderCode: 'PED-601',
        status: 'COMPLETED',
      },
    });

    const dHist2 = await prisma.delivery.create({
      data: {
        tenantId: tenantA.id,
        recipientName: 'Cliente Histórico Falha',
        addressText: 'Rua Haddock Lobo, 400 - SP',
        addressNormalized: normalizeAddress('Rua Haddock Lobo, 400 - SP'),
        orderCode: 'PED-602',
        status: 'FAILED',
        currentRouteId: null, // livre para reagendamento (RN-013)
      },
    });

    // Entrega de Tenant B (para validar isolamento)
    const dBeta = await prisma.delivery.create({
      data: {
        tenantId: tenantB.id,
        recipientName: 'Cliente Beta',
        addressText: 'Av. Brasil, 999 - SP',
        addressNormalized: normalizeAddress('Av. Brasil, 999 - SP'),
        status: 'IN_ROUTE',
      },
    });

    // Rota em andamento hoje (Carlos - Tenant A)
    const routeToday = await prisma.route.create({
      data: {
        tenantId: tenantA.id,
        driverId: driverCarlos.id,
        title: 'Turno Manhã — Centro',
        routeDate: '2026-11-30',
        status: 'IN_PROGRESS',
        originAddress: 'Av. Paulista, 1000 - São Paulo - SP',
        publishedAt: new Date('2026-11-30T08:00:00Z'),
        startedAt: new Date('2026-11-30T08:30:00Z'),
      },
    });

    // Rascunho hoje (não deve entrar nas métricas de execução)
    await prisma.route.create({
      data: {
        tenantId: tenantA.id,
        driverId: driverCarlos.id,
        title: 'Rascunho Tarde',
        routeDate: '2026-11-30',
        status: 'DRAFT',
        originAddress: 'Av. Paulista, 1000 - São Paulo - SP',
      },
    });

    // Rota encerrada histórica (2026-11-28 — João inativo)
    const routeHistory = await prisma.route.create({
      data: {
        tenantId: tenantA.id,
        driverId: driverJoaoInactive.id,
        title: 'Rota Encerrada Sábado',
        routeDate: '2026-11-28',
        status: 'COMPLETED',
        originAddress: 'Av. Paulista, 1000 - São Paulo - SP',
        startedAt: new Date('2026-11-28T09:00:00Z'),
        completedAt: new Date('2026-11-28T12:30:00Z'),
      },
    });

    // Rota no Tenant B hoje (não deve vazar)
    const routeBeta = await prisma.route.create({
      data: {
        tenantId: tenantB.id,
        driverId: driverBeta.id,
        title: 'Rota Beta',
        routeDate: '2026-11-30',
        status: 'COMPLETED',
        originAddress: 'Av. Brasil, 500 - São Paulo - SP',
        completedAt: new Date('2026-11-30T11:00:00Z'),
      },
    });

    await prisma.delivery.updateMany({
      where: { id: { in: [d1.id, d2.id, d3.id] } },
      data: { currentRouteId: routeToday.id },
    });

    await prisma.routeStop.create({
      data: {
        tenantId: tenantA.id,
        routeId: routeToday.id,
        deliveryId: d1.id,
        sequenceOrder: 1,
        status: 'COMPLETED',
        completedByDriverId: driverCarlos.id,
        executedAt: new Date('2026-11-30T09:15:00Z'),
        receiverName: 'Dona Maria',
      },
    });

    const pendingStopToday = await prisma.routeStop.create({
      data: {
        tenantId: tenantA.id,
        routeId: routeToday.id,
        deliveryId: d2.id,
        sequenceOrder: 2,
        status: 'PENDING',
      },
    });

    await prisma.routeStop.create({
      data: {
        tenantId: tenantA.id,
        routeId: routeToday.id,
        deliveryId: d3.id,
        sequenceOrder: 3,
        status: 'FAILED',
        executedAt: new Date('2026-11-30T09:40:00Z'),
        failureReason: 'RECIPIENT_ABSENT',
        executionNotes: 'Ninguém atendeu na campainha',
      },
    });

    const histStop1 = await prisma.routeStop.create({
      data: {
        tenantId: tenantA.id,
        routeId: routeHistory.id,
        deliveryId: dHist1.id,
        sequenceOrder: 1,
        status: 'COMPLETED',
        completedByDriverId: driverJoaoInactive.id,
        executedAt: new Date('2026-11-28T10:15:00Z'),
        receiverName: 'Portaria',
      },
    });

    await prisma.routeStop.create({
      data: {
        tenantId: tenantA.id,
        routeId: routeHistory.id,
        deliveryId: dHist2.id,
        sequenceOrder: 2,
        status: 'FAILED',
        executedAt: new Date('2026-11-28T11:20:00Z'),
        failureReason: 'ESTABLISHMENT_CLOSED',
        executionNotes: 'Loja fechada aos sábados',
      },
    });

    await prisma.deliveryStatusLog.create({
      data: {
        tenantId: tenantA.id,
        deliveryId: dHist1.id,
        routeId: routeHistory.id,
        routeStopId: histStop1.id,
        changedByUserId: driverJoaoInactive.id,
        previousStatus: 'PENDING',
        newStatus: 'COMPLETED',
        notes: 'Entregue na portaria principal',
      },
    });

    await prisma.routeStop.create({
      data: {
        tenantId: tenantB.id,
        routeId: routeBeta.id,
        deliveryId: dBeta.id,
        sequenceOrder: 1,
        status: 'COMPLETED',
        completedByDriverId: driverBeta.id,
      },
    });

    return {
      superAdmin,
      tenantA,
      tenantB,
      managerA,
      managerB,
      driverCarlos,
      driverJoaoInactive,
      driverBeta,
      routeToday,
      routeHistory,
      routeBeta,
      pendingStopToday,
      dHist2,
    };
  }

  async function loginAs(email: string) {
    const res = await request(app.server)
      .post('/api/auth/login')
      .send({ email, password: 'Senha@123' });
    expect(res.status).toBe(200);
    return res.headers['set-cookie'];
  }

  it('RF-017 / RNF-003: agrega corretamente painel do dia por motorista, fornece drill-down e respeita isolamento multi-tenant', async () => {
    const { driverCarlos, routeToday } = await seedData();
    const managerACookie = await loginAs('messias@p7.local');
    const driverCookie = await loginAs('carlos@p7.local');

    // RBAC: motorista não acessa painel gerencial
    const forbidden = await request(app.server)
      .get('/api/dashboard/today?date=2026-11-30')
      .set('Cookie', driverCookie);
    expect(forbidden.status).toBe(403);

    const t0 = performance.now();
    const res = await request(app.server)
      .get('/api/dashboard/today?date=2026-11-30')
      .set('Cookie', managerACookie);
    const elapsedMs = performance.now() - t0;

    expect(res.status).toBe(200);
    expect(elapsedMs).toBeLessThan(300);

    // Totais consolidados da Empresa A (sem vazar Tenant B nem contar DRAFT)
    expect(res.body.date).toBe('2026-11-30');
    expect(res.body.totals).toMatchObject({
      routesCount: 1,
      inProgressRoutesCount: 1,
      draftRoutesCount: 1,
      totalDeliveries: 3,
      completed: 1,
      pending: 1,
      failed: 1,
      completionRate: 33,
    });

    // Visão por motorista
    expect(res.body.byDriver).toHaveLength(1);
    expect(res.body.byDriver[0]).toMatchObject({
      driverId: driverCarlos.id,
      driverName: 'Carlos Henrique',
      total: 3,
      completed: 1,
      pending: 1,
      failed: 1,
    });

    // Drill-down de paradas
    expect(res.body.activeRoutes).toHaveLength(1);
    expect(res.body.activeRoutes[0].id).toBe(routeToday.id);
    expect(res.body.activeRoutes[0].stops).toHaveLength(3);
    expect(res.body.activeRoutes[0].stops[0].receiverName).toBe('Dona Maria');
    expect(res.body.activeRoutes[0].stops[2].failureReason).toBe('RECIPIENT_ABSENT');
  });

  it('RF-018 / RN-003 / RN-013: filtra histórico por período/motorista (incluindo inativo), exibe logs e identifica FAILED reagendável', async () => {
    const { driverJoaoInactive, routeHistory, routeToday, routeBeta, dHist2 } = await seedData();
    const managerACookie = await loginAs('messias@p7.local');

    // Lista histórico filtrado por período + motorista inativo
    const listRes = await request(app.server)
      .get(`/api/history/routes?dateFrom=2026-11-25&dateTo=2026-11-29&driverId=${driverJoaoInactive.id}`)
      .set('Cookie', managerACookie);

    expect(listRes.status).toBe(200);
    expect(listRes.body.items).toHaveLength(1);
    expect(listRes.body.items[0]).toMatchObject({
      id: routeHistory.id,
      title: 'Rota Encerrada Sábado',
      routeDate: '2026-11-28',
      reschedulableFailedCount: 1,
    });
    expect(listRes.body.items[0].counts).toMatchObject({
      total: 2,
      completed: 1,
      failed: 1,
      pending: 0,
    });
    // Lista de motoristas para filtro inclui o motorista desativado (RN-003)
    expect(
      listRes.body.drivers.some(
        (d: { id: string; active: boolean }) => d.id === driverJoaoInactive.id && d.active === false
      )
    ).toBe(true);

    // Detalhe da rota encerrada com paradas, canBeScheduled e logs
    const detailRes = await request(app.server)
      .get(`/api/history/routes/${routeHistory.id}`)
      .set('Cookie', managerACookie);

    expect(detailRes.status).toBe(200);
    expect(detailRes.body.stops).toHaveLength(2);
    const failedStop = detailRes.body.stops.find(
      (s: { delivery: { id: string } }) => s.delivery.id === dHist2.id
    );
    expect(failedStop.failureReason).toBe('ESTABLISHMENT_CLOSED');
    expect(failedStop.delivery.canBeScheduled).toBe(true);
    expect(detailRes.body.logs).toHaveLength(1);
    expect(detailRes.body.logs[0].newStatus).toBe('COMPLETED');

    // Bloqueia rota ainda em andamento no endpoint de histórico e rota de outro tenant (404)
    expect(
      (await request(app.server).get(`/api/history/routes/${routeToday.id}`).set('Cookie', managerACookie))
        .status
    ).toBe(404);
    expect(
      (await request(app.server).get(`/api/history/routes/${routeBeta.id}`).set('Cookie', managerACookie))
        .status
    ).toBe(404);
  });

  it('TRD §5.2 / RN-001: isola eventos SSE por tenantId e driverId e entrega stop.updated em tempo real via /api/events/stream', async () => {
    const { tenantA, tenantB, managerA, managerB, driverCarlos, routeToday, pendingStopToday } =
      await seedData();

    // 1. Teste de escopo no sseHub (isolamento por tenant e por motorista)
    const receivedByManagerA: string[] = [];
    const receivedByManagerB: string[] = [];
    const receivedByCarlos: string[] = [];
    const receivedByOtherDriverA: string[] = [];

    sseHub.register({
      tenantId: tenantA.id,
      userId: managerA.id,
      role: 'MANAGER',
      send: (evt) => receivedByManagerA.push(evt),
      close: () => {},
    });
    sseHub.register({
      tenantId: tenantB.id,
      userId: managerB.id,
      role: 'MANAGER',
      send: (evt) => receivedByManagerB.push(evt),
      close: () => {},
    });
    sseHub.register({
      tenantId: tenantA.id,
      userId: driverCarlos.id,
      role: 'DRIVER',
      send: (evt) => receivedByCarlos.push(evt),
      close: () => {},
    });
    sseHub.register({
      tenantId: tenantA.id,
      userId: 'outro-driver-tenant-a',
      role: 'DRIVER',
      send: (evt) => receivedByOtherDriverA.push(evt),
      close: () => {},
    });

    sseHub.publish(tenantA.id, 'stop.updated', {
      routeId: routeToday.id,
      stopId: pendingStopToday.id,
      deliveryId: 'del-x',
      status: 'COMPLETED',
      driverId: driverCarlos.id,
      timestamp: new Date().toISOString(),
    });

    expect(receivedByManagerA).toEqual(['stop.updated']);
    expect(receivedByCarlos).toEqual(['stop.updated']);
    expect(receivedByOtherDriverA).toEqual([]);
    expect(receivedByManagerB).toEqual([]);

    // 2. Validação de autenticação e RBAC no endpoint HTTP /api/events/stream
    const unauthStream = await request(app.server).get('/api/events/stream');
    expect(unauthStream.status).toBe(401);

    const adminCookie = await loginAs('admin@p7.local');
    const adminStream = await request(app.server)
      .get('/api/events/stream')
      .set('Cookie', adminCookie);
    expect(adminStream.status).toBe(403);

    // 3. Stream HTTP SSE ponta a ponta recebendo evento real disparado pelo motorista
    const managerACookie = await loginAs('messias@p7.local');
    const driverCookie = await loginAs('carlos@p7.local');

    const extractCookiePair = (raw: string | string[]) => {
      const first = Array.isArray(raw) ? raw[0] : raw;
      return first.split(';')[0];
    };

    const managerCookiePair = extractCookiePair(managerACookie);
    const driverCookiePair = extractCookiePair(driverCookie);

    const sseApp = buildApp();
    await sseApp.ready();
    const address = await sseApp.listen({ port: 0, host: '127.0.0.1' });
    const parsedUrl = new URL(address);

    try {
      const sseOutput = await new Promise<string>((resolve, reject) => {
        let buffer = '';
        let triggeredAction = false;

        const req = http.request(
          {
            hostname: parsedUrl.hostname,
            port: Number(parsedUrl.port),
            path: '/api/events/stream',
            method: 'GET',
            headers: { Cookie: managerCookiePair },
          },
          (res) => {
            if (res.statusCode !== 200) {
              reject(new Error(`Expected 200 from SSE stream, got ${res.statusCode}`));
              return;
            }
            expect(res.headers['content-type']).toContain('text/event-stream');

            res.setEncoding('utf8');
            res.on('data', (chunk: string) => {
              buffer += chunk;

              if (!triggeredAction && buffer.includes('event: connected')) {
                triggeredAction = true;
                void sseApp
                  .inject({
                    method: 'POST',
                    url: `/api/driver/routes/${routeToday.id}/stops/${pendingStopToday.id}/complete`,
                    headers: {
                      cookie: driverCookiePair,
                      'content-type': 'application/json',
                    },
                    payload: { receiverName: 'Recepção SSE' },
                  })
                  .then((injectRes) => {
                    if (injectRes.statusCode !== 200) {
                      req.destroy();
                      reject(
                        new Error(
                          `Expected 200 from completeStop, got ${injectRes.statusCode}: ${injectRes.body}`
                        )
                      );
                    }
                  })
                  .catch((err) => {
                    req.destroy();
                    reject(err);
                  });
              }

              if (buffer.includes('event: stop.updated')) {
                req.destroy();
                resolve(buffer);
              }
            });
          }
        );

        req.on('error', (err) => {
          if (buffer.includes('event: stop.updated')) {
            resolve(buffer);
          } else {
            reject(err);
          }
        });

        req.end();
      });

      expect(sseOutput).toContain('event: connected');
      expect(sseOutput).toContain('event: stop.updated');
      expect(sseOutput).toContain(pendingStopToday.id);
    } finally {
      sseHub.clearAll();
      await sseApp.close();
    }
  });
});
