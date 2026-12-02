import { execSync } from 'node:child_process';
import type { FastifyInstance } from 'fastify';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { hashPassword } from '../../src/utils/password.js';

describe('Pacote 1 — Autenticação, RBAC e Isolamento Multi-Tenant', () => {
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
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  async function seedTwoTenants() {
    const pwd = await hashPassword('Senha@123');

    const superAdmin = await prisma.user.create({
      data: {
        name: 'Super Admin',
        email: 'admin@test.local',
        passwordHash: pwd,
        role: 'SUPER_ADMIN',
        active: true,
      },
    });

    const tenantA = await prisma.tenant.create({
      data: {
        name: 'Empresa Alpha',
        status: 'ACTIVE',
        defaultOriginAddress: 'Av. Alpha, 100',
      },
    });

    const tenantB = await prisma.tenant.create({
      data: {
        name: 'Empresa Beta',
        status: 'ACTIVE',
        defaultOriginAddress: 'Av. Beta, 200',
      },
    });

    const managerA = await prisma.user.create({
      data: {
        tenantId: tenantA.id,
        name: 'Gestor Alpha',
        email: 'gestor.a@test.local',
        passwordHash: pwd,
        role: 'MANAGER',
        active: true,
      },
    });

    const driverA = await prisma.user.create({
      data: {
        tenantId: tenantA.id,
        name: 'Motorista Alpha',
        email: 'driver.a@test.local',
        passwordHash: pwd,
        role: 'DRIVER',
        active: true,
      },
    });

    const driverB = await prisma.user.create({
      data: {
        tenantId: tenantB.id,
        name: 'Motorista Beta',
        email: 'driver.b@test.local',
        passwordHash: pwd,
        role: 'DRIVER',
        active: true,
      },
    });

    const routeAPublished = await prisma.route.create({
      data: {
        tenantId: tenantA.id,
        driverId: driverA.id,
        title: 'Rota Alpha Liberada',
        routeDate: '2026-11-30',
        status: 'PUBLISHED',
        originAddress: 'Av. Alpha, 100',
      },
    });

    const routeADraft = await prisma.route.create({
      data: {
        tenantId: tenantA.id,
        driverId: driverA.id,
        title: 'Rota Alpha Rascunho',
        routeDate: '2026-11-30',
        status: 'DRAFT',
        originAddress: 'Av. Alpha, 100',
      },
    });

    const routeBPublished = await prisma.route.create({
      data: {
        tenantId: tenantB.id,
        driverId: driverB.id,
        title: 'Rota Beta Liberada',
        routeDate: '2026-11-30',
        status: 'PUBLISHED',
        originAddress: 'Av. Beta, 200',
      },
    });

    return {
      superAdmin,
      tenantA,
      tenantB,
      managerA,
      driverA,
      driverB,
      routeAPublished,
      routeADraft,
      routeBPublished,
    };
  }

  it('deve responder 200 no healthcheck', async () => {
    const res = await request(app.server).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('deve bloquear acesso sem sessão com 401 (RNF-001)', async () => {
    const res = await request(app.server).get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('deve autenticar com cookie HttpOnly + SameSite=Lax e retornar /api/auth/me (RF-002)', async () => {
    await seedTwoTenants();

    const loginRes = await request(app.server)
      .post('/api/auth/login')
      .send({ email: 'gestor.a@test.local', password: 'Senha@123' });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.role).toBe('MANAGER');
    expect(loginRes.body.user.tenantName).toBe('Empresa Alpha');

    const setCookieHeader = loginRes.headers['set-cookie'];
    expect(setCookieHeader).toBeDefined();
    const rawCookie = Array.isArray(setCookieHeader) ? setCookieHeader[0] : setCookieHeader;
    expect(rawCookie).toContain('rotas_token=');
    expect(rawCookie).toContain('HttpOnly');
    expect(rawCookie).toContain('SameSite=Lax');

    const meRes = await request(app.server)
      .get('/api/auth/me')
      .set('Cookie', rawCookie);

    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('gestor.a@test.local');
    expect(meRes.body.tenant.name).toBe('Empresa Alpha');
  });

  it('deve rejeitar login com senha incorreta retornando 401', async () => {
    await seedTwoTenants();

    const res = await request(app.server)
      .post('/api/auth/login')
      .send({ email: 'gestor.a@test.local', password: 'Errada@999' });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('deve bloquear imediatamente usuário desativado no login e em sessão ativa (RN-003)', async () => {
    const { driverA } = await seedTwoTenants();

    const loginRes = await request(app.server)
      .post('/api/auth/login')
      .send({ email: 'driver.a@test.local', password: 'Senha@123' });
    const cookie = loginRes.headers['set-cookie'];

    await prisma.user.update({
      where: { id: driverA.id },
      data: { active: false },
    });

    const activeSessionRes = await request(app.server)
      .get('/api/driver/routes')
      .set('Cookie', cookie);
    expect(activeSessionRes.status).toBe(403);
    expect(activeSessionRes.body.error.code).toBe('USER_INACTIVE');

    const retryLogin = await request(app.server)
      .post('/api/auth/login')
      .send({ email: 'driver.a@test.local', password: 'Senha@123' });
    expect(retryLogin.status).toBe(403);
    expect(retryLogin.body.error.code).toBe('USER_INACTIVE');
  });

  it('deve bloquear imediatamente usuários de empresa suspensa preservando dados (RN-002)', async () => {
    const { tenantA } = await seedTwoTenants();

    const loginRes = await request(app.server)
      .post('/api/auth/login')
      .send({ email: 'gestor.a@test.local', password: 'Senha@123' });
    const cookie = loginRes.headers['set-cookie'];

    await prisma.tenant.update({
      where: { id: tenantA.id },
      data: { status: 'SUSPENDED' },
    });

    const sessionRes = await request(app.server)
      .get('/api/company')
      .set('Cookie', cookie);
    expect(sessionRes.status).toBe(403);
    expect(sessionRes.body.error.code).toBe('TENANT_SUSPENDED');

    const persistedRoutes = await prisma.route.count({ where: { tenantId: tenantA.id } });
    expect(persistedRoutes).toBe(2);
  });

  it('deve aplicar RBAC estrito entre SUPER_ADMIN, MANAGER e DRIVER (RF-002)', async () => {
    await seedTwoTenants();

    const adminLogin = await request(app.server)
      .post('/api/auth/login')
      .send({ email: 'admin@test.local', password: 'Senha@123' });
    const managerLogin = await request(app.server)
      .post('/api/auth/login')
      .send({ email: 'gestor.a@test.local', password: 'Senha@123' });
    const driverLogin = await request(app.server)
      .post('/api/auth/login')
      .send({ email: 'driver.a@test.local', password: 'Senha@123' });

    const adminCookie = adminLogin.headers['set-cookie'];
    const managerCookie = managerLogin.headers['set-cookie'];
    const driverCookie = driverLogin.headers['set-cookie'];

    expect((await request(app.server).get('/api/admin/tenants').set('Cookie', adminCookie)).status).toBe(200);
    expect((await request(app.server).get('/api/admin/tenants').set('Cookie', managerCookie)).status).toBe(403);
    expect((await request(app.server).get('/api/admin/tenants').set('Cookie', driverCookie)).status).toBe(403);

    expect((await request(app.server).get('/api/company').set('Cookie', managerCookie)).status).toBe(200);
    expect((await request(app.server).get('/api/company').set('Cookie', adminCookie)).status).toBe(403);
    expect((await request(app.server).get('/api/company').set('Cookie', driverCookie)).status).toBe(403);

    expect((await request(app.server).get('/api/driver/routes').set('Cookie', driverCookie)).status).toBe(200);
    expect((await request(app.server).get('/api/driver/routes').set('Cookie', managerCookie)).status).toBe(403);
  });

  it('deve garantir isolamento cross-tenant e ocultar rotas DRAFT do motorista (RN-001, RN-009)', async () => {
    const { routeAPublished, routeADraft, routeBPublished } = await seedTwoTenants();

    const driverALogin = await request(app.server)
      .post('/api/auth/login')
      .send({ email: 'driver.a@test.local', password: 'Senha@123' });
    const driverACookie = driverALogin.headers['set-cookie'];

    // Lista apenas PUBLISHED da própria empresa (oculta DRAFT e oculta Empresa Beta)
    const listRes = await request(app.server)
      .get('/api/driver/routes')
      .set('Cookie', driverACookie);

    expect(listRes.status).toBe(200);
    expect(listRes.body.items).toHaveLength(1);
    expect(listRes.body.items[0].id).toBe(routeAPublished.id);

    // Tentativa de ler DRAFT própria pelo ID retorna 404
    const draftRes = await request(app.server)
      .get(`/api/driver/routes/${routeADraft.id}`)
      .set('Cookie', driverACookie);
    expect(draftRes.status).toBe(404);

    // Tentativa de acesso cross-tenant à rota publicada da Empresa Beta retorna 404
    const crossTenantRes = await request(app.server)
      .get(`/api/driver/routes/${routeBPublished.id}`)
      .set('Cookie', driverACookie);
    expect(crossTenantRes.status).toBe(404);
  });
});
