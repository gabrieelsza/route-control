import { execSync } from 'node:child_process';
import type { FastifyInstance } from 'fastify';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { normalizeAddress } from '../../src/utils/normalizeAddress.js';
import { hashPassword } from '../../src/utils/password.js';

describe('Pacote 5 (Integration) — Gestão de Imprevistos em Rota Ativa (RF-011, RN-011, RN-016)', () => {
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
        email: 'messias@p5.local',
        passwordHash: pwd,
        role: 'MANAGER',
        active: true,
      },
    });

    const managerB = await prisma.user.create({
      data: {
        tenantId: tenantB.id,
        name: 'Gestor Beta',
        email: 'beta@p5.local',
        passwordHash: pwd,
        role: 'MANAGER',
        active: true,
      },
    });

    const driverCarlos = await prisma.user.create({
      data: {
        tenantId: tenantA.id,
        name: 'Carlos Henrique',
        email: 'carlos@p5.local',
        passwordHash: pwd,
        role: 'DRIVER',
        active: true,
        vehicleInfo: 'Fiat Fiorino — ABC-1234',
      },
    });

    const driverJoao = await prisma.user.create({
      data: {
        tenantId: tenantA.id,
        name: 'João Pedro',
        email: 'joao@p5.local',
        passwordHash: pwd,
        role: 'DRIVER',
        active: true,
        vehicleInfo: 'Honda CG 160 — XYZ-9876',
      },
    });

    const driverInativo = await prisma.user.create({
      data: {
        tenantId: tenantA.id,
        name: 'Motorista Desativado',
        email: 'inativo@p5.local',
        passwordHash: pwd,
        role: 'DRIVER',
        active: false,
      },
    });

    const driverBeta = await prisma.user.create({
      data: {
        tenantId: tenantB.id,
        name: 'Motorista Beta',
        email: 'driverbeta@p5.local',
        passwordHash: pwd,
        role: 'DRIVER',
        active: true,
      },
    });

    const deliveries = await Promise.all([
      prisma.delivery.create({
        data: {
          tenantId: tenantA.id,
          recipientName: 'Padaria Bela Vista',
          addressText: 'Rua Frei Caneca, 512 - São Paulo - SP',
          addressNormalized: normalizeAddress('Rua Frei Caneca, 512 - São Paulo - SP'),
          lat: -23.5542,
          lng: -46.6531,
          status: 'PENDING',
        },
      }),
      prisma.delivery.create({
        data: {
          tenantId: tenantA.id,
          recipientName: 'Farmácia Jardins',
          addressText: 'Rua Augusta, 2150 - São Paulo - SP',
          addressNormalized: normalizeAddress('Rua Augusta, 2150 - São Paulo - SP'),
          lat: -23.5618,
          lng: -46.6625,
          status: 'PENDING',
        },
      }),
      prisma.delivery.create({
        data: {
          tenantId: tenantA.id,
          recipientName: 'Mercado São José',
          addressText: 'Alameda Lorena, 840 - São Paulo - SP',
          addressNormalized: normalizeAddress('Alameda Lorena, 840 - São Paulo - SP'),
          lat: -23.5683,
          lng: -46.6641,
          status: 'PENDING',
        },
      }),
      prisma.delivery.create({
        data: {
          tenantId: tenantA.id,
          recipientName: 'Cliente Urgente Extra',
          addressText: 'Rua Vergueiro, 2200 - São Paulo - SP',
          addressNormalized: normalizeAddress('Rua Vergueiro, 2200 - São Paulo - SP'),
          lat: -23.584,
          lng: -46.64,
          status: 'PENDING',
        },
      }),
    ]);

    return {
      tenantA,
      tenantB,
      managerA,
      managerB,
      driverCarlos,
      driverJoao,
      driverInativo,
      driverBeta,
      deliveries,
    };
  }

  async function loginAs(email: string) {
    const res = await request(app.server)
      .post('/api/auth/login')
      .send({ email, password: 'Senha@123' });
    expect(res.status).toBe(200);
    return res.headers['set-cookie'];
  }

  it('RF-011 / RN-011: inclui entrega urgente, remove pendente, reordena pendentes, trava parada COMPLETED e reflete na lista do motorista', async () => {
    const { driverCarlos, deliveries } = await seedBase();
    const managerCookie = await loginAs('messias@p5.local');
    const carlosCookie = await loginAs('carlos@p5.local');

    // Cria e publica rota com 3 entregas
    const created = await request(app.server)
      .post('/api/routes')
      .set('Cookie', managerCookie)
      .send({
        title: 'Rota Manhã — Imprevistos',
        routeDate: '2026-11-30',
        driverId: driverCarlos.id,
        deliveryIds: [deliveries[0].id, deliveries[1].id, deliveries[2].id],
      });
    expect(created.status).toBe(201);
    const routeId = created.body.route.id as string;
    const stop1Id = created.body.stops[0].id as string;
    const stop2Id = created.body.stops[1].id as string;
    const stop3Id = created.body.stops[2].id as string;

    const pub = await request(app.server)
      .post(`/api/routes/${routeId}/publish`)
      .set('Cookie', managerCookie);
    expect(pub.status).toBe(200);

    // Simula início da rota (IN_PROGRESS) e conclusão da parada 1 por Carlos
    await prisma.route.update({
      where: { id: routeId },
      data: { status: 'IN_PROGRESS', startedAt: new Date() },
    });
    await prisma.routeStop.update({
      where: { id: stop1Id },
      data: {
        status: 'COMPLETED',
        completedByDriverId: driverCarlos.id,
        executedAt: new Date(),
        receiverName: 'Recepção Maria',
      },
    });
    await prisma.delivery.update({
      where: { id: deliveries[0].id },
      data: { status: 'COMPLETED' },
    });

    // 1. Inclusão de entrega urgente em rota IN_PROGRESS (RF-011)
    const addUrgent = await request(app.server)
      .post(`/api/routes/${routeId}/stops`)
      .set('Cookie', managerCookie)
      .send({ deliveryId: deliveries[3].id });

    expect(addUrgent.status).toBe(201);
    expect(addUrgent.body.stops).toHaveLength(4);
    const urgentStop = addUrgent.body.stops[3];
    expect(urgentStop.delivery.recipientName).toBe('Cliente Urgente Extra');
    expect(urgentStop.delivery.status).toBe('IN_ROUTE');

    // Reflete imediatamente na visão do motorista (RF-011 critério 4)
    const driverViewAfterAdd = await request(app.server)
      .get(`/api/driver/routes/${routeId}`)
      .set('Cookie', carlosCookie);
    expect(driverViewAfterAdd.status).toBe(200);
    expect(driverViewAfterAdd.body.stops).toHaveLength(4);

    // 2. Proteção RN-011: bloqueia remoção de parada COMPLETED (409 COMPLETED_STOP_LOCKED)
    const removeCompleted = await request(app.server)
      .delete(`/api/routes/${routeId}/stops/${stop1Id}`)
      .set('Cookie', managerCookie);
    expect(removeCompleted.status).toBe(409);
    expect(removeCompleted.body.error.code).toBe('COMPLETED_STOP_LOCKED');

    // 3. Remove parada PENDING (stop2) em rota IN_PROGRESS -> soft-remove + entrega volta para PENDING livre
    const removePending = await request(app.server)
      .delete(`/api/routes/${routeId}/stops/${stop2Id}`)
      .set('Cookie', managerCookie);
    expect(removePending.status).toBe(200);
    expect(removePending.body.stops).toHaveLength(3);
    expect(removePending.body.stops.map((s: { sequenceOrder: number }) => s.sequenceOrder)).toEqual([
      1, 2, 3,
    ]);

    const removedStopRow = await prisma.routeStop.findUnique({ where: { id: stop2Id } });
    expect(removedStopRow?.status).toBe('REMOVED');

    const freedDelivery = await prisma.delivery.findUnique({ where: { id: deliveries[1].id } });
    expect(freedDelivery?.status).toBe('PENDING');
    expect(freedDelivery?.currentRouteId).toBeNull();

    // 4. Reordena paradas pendentes mantendo stop1 (COMPLETED) travada na posição 1
    const reorderPending = await request(app.server)
      .patch(`/api/routes/${routeId}/stops/reorder`)
      .set('Cookie', managerCookie)
      .send({ orderedStopIds: [stop1Id, urgentStop.id, stop3Id] });
    expect(reorderPending.status).toBe(200);
    expect(reorderPending.body.stops.map((s: { id: string }) => s.id)).toEqual([
      stop1Id,
      urgentStop.id,
      stop3Id,
    ]);

    // Tenta mover stop1 (COMPLETED) para posição 2 -> 409 COMPLETED_STOP_LOCKED
    const reorderLocked = await request(app.server)
      .patch(`/api/routes/${routeId}/stops/reorder`)
      .set('Cookie', managerCookie)
      .send({ orderedStopIds: [urgentStop.id, stop1Id, stop3Id] });
    expect(reorderLocked.status).toBe(409);
    expect(reorderLocked.body.error.code).toBe('COMPLETED_STOP_LOCKED');

    // Motorista visualiza a lista atualizada (3 paradas na nova ordem)
    const driverViewFinal = await request(app.server)
      .get(`/api/driver/routes/${routeId}`)
      .set('Cookie', carlosCookie);
    expect(driverViewFinal.status).toBe(200);
    expect(driverViewFinal.body.stops.map((s: { id: string }) => s.id)).toEqual([
      stop1Id,
      urgentStop.id,
      stop3Id,
    ]);
  });

  it('RF-011 / RN-011: troca de motorista em rota IN_PROGRESS preserva completedByDriverId original e transfere acesso imediatamente ao novo motorista', async () => {
    const { driverCarlos, driverJoao, driverInativo, driverBeta, deliveries } = await seedBase();
    const managerCookie = await loginAs('messias@p5.local');
    const carlosCookie = await loginAs('carlos@p5.local');
    const joaoCookie = await loginAs('joao@p5.local');

    const created = await request(app.server)
      .post('/api/routes')
      .set('Cookie', managerCookie)
      .send({
        title: 'Rota Troca Motorista',
        routeDate: '2026-11-30',
        driverId: driverCarlos.id,
        deliveryIds: [deliveries[0].id, deliveries[1].id],
      });
    const routeId = created.body.route.id as string;
    const stop1Id = created.body.stops[0].id as string;

    await request(app.server)
      .post(`/api/routes/${routeId}/publish`)
      .set('Cookie', managerCookie);

    await prisma.route.update({
      where: { id: routeId },
      data: { status: 'IN_PROGRESS', startedAt: new Date() },
    });
    await prisma.routeStop.update({
      where: { id: stop1Id },
      data: {
        status: 'COMPLETED',
        completedByDriverId: driverCarlos.id,
        executedAt: new Date(),
      },
    });
    await prisma.delivery.update({
      where: { id: deliveries[0].id },
      data: { status: 'COMPLETED' },
    });

    // Rejeita motorista inativo (RN-003)
    const inactiveSwap = await request(app.server)
      .patch(`/api/routes/${routeId}/driver`)
      .set('Cookie', managerCookie)
      .send({ driverId: driverInativo.id });
    expect(inactiveSwap.status).toBe(409);
    expect(inactiveSwap.body.error.code).toBe('DRIVER_INACTIVE');

    // Rejeita motorista de outro tenant (RN-001)
    const crossSwap = await request(app.server)
      .patch(`/api/routes/${routeId}/driver`)
      .set('Cookie', managerCookie)
      .send({ driverId: driverBeta.id });
    expect(crossSwap.status).toBe(404);
    expect(crossSwap.body.error.code).toBe('DRIVER_NOT_FOUND');

    // Troca válida: Carlos -> João
    const swapRes = await request(app.server)
      .patch(`/api/routes/${routeId}/driver`)
      .set('Cookie', managerCookie)
      .send({ driverId: driverJoao.id });

    expect(swapRes.status).toBe(200);
    expect(swapRes.body.route.driverId).toBe(driverJoao.id);
    expect(swapRes.body.route.driver.name).toBe('João Pedro');
    expect(swapRes.body.driverChange.previousDriverId).toBe(driverCarlos.id);
    expect(swapRes.body.driverChange.preservedCompletedStopsCount).toBe(1);

    // RN-011: parada concluída preserva autoria de Carlos Henrique
    const completedStop = swapRes.body.stops.find((s: { id: string }) => s.id === stop1Id);
    expect(completedStop.completedByDriverId).toBe(driverCarlos.id);
    expect(completedStop.completedByDriverName).toBe('Carlos Henrique');

    // Carlos não vê mais a rota em /api/driver/routes; João vê imediatamente
    const carlosRoutes = await request(app.server)
      .get('/api/driver/routes')
      .set('Cookie', carlosCookie);
    expect(carlosRoutes.status).toBe(200);
    expect(carlosRoutes.body.items).toHaveLength(0);

    const joaoRoutes = await request(app.server)
      .get('/api/driver/routes')
      .set('Cookie', joaoCookie);
    expect(joaoRoutes.status).toBe(200);
    expect(joaoRoutes.body.items).toHaveLength(1);
    expect(joaoRoutes.body.items[0].id).toBe(routeId);
  });

  it('RF-011 / RN-016: encerramento manual devolve paradas PENDING ao pool livre, libera FAILED p/ reagendar, preserva COMPLETED e bloqueia rotas DRAFT/CLOSED e acesso cross-tenant', async () => {
    const { driverCarlos, deliveries } = await seedBase();
    const managerACookie = await loginAs('messias@p5.local');
    const managerBCookie = await loginAs('beta@p5.local');
    const carlosCookie = await loginAs('carlos@p5.local');

    const created = await request(app.server)
      .post('/api/routes')
      .set('Cookie', managerACookie)
      .send({
        title: 'Rota Encerramento Manual',
        routeDate: '2026-11-30',
        driverId: driverCarlos.id,
        deliveryIds: [deliveries[0].id, deliveries[1].id, deliveries[2].id],
      });
    const routeId = created.body.route.id as string;
    const stop1Id = created.body.stops[0].id as string;
    const stop2Id = created.body.stops[1].id as string;
    const stop3Id = created.body.stops[2].id as string;

    // Bloqueia encerramento manual em DRAFT (RN-009)
    const closeDraft = await request(app.server)
      .post(`/api/routes/${routeId}/close`)
      .set('Cookie', managerACookie)
      .send({});
    expect(closeDraft.status).toBe(409);
    expect(closeDraft.body.error.code).toBe('INVALID_ROUTE_TRANSITION');

    await request(app.server)
      .post(`/api/routes/${routeId}/publish`)
      .set('Cookie', managerACookie);

    // Simula rota IN_PROGRESS com 1 COMPLETED, 1 FAILED e 1 PENDING
    await prisma.route.update({
      where: { id: routeId },
      data: { status: 'IN_PROGRESS', startedAt: new Date() },
    });
    await prisma.routeStop.update({
      where: { id: stop1Id },
      data: {
        status: 'COMPLETED',
        completedByDriverId: driverCarlos.id,
        executedAt: new Date(),
      },
    });
    await prisma.delivery.update({
      where: { id: deliveries[0].id },
      data: { status: 'COMPLETED' },
    });
    await prisma.routeStop.update({
      where: { id: stop2Id },
      data: {
        status: 'FAILED',
        completedByDriverId: driverCarlos.id,
        failureReason: 'RECIPIENT_ABSENT',
        executedAt: new Date(),
      },
    });
    await prisma.delivery.update({
      where: { id: deliveries[1].id },
      data: { status: 'FAILED' },
    });

    // RN-001: Gestor da Empresa B não consegue trocar motorista nem encerrar rota da Empresa A
    const crossClose = await request(app.server)
      .post(`/api/routes/${routeId}/close`)
      .set('Cookie', managerBCookie)
      .send({});
    expect(crossClose.status).toBe(404);

    // Encerramento manual pelo Gestor A com observação (RN-016)
    const closeRes = await request(app.server)
      .post(`/api/routes/${routeId}/close`)
      .set('Cookie', managerACookie)
      .send({ notes: 'Quebra de veículo na Av. Paulista' });

    expect(closeRes.status).toBe(200);
    expect(closeRes.body.route.status).toBe('COMPLETED');
    expect(closeRes.body.route.completedAt).toBeTruthy();
    expect(closeRes.body.closureSummary).toEqual({
      returnedToPoolCount: 1,
      completedCount: 1,
      failedCount: 1,
    });
    // Rota encerrada exibe apenas os 2 desfechos finais (COMPLETED e FAILED); PENDING foi marcada REMOVED
    expect(closeRes.body.stops).toHaveLength(2);

    const pendingStopRow = await prisma.routeStop.findUnique({ where: { id: stop3Id } });
    expect(pendingStopRow?.status).toBe('REMOVED');

    // Entrega 3 (estava PENDING) voltou ao pool livre com log de auditoria
    const del3 = await prisma.delivery.findUnique({ where: { id: deliveries[2].id } });
    expect(del3?.status).toBe('PENDING');
    expect(del3?.currentRouteId).toBeNull();

    const del3Logs = await prisma.deliveryStatusLog.findMany({
      where: { deliveryId: deliveries[2].id },
    });
    expect(del3Logs).toHaveLength(1);
    expect(del3Logs[0].newStatus).toBe('PENDING');
    expect(del3Logs[0].notes).toContain('Quebra de veículo na Av. Paulista');

    // Entrega 2 (FAILED) ficou livre para reagendamento preservando status FAILED
    const del2 = await prisma.delivery.findUnique({ where: { id: deliveries[1].id } });
    expect(del2?.status).toBe('FAILED');
    expect(del2?.currentRouteId).toBeNull();

    // Entrega 1 (COMPLETED) permanece concluída e desvinculada de rota ativa
    const del1 = await prisma.delivery.findUnique({ where: { id: deliveries[0].id } });
    expect(del1?.status).toBe('COMPLETED');
    expect(del1?.currentRouteId).toBeNull();

    // Ambas (del2 FAILED e del3 PENDING) aparecem disponíveis para nova rota
    const availableRes = await request(app.server)
      .get('/api/deliveries?availableOnly=true')
      .set('Cookie', managerACookie);
    const availableIds = availableRes.body.items.map((d: { id: string }) => d.id);
    expect(availableIds).toContain(deliveries[1].id);
    expect(availableIds).toContain(deliveries[2].id);
    expect(availableIds).not.toContain(deliveries[0].id);

    // Rota encerrada sai da lista ativa do motorista
    const driverRoutes = await request(app.server)
      .get('/api/driver/routes')
      .set('Cookie', carlosCookie);
    expect(driverRoutes.body.items).toHaveLength(0);

    // Rota já encerrada bloqueia novas alterações (409 ROUTE_CLOSED)
    const addAfterClose = await request(app.server)
      .post(`/api/routes/${routeId}/stops`)
      .set('Cookie', managerACookie)
      .send({ deliveryId: deliveries[3].id });
    expect(addAfterClose.status).toBe(409);
    expect(addAfterClose.body.error.code).toBe('ROUTE_CLOSED');
  });
});
