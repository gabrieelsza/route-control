import { execSync } from 'node:child_process';
import type { FastifyInstance } from 'fastify';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { hashPassword } from '../../src/utils/password.js';

describe('Pacote 2 — Governança de Empresas, Gestores e Motoristas', () => {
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

  async function seedBase() {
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
        name: 'Messias Entregas',
        document: '12.345.678/0001-90',
        status: 'ACTIVE',
        defaultOriginAddress: 'Rua Base A, 100 - Centro',
      },
    });

    const tenantB = await prisma.tenant.create({
      data: {
        name: 'Outra Logística',
        document: '98.765.432/0001-10',
        status: 'ACTIVE',
        defaultOriginAddress: 'Av. Base B, 200',
      },
    });

    const managerA = await prisma.user.create({
      data: {
        tenantId: tenantA.id,
        name: 'Messias Gestor',
        email: 'messias@test.local',
        phone: '11999990001',
        passwordHash: pwd,
        role: 'MANAGER',
        active: true,
      },
    });

    const managerB = await prisma.user.create({
      data: {
        tenantId: tenantB.id,
        name: 'Gestor B',
        email: 'gestorb@test.local',
        passwordHash: pwd,
        role: 'MANAGER',
        active: true,
      },
    });

    const driverA = await prisma.user.create({
      data: {
        tenantId: tenantA.id,
        name: 'Carlos Silva',
        email: 'carlos@test.local',
        phone: '11988881111',
        vehicleInfo: 'Fiorino Branca • ABC-1234',
        passwordHash: pwd,
        role: 'DRIVER',
        active: true,
      },
    });

    const driverB = await prisma.user.create({
      data: {
        tenantId: tenantB.id,
        name: 'Pedro Beta',
        email: 'pedro@test.local',
        vehicleInfo: 'Moto CG • XYZ-9999',
        passwordHash: pwd,
        role: 'DRIVER',
        active: true,
      },
    });

    return { superAdmin, tenantA, tenantB, managerA, managerB, driverA, driverB };
  }

  async function loginAs(email: string, password = 'Senha@123') {
    const res = await request(app.server).post('/api/auth/login').send({ email, password });
    expect(res.status).toBe(200);
    return {
      cookie: res.headers['set-cookie'],
      body: res.body,
    };
  }

  it('não deve expor JWT no corpo JSON de login web padrão, mantendo cookie HttpOnly', async () => {
    await seedBase();

    const webLogin = await request(app.server)
      .post('/api/auth/login')
      .send({ email: 'messias@test.local', password: 'Senha@123' });

    expect(webLogin.status).toBe(200);
    expect(webLogin.body.token).toBeUndefined();
    expect(webLogin.body.user.email).toBe('messias@test.local');
    expect(webLogin.headers['set-cookie']).toBeDefined();

    const bearerLogin = await request(app.server)
      .post('/api/auth/login')
      .set('x-auth-client', 'bearer')
      .send({ email: 'messias@test.local', password: 'Senha@123' });

    expect(bearerLogin.status).toBe(200);
    expect(typeof bearerLogin.body.token).toBe('string');
  });

  it('RF-001 / RN-002: SUPER_ADMIN cria empresa + gestor inicial, edita, suspende e reativa preservando histórico', async () => {
    await seedBase();
    const { cookie: adminCookie } = await loginAs('admin@test.local');

    // Criar nova empresa + gestor inicial
    const createRes = await request(app.server)
      .post('/api/admin/tenants')
      .set('Cookie', adminCookie)
      .send({
        name: 'Expressão Sul Entregas',
        document: '44.555.666/0001-77',
        defaultOriginAddress: 'Av. Paulista, 500 - São Paulo',
        manager: {
          name: 'Ana Paula',
          email: 'ana@sul.local',
          password: 'SulPassword@1',
          phone: '11977776666',
        },
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.tenant.name).toBe('Expressão Sul Entregas');
    expect(createRes.body.tenant.status).toBe('ACTIVE');
    expect(createRes.body.manager.email).toBe('ana@sul.local');
    expect(createRes.body.manager.passwordHash).toBeUndefined();

    const tenantId = createRes.body.tenant.id as string;

    // E-mail duplicado rejeitado com 409
    const dupRes = await request(app.server)
      .post('/api/admin/tenants')
      .set('Cookie', adminCookie)
      .send({
        name: 'Outra Empresa',
        manager: {
          name: 'Outro Gestor',
          email: 'ana@sul.local',
          password: 'SulPassword@1',
        },
      });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('EMAIL_ALREADY_IN_USE');

    // Gestor recém-criado consegue logar
    const { cookie: anaCookie } = await loginAs('ana@sul.local', 'SulPassword@1');
    const companyCheck = await request(app.server)
      .get('/api/company')
      .set('Cookie', anaCookie);
    expect(companyCheck.status).toBe(200);
    expect(companyCheck.body.name).toBe('Expressão Sul Entregas');

    // Editar empresa
    const editRes = await request(app.server)
      .patch(`/api/admin/tenants/${tenantId}`)
      .set('Cookie', adminCookie)
      .send({
        name: 'Expressão Sul Logística',
        document: '44.555.666/0001-88',
      });
    expect(editRes.status).toBe(200);
    expect(editRes.body.tenant.name).toBe('Expressão Sul Logística');

    // Suspender empresa bloqueia sessão ativa e novo login
    const suspendRes = await request(app.server)
      .patch(`/api/admin/tenants/${tenantId}/status`)
      .set('Cookie', adminCookie)
      .send({ status: 'SUSPENDED' });
    expect(suspendRes.status).toBe(200);
    expect(suspendRes.body.tenant.status).toBe('SUSPENDED');

    const blockedSession = await request(app.server)
      .get('/api/company')
      .set('Cookie', anaCookie);
    expect(blockedSession.status).toBe(403);
    expect(blockedSession.body.error.code).toBe('TENANT_SUSPENDED');

    // Reativar empresa restaura acesso
    const reactivateRes = await request(app.server)
      .patch(`/api/admin/tenants/${tenantId}/status`)
      .set('Cookie', adminCookie)
      .send({ status: 'ACTIVE' });
    expect(reactivateRes.status).toBe(200);
    expect(reactivateRes.body.tenant.status).toBe('ACTIVE');

    const restoredSession = await request(app.server)
      .get('/api/company')
      .set('Cookie', anaCookie);
    expect(restoredSession.status).toBe(200);
  });

  it('RN-002: MANAGER e DRIVER não podem criar, editar ou suspender empresas', async () => {
    const { tenantA } = await seedBase();
    const { cookie: managerCookie } = await loginAs('messias@test.local');
    const { cookie: driverCookie } = await loginAs('carlos@test.local');

    const managerCreate = await request(app.server)
      .post('/api/admin/tenants')
      .set('Cookie', managerCookie)
      .send({
        name: 'Invasão',
        manager: { name: 'X', email: 'x@x.local', password: 'Password@1' },
      });
    expect(managerCreate.status).toBe(403);

    const managerSuspend = await request(app.server)
      .patch(`/api/admin/tenants/${tenantA.id}/status`)
      .set('Cookie', managerCookie)
      .send({ status: 'SUSPENDED' });
    expect(managerSuspend.status).toBe(403);

    const driverList = await request(app.server)
      .get('/api/admin/tenants')
      .set('Cookie', driverCookie);
    expect(driverList.status).toBe(403);
  });

  it('RF-003: Gestor atualiza endereço base e gerencia gestores sem permitir desativar o último gestor ativo', async () => {
    const { managerA, managerB } = await seedBase();
    const { cookie: managerCookie } = await loginAs('messias@test.local');

    // Atualiza dados e endereço padrão da empresa
    const patchCompany = await request(app.server)
      .patch('/api/company')
      .set('Cookie', managerCookie)
      .send({
        name: 'Messias Entregas Rápidas',
        defaultOriginAddress: 'Av. das Nações, 900 - Galpão 2',
      });
    expect(patchCompany.status).toBe(200);
    expect(patchCompany.body.name).toBe('Messias Entregas Rápidas');
    expect(patchCompany.body.defaultOriginAddress).toBe('Av. das Nações, 900 - Galpão 2');

    // Tentar desativar o único gestor ativo deve retornar 409 LAST_ACTIVE_MANAGER
    const disableLast = await request(app.server)
      .patch(`/api/company/managers/${managerA.id}`)
      .set('Cookie', managerCookie)
      .send({ active: false });
    expect(disableLast.status).toBe(409);
    expect(disableLast.body.error.code).toBe('LAST_ACTIVE_MANAGER');

    // Criar segundo gestor auxiliar
    const createAux = await request(app.server)
      .post('/api/company/managers')
      .set('Cookie', managerCookie)
      .send({
        name: 'Fernanda Auxiliar',
        email: 'fernanda@test.local',
        password: 'AuxPassword@1',
        phone: '11966665555',
      });
    expect(createAux.status).toBe(201);
    const auxId = createAux.body.manager.id as string;

    // Listar gestores retorna apenas os da Empresa A
    const listManagers = await request(app.server)
      .get('/api/company/managers')
      .set('Cookie', managerCookie);
    expect(listManagers.status).toBe(200);
    expect(listManagers.body.items).toHaveLength(2);
    expect(listManagers.body.items.some((m: { id: string }) => m.id === managerB.id)).toBe(false);

    // Agora é possível desativar o segundo gestor
    const disableAux = await request(app.server)
      .patch(`/api/company/managers/${auxId}`)
      .set('Cookie', managerCookie)
      .send({ active: false });
    expect(disableAux.status).toBe(200);
    expect(disableAux.body.manager.active).toBe(false);

    // Tentativa cross-tenant de editar gestor de outra empresa retorna 404
    const crossTenantPatch = await request(app.server)
      .patch(`/api/company/managers/${managerB.id}`)
      .set('Cookie', managerCookie)
      .send({ name: 'Hackeado' });
    expect(crossTenantPatch.status).toBe(404);
  });

  it('RF-004 / RN-003: Gestor cadastra, filtra, edita e desativa motorista recebendo alerta de rotas ativas e preservando histórico', async () => {
    const { tenantA, driverA, driverB } = await seedBase();
    const { cookie: managerCookie } = await loginAs('messias@test.local');

    // Criar rota PUBLISHED, rota IN_PROGRESS, rota DRAFT e rota COMPLETED para driverA
    await prisma.route.createMany({
      data: [
        {
          tenantId: tenantA.id,
          driverId: driverA.id,
          title: 'Turno Manhã - Centro',
          routeDate: '2026-11-30',
          status: 'IN_PROGRESS',
          originAddress: 'Rua Base A, 100',
        },
        {
          tenantId: tenantA.id,
          driverId: driverA.id,
          title: 'Turno Tarde - Zona Sul',
          routeDate: '2026-11-30',
          status: 'PUBLISHED',
          originAddress: 'Rua Base A, 100',
        },
        {
          tenantId: tenantA.id,
          driverId: driverA.id,
          title: 'Rascunho Amanhã',
          routeDate: '2026-12-01',
          status: 'DRAFT',
          originAddress: 'Rua Base A, 100',
        },
        {
          tenantId: tenantA.id,
          driverId: driverA.id,
          title: 'Histórico Ontem',
          routeDate: '2026-11-29',
          status: 'COMPLETED',
          originAddress: 'Rua Base A, 100',
        },
      ],
    });

    // Cadastrar novo motorista
    const createDriverRes = await request(app.server)
      .post('/api/drivers')
      .set('Cookie', managerCookie)
      .send({
        name: 'João Moto',
        email: 'joao@test.local',
        password: 'MotoPassword@1',
        phone: '11955554444',
        vehicleInfo: 'Honda CG 160 • DEF-5678',
      });
    expect(createDriverRes.status).toBe(201);
    expect(createDriverRes.body.driver.vehicleInfo).toBe('Honda CG 160 • DEF-5678');

    // Editar motorista
    const editDriverRes = await request(app.server)
      .patch(`/api/drivers/${driverA.id}`)
      .set('Cookie', managerCookie)
      .send({ vehicleInfo: 'Fiorino Prata • NEW-2026' });
    expect(editDriverRes.status).toBe(200);
    expect(editDriverRes.body.driver.vehicleInfo).toBe('Fiorino Prata • NEW-2026');

    // Desativar motorista com rotas ativas retorna activeRoutesWarning (apenas PUBLISHED e IN_PROGRESS)
    const disableRes = await request(app.server)
      .patch(`/api/drivers/${driverA.id}/status`)
      .set('Cookie', managerCookie)
      .send({ active: false });

    expect(disableRes.status).toBe(200);
    expect(disableRes.body.driver.active).toBe(false);
    expect(disableRes.body.activeRoutesWarning).toHaveLength(2);
    expect(
      disableRes.body.activeRoutesWarning.map((r: { status: string }) => r.status).sort()
    ).toEqual(['IN_PROGRESS', 'PUBLISHED']);

    // Motorista desativado perde acesso imediato ao login
    const loginDisabled = await request(app.server)
      .post('/api/auth/login')
      .send({ email: 'carlos@test.local', password: 'Senha@123' });
    expect(loginDisabled.status).toBe(403);
    expect(loginDisabled.body.error.code).toBe('USER_INACTIVE');

    // Filtro ?active=true oculta motorista desativado (RN-003)
    const activeOnlyRes = await request(app.server)
      .get('/api/drivers?active=true')
      .set('Cookie', managerCookie);
    expect(activeOnlyRes.status).toBe(200);
    expect(activeOnlyRes.body.items).toHaveLength(1);
    expect(activeOnlyRes.body.items[0].email).toBe('joao@test.local');

    // Histórico de rotas do motorista desativado permanece íntegro
    const routesPersisted = await prisma.route.count({
      where: { tenantId: tenantA.id, driverId: driverA.id },
    });
    expect(routesPersisted).toBe(4);

    // Reativar motorista limpa warning e devolve acesso
    const reactivateRes = await request(app.server)
      .patch(`/api/drivers/${driverA.id}/status`)
      .set('Cookie', managerCookie)
      .send({ active: true });
    expect(reactivateRes.status).toBe(200);
    expect(reactivateRes.body.driver.active).toBe(true);
    expect(reactivateRes.body.activeRoutesWarning).toEqual([]);

    // Isolamento cross-tenant: Gestor A não edita nem altera status de driverB
    const crossEdit = await request(app.server)
      .patch(`/api/drivers/${driverB.id}`)
      .set('Cookie', managerCookie)
      .send({ name: 'Invadido' });
    expect(crossEdit.status).toBe(404);

    const crossStatus = await request(app.server)
      .patch(`/api/drivers/${driverB.id}/status`)
      .set('Cookie', managerCookie)
      .send({ active: false });
    expect(crossStatus.status).toBe(404);
  });
});
