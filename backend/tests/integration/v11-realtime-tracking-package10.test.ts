import { execSync } from 'node:child_process';
import { Writable } from 'node:stream';
import type { FastifyInstance } from 'fastify';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { buildApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { locationPingRepository } from '../../src/repositories/locationPingRepository.js';
import { sseHub } from '../../src/services/sseHub.js';
import { trackingWsHub } from '../../src/services/trackingWsHub.js';
import { hashPassword } from '../../src/utils/password.js';

function waitForWsMessage(
  ws: WebSocket,
  predicate: (msg: Record<string, unknown>) => boolean,
  timeoutMs = 5000
): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', onMessage);
      reject(new Error('Timeout aguardando frame WebSocket esperado.'));
    }, timeoutMs);

    function onMessage(raw: WebSocket.RawData) {
      try {
        const parsed = JSON.parse(raw.toString('utf8')) as Record<string, unknown>;
        if (predicate(parsed)) {
          clearTimeout(timer);
          ws.off('message', onMessage);
          resolve(parsed);
        }
      } catch {
        // ignore
      }
    }

    ws.on('message', onMessage);
  });
}

function connectWs(
  url: string,
  headers?: Record<string, string>
): Promise<{ ws: WebSocket; closeEvent: Promise<{ code: number; reason: string }> }> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, { headers });
    const closeEvent = new Promise<{ code: number; reason: string }>((resClose) => {
      ws.once('close', (code, reasonBuf) => {
        resClose({ code, reason: reasonBuf.toString('utf8') });
      });
    });

    ws.once('open', () => resolve({ ws, closeEvent }));
    ws.once('error', (err) => reject(err));
  });
}

