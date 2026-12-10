import { execSync } from 'node:child_process';
import type { FastifyInstance } from 'fastify';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { normalizeAddress } from '../../src/utils/normalizeAddress.js';
import { hashPassword } from '../../src/utils/password.js';

describe('Mapa Único de Entregas do Dia (Integration) — GET /api/dashboard/live-map', () => {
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

  it('retorna todas as entregas do dia numeradas com status normalizado (verde/amarelo/vermelho), distância em km, descrição, rota e isolamento multi-tenant', async () => {
    const pwd = await hashPassword('Senha@123');

    const tenantA = await prisma.tenant.create({
      data: {
        name: 'Messias Entregas',
        status: 'ACTIVE',
        defaultOriginAddress: 'Recanto das Emas, Brasília - DF',
        defaultOriginLat: -15.904,
        defaultOriginLng: -48.0738,
      },
    });

    const tenantB = await prisma.tenant.create({
      data: {
        name: 'Outra Empresa',
        status: 'ACTIVE',
        defaultOriginAddress: 'Asa Norte, Brasília - DF',
        defaultOriginLat: -15.76,
        defaultOriginLng: -47.89,
      },
    });

    await prisma.user.create({
      data: {
        tenantId: tenantA.id,
        name: 'Messias',
        email: 'messias@livemap.local',
        passwordHash: pwd,
        role: 'MANAGER',
        active: true,
      },
    });

    const driverA = await prisma.user.create({
      data: {
        tenantId: tenantA.id,
        name: 'Carlos Henrique',
        email: 'carlos@livemap.local',
        passwordHash: pwd,
        role: 'DRIVER',
        vehicleInfo: 'Fiorino',
        active: true,
      },
    });

    const driverB = await prisma.user.create({
      data: {
        tenantId: tenantB.id,
        name: 'Motorista B',
        email: 'drv-b@livemap.local',
        passwordHash: pwd,
        role: 'DRIVER',
        active: true,
      },
    });

    const targetDate = '2026-12-09';

    const routeA = await prisma.route.create({
      data: {
        tenantId: tenantA.id,
        driverId: driverA.id,
        title: 'Rota Sabin Asa Sul',
        routeDate: targetDate,
        status: 'IN_PROGRESS',
        originAddress: 'Recanto das Emas, Brasília - DF',
        originLat: -15.904,
        originLng: -48.0738,
        estimatedDistanceMeters: 36400,
        estimatedDurationSeconds: 4320,
      },
    });

    const routeB = await prisma.route.create({
      data: {
        tenantId: tenantB.id,
        driverId: driverB.id,
        title: 'Rota Secreta Tenant B',
        routeDate: targetDate,
        status: 'IN_PROGRESS',
        originAddress: 'Asa Norte, Brasília - DF',
        originLat: -15.76,
        originLng: -47.89,
      },
    });

    const [delCompleted, delPending, delFailed, delTenantB] = await Promise.all([
      prisma.delivery.create({
        data: {
          tenantId: tenantA.id,
          recipientName: 'Sabin — Via Brasil (Asa Sul)',
          addressText: 'SGAS 710/910 - Asa Sul, Brasília - DF',
          addressNormalized: normalizeAddress('SGAS 710/910 - Asa Sul, Brasília - DF'),
          lat: -15.8168,
          lng: -47.9165,
          orderCode: 'SAB-VB-2X78',
          productNotes: 'Carga: 2 X 78 kits',
          notes: 'Recepção técnica',
          status: 'COMPLETED',
          currentRouteId: routeA.id,
        },
      }),
      prisma.delivery.create({
        data: {
          tenantId: tenantA.id,
          recipientName: 'Sabin — Medical Center (716 Sul)',
          addressText: 'SHLS 716, Conj N - Asa Sul, Brasília - DF',
          addressNormalized: normalizeAddress('SHLS 716, Conj N - Asa Sul, Brasília - DF'),
          lat: -15.8271,
          lng: -47.9296,
          orderCode: 'SAB-MC-060',
          productNotes: 'Carga: 60 kits',
          status: 'IN_ROUTE',
          currentRouteId: routeA.id,
        },
      }),
      prisma.delivery.create({
        data: {
          tenantId: tenantA.id,
          recipientName: 'Sabin — Hospital DF Star',
          addressText: 'SGAS 914 - Asa Sul, Brasília - DF',
          addressNormalized: normalizeAddress('SGAS 914 - Asa Sul, Brasília - DF'),
          lat: -15.8235,
          lng: -47.9228,
          orderCode: 'SAB-DFS-036',
          productNotes: 'Carga: 36 kits',
          status: 'FAILED',
          currentRouteId: routeA.id,
        },
      }),
      prisma.delivery.create({
        data: {
          tenantId: tenantB.id,
          recipientName: 'Cliente Secreto B',
          addressText: 'W3 Norte, Brasília - DF',
          addressNormalized: normalizeAddress('W3 Norte, Brasília - DF'),
          lat: -15.76,
          lng: -47.89,
          status: 'IN_ROUTE',
          currentRouteId: routeB.id,
        },
      }),
    ]);

    await prisma.routeStop.createMany({
      data: [
        {
          tenantId: tenantA.id,
          routeId: routeA.id,
          deliveryId: delCompleted.id,
          sequenceOrder: 1,
          status: 'COMPLETED',
          receiverName: 'Camila',
          executedAt: new Date(),
        },
        {
          tenantId: tenantA.id,
          routeId: routeA.id,
          deliveryId: delPending.id,
          sequenceOrder: 2,
          status: 'PENDING',
        },
        {
          tenantId: tenantA.id,
          routeId: routeA.id,
          deliveryId: delFailed.id,
          sequenceOrder: 3,
          status: 'FAILED',
          failureReason: 'ESTABLISHMENT_CLOSED',
          executionNotes: 'Doca fechada para higienização',
          executedAt: new Date(),
        },
        {
          tenantId: tenantB.id,
          routeId: routeB.id,
          deliveryId: delTenantB.id,
          sequenceOrder: 1,
          status: 'PENDING',
        },
      ],
    });

    const loginRes = await request(app.server)
      .post('/api/auth/login')
      .send({ email: 'messias@livemap.local', password: 'Senha@123' });

    expect(loginRes.status).toBe(200);
    const cookie = loginRes.headers['set-cookie'];

    const res = await request(app.server)
      .get(`/api/dashboard/live-map?date=${targetDate}`)
      .set('Cookie', cookie);

    expect(res.status).toBe(200);
    expect(res.body.date).toBe(targetDate);
    expect(res.body.summary).toMatchObject({
      total: 3,
      completed: 1,
      pending: 1,
      issues: 1,
      geocodedCount: 3,
      routesCount: 1,
    });

    expect(res.body.deliveries).toHaveLength(3);
    expect(res.body.deliveries[0]).toMatchObject({
      mapNumber: 1,
      recipientName: 'Sabin — Via Brasil (Asa Sul)',
      mapStatus: 'COMPLETED',
      route: {
        id: routeA.id,
        title: 'Rota Sabin Asa Sul',
        driverName: 'Carlos Henrique',
        sequenceOrder: 1,
        totalStops: 3,
      },
    });
    expect(res.body.deliveries[0].distanceKm).toBeGreaterThan(10);
    expect(res.body.deliveries[1]).toMatchObject({
      mapNumber: 2,
      recipientName: 'Sabin — Medical Center (716 Sul)',
      mapStatus: 'PENDING',
    });
    expect(res.body.deliveries[2]).toMatchObject({
      mapNumber: 3,
      recipientName: 'Sabin — Hospital DF Star',
      mapStatus: 'ISSUE',
      description: {
        failureReason: 'ESTABLISHMENT_CLOSED',
        executionNotes: 'Doca fechada para higienização',
      },
    });

    // Isolamento multi-tenant garantido (RN-001)
    const names = res.body.deliveries.map((d: { recipientName: string }) => d.recipientName);
    expect(names).not.toContain('Cliente Secreto B');
  });
});
