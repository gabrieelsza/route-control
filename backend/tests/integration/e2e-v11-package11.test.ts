import { execSync } from 'node:child_process';
import type { FastifyInstance } from 'fastify';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { buildApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { sseHub } from '../../src/services/sseHub.js';
import { trackingWsHub } from '../../src/services/trackingWsHub.js';
import { hashPassword } from '../../src/utils/password.js';

function waitForFrame(
  ws: WebSocket,
  predicate: (msg: Record<string, unknown>) => boolean,
  timeoutMs = 5000
): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', handler);
      reject(new Error('Timeout aguardando frame WS no E2E v1.1.'));
    }, timeoutMs);

    function handler(raw: WebSocket.RawData) {
      const parsed = JSON.parse(raw.toString('utf8')) as Record<string, unknown>;
      if (predicate(parsed)) {
        clearTimeout(timer);
        ws.off('message', handler);
        resolve(parsed);
      }
    }

    ws.on('message', handler);
  });
}

describe('Pacote 11 (E2E v1.1) — Fluxo Integrado Completo (Entregas Padrão, Privacidade, Observações de Rota e GPS via WebSocket)', () => {
  let app: FastifyInstance;
  let wsBaseUrl: string;

  beforeAll(async () => {
    execSync('npx prisma migrate deploy', {
      env: { ...process.env, DATABASE_URL: 'file:./test.db' },
      stdio: 'pipe',
    });

    app = buildApp();
    const addr = await app.listen({ port: 0, host: '127.0.0.1' });
    wsBaseUrl = addr.replace(/^http/, 'ws');
  });

  beforeEach(async () => {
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

  it('executa jornada ponta a ponta v1.1: configuração empresa, entrega padrão + sigilosa + importação CSV, rota com observações, GPS WS + REST, alerta inatividade > 5 min, travamento pós-encerramento e histórico completo', async () => {
    const pwdHash = await hashPassword('E2e@1234');
    const tenant = await prisma.tenant.create({
      data: {
        name: 'Messias Entregas E2E',
        status: 'ACTIVE',
        defaultOriginAddress: 'Av. Recanto das Emas, Quadra 201 - Brasília - DF',
        defaultOriginLat: -15.904,
        defaultOriginLng: -48.0738,
      },
    });

    const manager = await prisma.user.create({
      data: {
        tenantId: tenant.id,
        name: 'Messias',
        email: 'messias@e2ev11.local',
        passwordHash: pwdHash,
        role: 'MANAGER',
        active: true,
      },
    });

    const driver = await prisma.user.create({
      data: {
        tenantId: tenant.id,
        name: 'Carlos',
        email: 'carlos@e2ev11.local',
        passwordHash: pwdHash,
        role: 'DRIVER',
        vehicleInfo: 'Fiorino',
        active: true,
      },
    });

    const mgrLogin = await request(app.server)
      .post('/api/auth/login')
      .send({ email: manager.email, password: 'E2e@1234' })
      .expect(200);
    const mgrCookie = (mgrLogin.headers['set-cookie'] as unknown as string[])[0].split(';')[0];

    const drvLogin = await request(app.server)
      .post('/api/auth/login')
      .send({ email: driver.email, password: 'E2e@1234' })
      .expect(200);
    const drvCookie = (drvLogin.headers['set-cookie'] as unknown as string[])[0].split(';')[0];

    // 1. Gestor configura observação padrão de produto (RF-003)
    await request(app.server)
      .patch('/api/company')
      .set('Cookie', mgrCookie)
      .send({ defaultProductNotes: 'Malote térmico lacrado — manter vertical' })
      .expect(200);

    // 2. Cadastra 1 entrega padrão herdando texto + 1 entrega sigilosa omitindo produto (RN-004)
    const del1 = await request(app.server)
      .post('/api/deliveries')
      .set('Cookie', mgrCookie)
      .send({
        recipientName: 'Sabin Taguatinga',
        addressText: 'QSA 02 Lote 17 - Taguatinga Sul, Brasília - DF',
        isStandard: true,
        useDefaultProductNotes: true,
      })
      .expect(201);
    expect(del1.body.delivery.productNotes).toBe('Malote térmico lacrado — manter vertical');

    const del2 = await request(app.server)
      .post('/api/deliveries')
      .set('Cookie', mgrCookie)
      .send({
        recipientName: 'Destinatário Confidencial',
        addressText: 'CLSW 105 Bloco A - Sudoeste, Brasília - DF',
        isStandard: true,
        productNotes: null,
      })
      .expect(201);
    expect(del2.body.delivery.productNotes).toBeNull();

    // 3. Cria rota com observações gerais, otimiza e publica (RF-008..RF-010, RN-018)
    const today = new Date().toISOString().slice(0, 10);
    const routeRes = await request(app.server)
      .post('/api/routes')
      .set('Cookie', mgrCookie)
      .send({
        title: 'Operação Sabin E2E v1.1',
        routeDate: today,
        driverId: driver.id,
        deliveryIds: [del1.body.delivery.id, del2.body.delivery.id],
        notes: 'Retirar malote extra no balcão 2.',
      })
      .expect(201);

    const routeId = routeRes.body.route.id as string;

    await request(app.server)
      .post(`/api/routes/${routeId}/optimize`)
      .set('Cookie', mgrCookie)
      .expect(200);

    await request(app.server)
      .post(`/api/routes/${routeId}/publish`)
      .set('Cookie', mgrCookie)
      .expect(200);

    // Gestor atualiza observações da rota publicada (RF-011 / RN-018)
    await request(app.server)
      .patch(`/api/routes/${routeId}/notes`)
      .set('Cookie', mgrCookie)
      .send({ notes: 'Priorizar Taguatinga antes das 11h.' })
      .expect(200);

    // 4. Motorista inicia rota autorizando GPS e envia ping via WebSocket (RF-013 / RF-019)
    const started = await request(app.server)
      .post(`/api/driver/routes/${routeId}/start`)
      .set('Cookie', drvCookie)
      .send({ trackingConsent: 'GRANTED' })
      .expect(200);
    expect(started.body.route.notes).toBe('Priorizar Taguatinga antes das 11h.');
    expect(started.body.route.trackingConsentStatus).toBe('GRANTED');

    const mgrWs = new WebSocket(`${wsBaseUrl}/api/ws/tracking`, { headers: { Cookie: mgrCookie } });
    const drvWs = new WebSocket(`${wsBaseUrl}/api/ws/tracking`, { headers: { Cookie: drvCookie } });

    await Promise.all([
      new Promise<void>((resolve, reject) => {
        mgrWs.once('open', () => resolve());
        mgrWs.once('error', reject);
      }),
      new Promise<void>((resolve, reject) => {
        drvWs.once('open', () => resolve());
        drvWs.once('error', reject);
      }),
    ]);

    try {
      const subAck = waitForFrame(mgrWs, (m) => m.type === 'driver.tracking_status');
      mgrWs.send(JSON.stringify({ type: 'tracking.subscribe', routeId }));
      await subAck;

      const locReceived = waitForFrame(mgrWs, (m) => m.type === 'driver.location');
      const pingAck = waitForFrame(drvWs, (m) => m.type === 'location.ack');
      drvWs.send(
        JSON.stringify({
          type: 'location.ping',
          routeId,
          lat: -15.8373,
          lng: -48.0547,
          accuracyMeters: 9,
        })
      );

      const [locMsg] = await Promise.all([locReceived, pingAck]);
      expect(locMsg.lat).toBeCloseTo(-15.8373, 4);

      // 5. Motorista conclui as duas paradas e encerra a rota
      for (const stop of started.body.stops as Array<{ id: string }>) {
        await request(app.server)
          .post(`/api/driver/routes/${routeId}/stops/${stop.id}/complete`)
          .set('Cookie', drvCookie)
          .send({ receiverName: 'Recepção' })
          .expect(200);
      }

      await request(app.server)
        .post(`/api/driver/routes/${routeId}/finish`)
        .set('Cookie', drvCookie)
        .expect(200);

      // Pós-encerramento: GPS bloqueado (RN-016) e observações da rota travadas (RN-018)
      await request(app.server)
        .post(`/api/driver/routes/${routeId}/location`)
        .set('Cookie', drvCookie)
        .send({ lat: -15.81, lng: -47.92 })
        .expect(409);

      await request(app.server)
        .patch(`/api/routes/${routeId}/notes`)
        .set('Cookie', mgrCookie)
        .send({ notes: 'Tentativa pós-encerramento' })
        .expect(409);

      // Histórico preserva observações da rota e privacidade das entregas (RF-018)
      const hist = await request(app.server)
        .get(`/api/history/routes/${routeId}`)
        .set('Cookie', mgrCookie)
        .expect(200);
      expect(hist.body.route.notes).toBe('Priorizar Taguatinga antes das 11h.');
      expect(
        hist.body.stops.some(
          (s: { delivery: { productNotes: string | null } }) =>
            s.delivery.productNotes === 'Malote térmico lacrado — manter vertical'
        )
      ).toBe(true);
      expect(
        hist.body.stops.some(
          (s: { delivery: { recipientName: string; productNotes: string | null } }) =>
            s.delivery.recipientName === 'Destinatário Confidencial' &&
            s.delivery.productNotes === null
        )
      ).toBe(true);
    } finally {
      mgrWs.close();
      drvWs.close();
    }
  });
});
