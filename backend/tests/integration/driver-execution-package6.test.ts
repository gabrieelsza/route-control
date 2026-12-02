import { execSync } from 'node:child_process';
import type { FastifyInstance } from 'fastify';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { normalizeAddress } from '../../src/utils/normalizeAddress.js';
import { hashPassword } from '../../src/utils/password.js';

describe('Pacote 6 (Integration) — Interface Mobile do Motorista e Execução em Campo (RF-012..RF-016, RN-012..RN-016)', () => {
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

  async function seedScenario() {
    const pwd = await hashPassword('Driver@123');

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
        name: 'Empresa Vizinha',
        status: 'ACTIVE',
        defaultOriginAddress: 'Av. Brasil, 200 - São Paulo - SP',
      },
    });

    const driverCarlos = await prisma.user.create({
      data: {
        tenantId: tenantA.id,
        name: 'Carlos Motorista',
        email: 'carlos@p6.local',
        passwordHash: pwd,
        role: 'DRIVER',
        vehicleInfo: 'Fiorino',
        active: true,
      },
    });

    const driverJoao = await prisma.user.create({
      data: {
        tenantId: tenantA.id,
        name: 'João Motorista',
        email: 'joao@p6.local',
        passwordHash: pwd,
        role: 'DRIVER',
        vehicleInfo: 'Moto',
        active: true,
      },
    });

    const driverBeta = await prisma.user.create({
      data: {
        tenantId: tenantB.id,
        name: 'Motorista Beta',
        email: 'beta@p6.local',
        passwordHash: pwd,
        role: 'DRIVER',
        active: true,
      },
    });

    const d1 = await prisma.delivery.create({
      data: {
        tenantId: tenantA.id,
        recipientName: 'Padaria Central',
        recipientPhone: '(11) 99999-1111',
        addressText: 'Rua Augusta, 500 - São Paulo - SP',
        addressNormalized: normalizeAddress('Rua Augusta, 500 - São Paulo - SP'),
        lat: -23.5535,
        lng: -46.6522,
        orderCode: 'PED-101',
        notes: 'Entregar na porta dos fundos',
        status: 'IN_ROUTE',
      },
    });

    const d2 = await prisma.delivery.create({
      data: {
        tenantId: tenantA.id,
        recipientName: 'Farmácia Vida',
        recipientPhone: '(11) 99999-2222',
        addressText: 'Rua da Consolação, 1200 - São Paulo - SP',
        addressNormalized: normalizeAddress('Rua da Consolação, 1200 - São Paulo - SP'),
        lat: -23.5562,
        lng: -46.6621,
        orderCode: 'PED-102',
        status: 'IN_ROUTE',
      },
    });

    const d3 = await prisma.delivery.create({
      data: {
        tenantId: tenantA.id,
        recipientName: 'Mercado Sol',
        addressText: 'Alameda Santos, 900 - São Paulo - SP',
        addressNormalized: normalizeAddress('Alameda Santos, 900 - São Paulo - SP'),
        lat: -23.5671,
        lng: -46.654,
        orderCode: 'PED-103',
        status: 'IN_ROUTE',
      },
    });

    const routeMorning = await prisma.route.create({
      data: {
        tenantId: tenantA.id,
        driverId: driverCarlos.id,
        title: 'Turno Manhã — Centro',
        routeDate: '2026-11-30',
        status: 'PUBLISHED',
        originAddress: 'Av. Paulista, 1000 - São Paulo - SP',
        originLat: -23.5649,
        originLng: -46.652,
        returnToBase: false,
        estimatedDistanceMeters: 8400,
        estimatedDurationSeconds: 1500,
        publishedAt: new Date(),
      },
    });

    const routeAfternoon = await prisma.route.create({
      data: {
        tenantId: tenantA.id,
        driverId: driverCarlos.id,
        title: 'Turno Tarde — Zona Sul',
        routeDate: '2026-11-30',
        status: 'PUBLISHED',
        originAddress: 'Av. Paulista, 1000 - São Paulo - SP',
        returnToBase: true,
        publishedAt: new Date(),
      },
    });

    const routeDraft = await prisma.route.create({
      data: {
        tenantId: tenantA.id,
        driverId: driverCarlos.id,
        title: 'Rascunho Invisível',
        routeDate: '2026-11-30',
        status: 'DRAFT',
        originAddress: 'Av. Paulista, 1000 - São Paulo - SP',
      },
    });

    const routeJoao = await prisma.route.create({
      data: {
        tenantId: tenantA.id,
        driverId: driverJoao.id,
        title: 'Rota do João',
        routeDate: '2026-11-30',
        status: 'PUBLISHED',
        originAddress: 'Av. Paulista, 1000 - São Paulo - SP',
      },
    });

    await prisma.delivery.updateMany({
      where: { id: { in: [d1.id, d2.id, d3.id] } },
      data: { currentRouteId: routeMorning.id },
    });

    const stop1 = await prisma.routeStop.create({
      data: {
        tenantId: tenantA.id,
        routeId: routeMorning.id,
        deliveryId: d1.id,
        sequenceOrder: 1,
        status: 'PENDING',
      },
    });

    const stop2 = await prisma.routeStop.create({
      data: {
        tenantId: tenantA.id,
        routeId: routeMorning.id,
        deliveryId: d2.id,
        sequenceOrder: 2,
        status: 'PENDING',
      },
    });

    const stop3 = await prisma.routeStop.create({
      data: {
        tenantId: tenantA.id,
        routeId: routeMorning.id,
        deliveryId: d3.id,
        sequenceOrder: 3,
        status: 'PENDING',
      },
    });

    return {
      tenantA,
      driverCarlos,
      driverJoao,
      driverBeta,
      routeMorning,
      routeAfternoon,
      routeDraft,
      routeJoao,
      d1,
      d2,
      d3,
      stop1,
      stop2,
      stop3,
    };
  }

  async function loginAs(email: string) {
    const res = await request(app.server)
      .post('/api/auth/login')
      .send({ email, password: 'Driver@123' });
    expect(res.status).toBe(200);
    return res.headers['set-cookie'];
  }

  it('deve listar múltiplas rotas do mesmo dia e isolar rascunhos e outros motoristas/tenants (RF-012, RN-001, RN-009, RN-010)', async () => {
    const { routeMorning, routeAfternoon, routeDraft, routeJoao } = await seedScenario();
    const carlosCookie = await loginAs('carlos@p6.local');
    const betaCookie = await loginAs('beta@p6.local');

    const listRes = await request(app.server).get('/api/driver/routes').set('Cookie', carlosCookie);
    expect(listRes.status).toBe(200);
    expect(listRes.body.items).toHaveLength(2);
    const ids = listRes.body.items.map((r: { id: string }) => r.id);
    expect(ids).toContain(routeMorning.id);
    expect(ids).toContain(routeAfternoon.id);

    // Detalhe retorna dados completos das paradas
    const detailRes = await request(app.server)
      .get(`/api/driver/routes/${routeMorning.id}`)
      .set('Cookie', carlosCookie);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.stops).toHaveLength(3);
    expect(detailRes.body.stops[0].delivery.recipientPhone).toBe('(11) 99999-1111');
    expect(detailRes.body.stops[0].delivery.notes).toBe('Entregar na porta dos fundos');

    // Bloqueia rascunho próprio, rota de outro motorista e cross-tenant
    expect(
      (await request(app.server).get(`/api/driver/routes/${routeDraft.id}`).set('Cookie', carlosCookie))
        .status
    ).toBe(404);
    expect(
      (await request(app.server).get(`/api/driver/routes/${routeJoao.id}`).set('Cookie', carlosCookie))
        .status
    ).toBe(404);
    expect(
      (await request(app.server).get(`/api/driver/routes/${routeMorning.id}`).set('Cookie', betaCookie))
        .status
    ).toBe(404);
  });

  it('deve iniciar rota, confirmar fora de ordem e exigir início prévio antes de executar (RF-013, RF-014, RN-012, RN-014)', async () => {
    const { routeMorning, stop1, stop2, d2, driverCarlos } = await seedScenario();
    const carlosCookie = await loginAs('carlos@p6.local');

    // Antes de iniciar, confirmar parada falha com 409 ROUTE_NOT_STARTED
    const beforeStartRes = await request(app.server)
      .post(`/api/driver/routes/${routeMorning.id}/stops/${stop2.id}/complete`)
      .set('Cookie', carlosCookie)
      .send({});
    expect(beforeStartRes.status).toBe(409);
    expect(beforeStartRes.body.error.code).toBe('ROUTE_NOT_STARTED');

    // Iniciar rota: PUBLISHED -> IN_PROGRESS com startedAt
    const startRes = await request(app.server)
      .post(`/api/driver/routes/${routeMorning.id}/start`)
      .set('Cookie', carlosCookie);
    expect(startRes.status).toBe(200);
    expect(startRes.body.route.status).toBe('IN_PROGRESS');
    expect(startRes.body.route.startedAt).toBeTruthy();

    // Confirmar parada #2 antes da #1 (fora de ordem - RN-012) com recebedor e observação opcionais
    const complete2Res = await request(app.server)
      .post(`/api/driver/routes/${routeMorning.id}/stops/${stop2.id}/complete`)
      .set('Cookie', carlosCookie)
      .send({ receiverName: 'Ana (balcão)', executionNotes: 'Recebido com conferência' });
    expect(complete2Res.status).toBe(200);
    expect(complete2Res.body.route.counts.completed).toBe(1);
    expect(complete2Res.body.route.counts.pending).toBe(2);
    expect(complete2Res.body.allStopsResolved).toBe(false);

    const updatedStop2 = complete2Res.body.stops.find((s: { id: string }) => s.id === stop2.id);
    expect(updatedStop2.status).toBe('COMPLETED');
    expect(updatedStop2.completedByDriverId).toBe(driverCarlos.id);
    expect(updatedStop2.receiverName).toBe('Ana (balcão)');
    expect(updatedStop2.executedAt).toBeTruthy();

    // Confirmar parada #1 sem campos opcionais (1 toque - RN-014)
    const complete1Res = await request(app.server)
      .post(`/api/driver/routes/${routeMorning.id}/stops/${stop1.id}/complete`)
      .set('Cookie', carlosCookie)
      .send({});
    expect(complete1Res.status).toBe(200);
    expect(complete1Res.body.route.counts.completed).toBe(2);

    // Verifica persistência na entrega e log de auditoria
    const persistedDelivery = await prisma.delivery.findUnique({ where: { id: d2.id } });
    expect(persistedDelivery?.status).toBe('COMPLETED');
    const logs = await prisma.deliveryStatusLog.findMany({ where: { deliveryId: d2.id } });
    expect(logs).toHaveLength(1);
    expect(logs[0].previousStatus).toBe('PENDING');
    expect(logs[0].newStatus).toBe('COMPLETED');
  });

  it('deve exigir motivo padronizado em ocorrência, observação obrigatória em OTHER e permitir nova tentativa em rota ativa (RF-015, RN-013, RN-014)', async () => {
    const { routeMorning, stop1, stop2, d1, d2 } = await seedScenario();
    const carlosCookie = await loginAs('carlos@p6.local');

    await request(app.server)
      .post(`/api/driver/routes/${routeMorning.id}/start`)
      .set('Cookie', carlosCookie);

    // Sem motivo -> 400
    const missingReason = await request(app.server)
      .post(`/api/driver/routes/${routeMorning.id}/stops/${stop1.id}/fail`)
      .set('Cookie', carlosCookie)
      .send({});
    expect(missingReason.status).toBe(400);

    // Motivo OTHER sem observação -> 400
    const otherWithoutNotes = await request(app.server)
      .post(`/api/driver/routes/${routeMorning.id}/stops/${stop1.id}/fail`)
      .set('Cookie', carlosCookie)
      .send({ failureReason: 'OTHER', executionNotes: '  ' });
    expect(otherWithoutNotes.status).toBe(400);

    // Motivo OTHER com observação válida -> 200
    const otherValid = await request(app.server)
      .post(`/api/driver/routes/${routeMorning.id}/stops/${stop1.id}/fail`)
      .set('Cookie', carlosCookie)
      .send({ failureReason: 'OTHER', executionNotes: 'Rua bloqueada por obra municipal' });
    expect(otherValid.status).toBe(200);
    const failedStop1 = otherValid.body.stops.find((s: { id: string }) => s.id === stop1.id);
    expect(failedStop1.status).toBe('FAILED');
    expect(failedStop1.failureReason).toBe('OTHER');
    expect(failedStop1.executionNotes).toBe('Rua bloqueada por obra municipal');

    // Motivo padrão sem observação -> 200
    const standardFail = await request(app.server)
      .post(`/api/driver/routes/${routeMorning.id}/stops/${stop2.id}/fail`)
      .set('Cookie', carlosCookie)
      .send({ failureReason: 'RECIPIENT_ABSENT' });
    expect(standardFail.status).toBe(200);

    const failedDelivery = await prisma.delivery.findUnique({ where: { id: d2.id } });
    expect(failedDelivery?.status).toBe('FAILED');

    // Nova tentativa na parada #1 antes de encerrar a rota (FAILED -> COMPLETED)
    const retryRes = await request(app.server)
      .post(`/api/driver/routes/${routeMorning.id}/stops/${stop1.id}/complete`)
      .set('Cookie', carlosCookie)
      .send({ receiverName: 'Porteiro José' });
    expect(retryRes.status).toBe(200);
    const retriedStop1 = retryRes.body.stops.find((s: { id: string }) => s.id === stop1.id);
    expect(retriedStop1.status).toBe('COMPLETED');
    expect(retriedStop1.failureReason).toBeNull();
    expect(retriedStop1.receiverName).toBe('Porteiro José');

    const d1Logs = await prisma.deliveryStatusLog.findMany({
      where: { deliveryId: d1.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(d1Logs).toHaveLength(2);
    expect(d1Logs[0].newStatus).toBe('FAILED');
    expect(d1Logs[1].previousStatus).toBe('FAILED');
    expect(d1Logs[1].newStatus).toBe('COMPLETED');
    expect(d1Logs[1].reason).toBe('RETRY_SUCCESS');
  });

  it('deve permitir reversão auditada em rota ativa, validar encerramento com pendências e travar alterações pós-encerramento (RF-016, RN-015, RN-016)', async () => {
    const { routeMorning, stop1, stop2, stop3, d1, d2, d3 } = await seedScenario();
    const carlosCookie = await loginAs('carlos@p6.local');
    const joaoCookie = await loginAs('joao@p6.local');

    await request(app.server)
      .post(`/api/driver/routes/${routeMorning.id}/start`)
      .set('Cookie', carlosCookie);

    // Conclui stop1
    await request(app.server)
      .post(`/api/driver/routes/${routeMorning.id}/stops/${stop1.id}/complete`)
      .set('Cookie', carlosCookie)
      .send({ receiverName: 'Cliente Errado' });

    // Reverte stop1 para PENDING (marcação por engano - RF-016 / RN-015)
    const revertToPending = await request(app.server)
      .post(`/api/driver/routes/${routeMorning.id}/stops/${stop1.id}/revert`)
      .set('Cookie', carlosCookie)
      .send({ targetStatus: 'PENDING', executionNotes: 'Marquei parada errada' });
    expect(revertToPending.status).toBe(200);
    const s1Pending = revertToPending.body.stops.find((s: { id: string }) => s.id === stop1.id);
    expect(s1Pending.status).toBe('PENDING');
    expect(s1Pending.receiverName).toBeNull();
    expect(s1Pending.executedAt).toBeNull();

    const d1InRoute = await prisma.delivery.findUnique({ where: { id: d1.id } });
    expect(d1InRoute?.status).toBe('IN_ROUTE');

    // Tentar encerrar com paradas pendentes -> 409 PENDING_STOPS_REMAINING (RN-016)
    const prematureFinish = await request(app.server)
      .post(`/api/driver/routes/${routeMorning.id}/finish`)
      .set('Cookie', carlosCookie);
    expect(prematureFinish.status).toBe(409);
    expect(prematureFinish.body.error.code).toBe('PENDING_STOPS_REMAINING');

    // Resolve todas: stop1 COMPLETED, stop2 FAILED, stop3 COMPLETED
    await request(app.server)
      .post(`/api/driver/routes/${routeMorning.id}/stops/${stop1.id}/complete`)
      .set('Cookie', carlosCookie)
      .send({});
    await request(app.server)
      .post(`/api/driver/routes/${routeMorning.id}/stops/${stop2.id}/fail`)
      .set('Cookie', carlosCookie)
      .send({ failureReason: 'ESTABLISHMENT_CLOSED' });
    const lastStopRes = await request(app.server)
      .post(`/api/driver/routes/${routeMorning.id}/stops/${stop3.id}/complete`)
      .set('Cookie', carlosCookie)
      .send({});
    expect(lastStopRes.status).toBe(200);
    expect(lastStopRes.body.allStopsResolved).toBe(true);

    // Outro motorista não consegue encerrar rota de Carlos
    const wrongDriverFinish = await request(app.server)
      .post(`/api/driver/routes/${routeMorning.id}/finish`)
      .set('Cookie', joaoCookie);
    expect(wrongDriverFinish.status).toBe(404);

    // Encerra a rota (IN_PROGRESS -> COMPLETED)
    const finishRes = await request(app.server)
      .post(`/api/driver/routes/${routeMorning.id}/finish`)
      .set('Cookie', carlosCookie);
    expect(finishRes.status).toBe(200);
    expect(finishRes.body.route.status).toBe('COMPLETED');
    expect(finishRes.body.route.completedAt).toBeTruthy();
    expect(finishRes.body.summary).toEqual({ total: 3, completed: 2, failed: 1 });

    // Entregas FAILED e COMPLETED ficam sem currentRouteId (FAILED livre para reagendamento - RN-013)
    const [afterD1, afterD2, afterD3] = await Promise.all([
      prisma.delivery.findUnique({ where: { id: d1.id } }),
      prisma.delivery.findUnique({ where: { id: d2.id } }),
      prisma.delivery.findUnique({ where: { id: d3.id } }),
    ]);
    expect(afterD1?.status).toBe('COMPLETED');
    expect(afterD1?.currentRouteId).toBeNull();
    expect(afterD2?.status).toBe('FAILED');
    expect(afterD2?.currentRouteId).toBeNull();
    expect(afterD3?.status).toBe('COMPLETED');
    expect(afterD3?.currentRouteId).toBeNull();

    // Após encerrar, motorista NÃO pode mais reverter nem alterar nenhuma parada (RN-015)
    const revertAfterClose = await request(app.server)
      .post(`/api/driver/routes/${routeMorning.id}/stops/${stop1.id}/revert`)
      .set('Cookie', carlosCookie)
      .send({ targetStatus: 'PENDING' });
    expect(revertAfterClose.status).toBe(409);
    expect(revertAfterClose.body.error.code).toBe('ROUTE_CLOSED');

    // Logs de auditoria da entrega #1 preservaram toda a trilha (COMPLETE -> REVERT PENDING -> COMPLETE)
    const d1AuditLogs = await prisma.deliveryStatusLog.findMany({
      where: { deliveryId: d1.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(d1AuditLogs.map((l) => `${l.previousStatus}->${l.newStatus}`)).toEqual([
      'PENDING->COMPLETED',
      'COMPLETED->PENDING',
      'PENDING->COMPLETED',
    ]);
  });
});