describe('Pacote 10 (Integration) — Acompanhamento em Tempo Real via WebSocket (GPS + Consentimento + Fallback REST)', () => {
  let app: FastifyInstance;
  let wsBaseUrl: string;
  const logLines: string[] = [];

  beforeAll(async () => {
    execSync('npx prisma migrate deploy', {
      env: { ...process.env, DATABASE_URL: 'file:./test.db' },
      stdio: 'pipe',
    });

    const logStream = new Writable({
      write(chunk, _encoding, callback) {
        logLines.push(chunk.toString('utf8'));
        callback();
      },
    });

    app = buildApp({ logStream });
    const address = await app.listen({ port: 0, host: '127.0.0.1' });
    wsBaseUrl = address.replace(/^http/, 'ws');
  });

  beforeEach(async () => {
    logLines.length = 0;
    sseHub.clearAll();
    trackingWsHub.clearAll();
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
    trackingWsHub.clearAll();
    await app.close();
    await prisma.$disconnect();
  });

  async function seedTenantWithPublishedRoute(suffix: string) {
    const s = suffix.toLowerCase();
    const pwdHash = await hashPassword('Senha@123');

    const tenant = await prisma.tenant.create({
      data: {
        name: `Tenant ${s.toUpperCase()}`,
        status: 'ACTIVE',
        defaultOriginAddress: 'Av. Recanto das Emas, Quadra 201 - Brasília - DF',
        defaultOriginLat: -15.904,
        defaultOriginLng: -48.0738,
      },
    });

    const manager = await prisma.user.create({
      data: {
        tenantId: tenant.id,
        name: `Gestor ${s.toUpperCase()}`,
        email: `gestor-${s}@track.local`,
        passwordHash: pwdHash,
        role: 'MANAGER',
        active: true,
      },
    });

    const driver = await prisma.user.create({
      data: {
        tenantId: tenant.id,
        name: `Motorista ${s.toUpperCase()}`,
        email: `motorista-${s}@track.local`,
        passwordHash: pwdHash,
        role: 'DRIVER',
        vehicleInfo: 'Fiorino',
        active: true,
      },
    });

    const delivery = await prisma.delivery.create({
      data: {
        tenantId: tenant.id,
        recipientName: `Sabin Unidade ${s.toUpperCase()}`,
        addressText: 'SHLS 716 Bloco E - Asa Sul, Brasília - DF',
        addressNormalized: 'shls 716 bloco e asa sul brasilia df',
        lat: -15.8235,
        lng: -47.9212,
        status: 'IN_ROUTE',
      },
    });

    const route = await prisma.route.create({
      data: {
        tenantId: tenant.id,
        driverId: driver.id,
        title: `Rota Ao Vivo ${s.toUpperCase()}`,
        routeDate: new Date().toISOString().slice(0, 10),
        status: 'PUBLISHED',
        originAddress: 'Av. Recanto das Emas, Quadra 201 - Brasília - DF',
        originLat: -15.904,
        originLng: -48.0738,
        publishedAt: new Date(),
      },
    });

    const stop = await prisma.routeStop.create({
      data: {
        tenantId: tenant.id,
        routeId: route.id,
        deliveryId: delivery.id,
        sequenceOrder: 1,
        status: 'PENDING',
      },
    });

    await prisma.delivery.update({
      where: { id: delivery.id },
      data: { currentRouteId: route.id },
    });

    const managerLogin = await request(app.server)
      .post('/api/auth/login')
      .send({ email: manager.email, password: 'Senha@123' })
      .expect(200);
    const managerCookie = (managerLogin.headers['set-cookie'] as unknown as string[])[0].split(
      ';'
    )[0];

    const driverLogin = await request(app.server)
      .post('/api/auth/login')
      .send({ email: driver.email, password: 'Senha@123' })
      .expect(200);
    const driverCookie = (driverLogin.headers['set-cookie'] as unknown as string[])[0].split(
      ';'
    )[0];

    return { tenant, manager, driver, route, stop, managerCookie, driverCookie };
  }

  it('TRD §5.3 / RNF-002: rejeita WebSocket sem autenticação com close code 4401', async () => {
    const { closeEvent } = await connectWs(`${wsBaseUrl}/api/ws/tracking`);
    const closed = await closeEvent;
    expect(closed.code).toBe(4401);
  });

  it('RF-013 / RF-019 / RN-016 / RN-017 / RN-001: fluxo completo de consentimento, WS real-time, isolamento cross-tenant, fallback REST, alertas de inatividade e bloqueio pós-encerramento', async () => {
    const ctxA = await seedTenantWithPublishedRoute('a');
    const ctxB = await seedTenantWithPublishedRoute('b');

    // 1. Motorista inicia rota recusando localização inicialmente (DENIED)
    const startRes = await request(app.server)
      .post(`/api/driver/routes/${ctxA.route.id}/start`)
      .set('Cookie', ctxA.driverCookie)
      .send({ trackingConsent: 'DENIED' })
      .expect(200);

    expect(startRes.body.route.status).toBe('IN_PROGRESS');
    expect(startRes.body.route.trackingConsentStatus).toBe('DENIED');

    // Ping REST sem consentimento deve retornar 409 TRACKING_NOT_ALLOWED
    const deniedPingRest = await request(app.server)
      .post(`/api/driver/routes/${ctxA.route.id}/location`)
      .set('Cookie', ctxA.driverCookie)
      .send({ lat: -15.85, lng: -48.01, accuracyMeters: 12 })
      .expect(409);
    expect(deniedPingRest.body.error.code).toBe('TRACKING_NOT_ALLOWED');

    // Conecta WS como Motorista A, Gestor A e Gestor B (cross-tenant)
    const driverConn = await connectWs(`${wsBaseUrl}/api/ws/tracking`, {
      Cookie: ctxA.driverCookie,
    });
    const managerAConn = await connectWs(`${wsBaseUrl}/api/ws/tracking`, {
      Cookie: ctxA.managerCookie,
    });
    const managerBConn = await connectWs(`${wsBaseUrl}/api/ws/tracking`, {
      Cookie: ctxB.managerCookie,
    });

    try {
      // Ping WS sem consentimento recebe location.error TRACKING_NOT_ALLOWED
      const deniedWsPromise = waitForWsMessage(
        driverConn.ws,
        (m) => m.type === 'location.error'
      );
      driverConn.ws.send(
        JSON.stringify({
          type: 'location.ping',
          routeId: ctxA.route.id,
          lat: -15.85,
          lng: -48.01,
        })
      );
      const deniedWsFrame = await deniedWsPromise;
      expect(deniedWsFrame.code).toBe('TRACKING_NOT_ALLOWED');

      // Gestor B (outro tenant) tenta assinar rota da Empresa A -> ROUTE_NOT_FOUND (RN-001)
      const crossTenantErrPromise = waitForWsMessage(
        managerBConn.ws,
        (m) => m.type === 'location.error'
      );
      managerBConn.ws.send(
        JSON.stringify({ type: 'tracking.subscribe', routeId: ctxA.route.id })
      );
      const crossErr = await crossTenantErrPromise;
      expect(crossErr.code).toBe('ROUTE_NOT_FOUND');

      // Gestor B também não pode consultar GET /api/routes/:id/live da Empresa A
      await request(app.server)
        .get(`/api/routes/${ctxA.route.id}/live`)
        .set('Cookie', ctxB.managerCookie)
        .expect(404);

      // Gestor A assina rota da Empresa A e recebe status inicial NO_CONSENT
      const initialStatusPromise = waitForWsMessage(
        managerAConn.ws,
        (m) => m.type === 'driver.tracking_status'
      );
      managerAConn.ws.send(
        JSON.stringify({ type: 'tracking.subscribe', routeId: ctxA.route.id })
      );
      const initialStatus = await initialStatusPromise;
      expect(initialStatus.consentStatus).toBe('DENIED');
      expect(initialStatus.signalState).toBe('NO_CONSENT');

      // 2. Motorista autoriza compartilhamento GPS (GRANTED)
      const statusGrantedPromise = waitForWsMessage(
        managerAConn.ws,
        (m) => m.type === 'driver.tracking_status' && m.consentStatus === 'GRANTED'
      );
      await request(app.server)
        .patch(`/api/driver/routes/${ctxA.route.id}/tracking-consent`)
        .set('Cookie', ctxA.driverCookie)
        .send({ status: 'GRANTED' })
        .expect(200);
      const grantedFrame = await statusGrantedPromise;
      expect(grantedFrame.signalState).toBe('NO_SIGNAL');

      // 3. Motorista envia ping via WebSocket -> recebe ack e Gestor A recebe driver.location
      const ackPromise = waitForWsMessage(driverConn.ws, (m) => m.type === 'location.ack');
      const managerLocPromise = waitForWsMessage(
        managerAConn.ws,
        (m) => m.type === 'driver.location'
      );
      let managerBReceivedLocation = false;
      managerBConn.ws.on('message', (raw) => {
        const parsed = JSON.parse(raw.toString('utf8')) as { type?: string };
        if (parsed.type === 'driver.location') managerBReceivedLocation = true;
      });

      driverConn.ws.send(
        JSON.stringify({
          type: 'location.ping',
          routeId: ctxA.route.id,
          lat: -15.8612,
          lng: -48.0345,
          accuracyMeters: 14,
          speedMps: 11.2,
        })
      );

      const [ackFrame, locFrame] = await Promise.all([ackPromise, managerLocPromise]);
      expect(ackFrame.routeId).toBe(ctxA.route.id);
      expect(locFrame.lat).toBeCloseTo(-15.8612, 4);
      expect(locFrame.lng).toBeCloseTo(-48.0345, 4);
      expect(managerBReceivedLocation).toBe(false);

      // 4. Fallback REST envia segundo ping e também faz broadcast WS ao Gestor A
      const managerRestLocPromise = waitForWsMessage(
        managerAConn.ws,
        (m) => m.type === 'driver.location' && Number(m.lat) === -15.845
      );
      await request(app.server)
        .post(`/api/driver/routes/${ctxA.route.id}/location`)
        .set('Cookie', ctxA.driverCookie)
        .send({ lat: -15.845, lng: -47.991, accuracyMeters: 10 })
        .expect(200);
      await managerRestLocPromise;

      // 5. GET /api/routes/:id/live consolida trilha recente (2 pontos), sinal ONLINE e feed
      const liveRes = await request(app.server)
        .get(`/api/routes/${ctxA.route.id}/live`)
        .set('Cookie', ctxA.managerCookie)
        .expect(200);

      expect(liveRes.body.tracking.consentStatus).toBe('GRANTED');
      expect(liveRes.body.tracking.signalState).toBe('ONLINE');
      expect(liveRes.body.tracking.isInactiveAlert).toBe(false);
      expect(liveRes.body.tracking.lastLocation.lat).toBeCloseTo(-15.845, 4);
      expect(liveRes.body.tracking.recentTrail).toHaveLength(2);
      expect(liveRes.body.progress.total).toBe(1);

      // 6. Alerta de inatividade > 5 min (RF-019 / PR-005)
      const sevenMinAgo = new Date(Date.now() - 7 * 60_000);
      await prisma.route.update({
        where: { id: ctxA.route.id },
        data: { lastLocationAt: sevenMinAgo },
      });

      const staleLiveRes = await request(app.server)
        .get(`/api/routes/${ctxA.route.id}/live`)
        .set('Cookie', ctxA.managerCookie)
        .expect(200);
      expect(staleLiveRes.body.tracking.signalState).toBe('STALE');
      expect(staleLiveRes.body.tracking.isInactiveAlert).toBe(true);
      expect(
        staleLiveRes.body.feed.some(
          (ev: { kind: string }) => ev.kind === 'INACTIVITY_ALERT'
        )
      ).toBe(true);

      const dashRes = await request(app.server)
        .get('/api/dashboard/today')
        .set('Cookie', ctxA.managerCookie)
        .expect(200);
      expect(
        dashRes.body.alerts.some(
          (a: { kind: string; routeId: string }) =>
            a.kind === 'INACTIVITY' && a.routeId === ctxA.route.id
        )
      ).toBe(true);

      // 7. Encerramento da rota cessa tracking imediatamente (RN-016 / RN-017)
      await request(app.server)
        .post(`/api/driver/routes/${ctxA.route.id}/stops/${ctxA.stop.id}/complete`)
        .set('Cookie', ctxA.driverCookie)
        .send({ receiverName: 'Recepção' })
        .expect(200);

      await request(app.server)
        .post(`/api/driver/routes/${ctxA.route.id}/finish`)
        .set('Cookie', ctxA.driverCookie)
        .expect(200);

      const postFinishRest = await request(app.server)
        .post(`/api/driver/routes/${ctxA.route.id}/location`)
        .set('Cookie', ctxA.driverCookie)
        .send({ lat: -15.81, lng: -47.92 })
        .expect(409);
      expect(postFinishRest.body.error.code).toBe('TRACKING_NOT_ALLOWED');

      const postFinishWsErr = waitForWsMessage(
        driverConn.ws,
        (m) => m.type === 'location.error'
      );
      driverConn.ws.send(
        JSON.stringify({
          type: 'location.ping',
          routeId: ctxA.route.id,
          lat: -15.81,
          lng: -47.92,
        })
      );
      expect((await postFinishWsErr).code).toBe('TRACKING_NOT_ALLOWED');

      // 8. RNF-002: logs Pino não imprimem coordenadas GPS sensíveis
      const joinedLogs = logLines.join('\n');
      expect(joinedLogs).not.toContain('-15.8612');
      expect(joinedLogs).not.toContain('-48.0345');
    } finally {
      driverConn.ws.close();
      managerAConn.ws.close();
      managerBConn.ws.close();
    }
  });

  it('ADR-008 / RNF-002: pruning automático retém no máximo 100 pontos recentes em route_location_pings por rota', async () => {
    const ctx = await seedTenantWithPublishedRoute('prune');

    await prisma.route.update({
      where: { id: ctx.route.id },
      data: {
        status: 'IN_PROGRESS',
        startedAt: new Date(),
        trackingConsentStatus: 'GRANTED',
        trackingConsentUpdatedAt: new Date(),
      },
    });

    const baseTime = Date.now() - 120_000;
    for (let i = 0; i < 105; i++) {
      await locationPingRepository.recordPingWithPruning(
        ctx.tenant.id,
        ctx.route.id,
        ctx.driver.id,
        {
          lat: -15.9 + i * 0.0005,
          lng: -48.07 + i * 0.0005,
          accuracyMeters: 10,
          heading: 90,
          speedMps: 10,
          recordedAt: new Date(baseTime + i * 1000),
        },
        100
      );
    }

    const totalCount = await prisma.routeLocationPing.count({
      where: { tenantId: ctx.tenant.id, routeId: ctx.route.id },
    });
    expect(totalCount).toBe(100);

    const trail = await locationPingRepository.listRecentTrail(ctx.tenant.id, ctx.route.id);
    expect(trail).toHaveLength(100);
    // Deve ter descartado os 5 mais antigos (0..4) e mantido 5..104
    expect(trail[0].lat).toBeCloseTo(-15.9 + 5 * 0.0005, 5);
    expect(trail[99].lat).toBeCloseTo(-15.9 + 104 * 0.0005, 5);
  });
});
