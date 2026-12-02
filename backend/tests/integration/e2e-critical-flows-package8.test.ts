import { execSync } from 'node:child_process';
import { Writable } from 'node:stream';
import type { FastifyInstance } from 'fastify';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { clearAllLoginRateLimits } from '../../src/middlewares/loginRateLimit.js';
import { sseHub } from '../../src/services/sseHub.js';
import { hashPassword } from '../../src/utils/password.js';

describe('Pacote 8 (E2E & Hardening) — Fluxos Críticos BRD §6 e RNFs (RNF-001..RNF-006)', () => {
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
    clearAllLoginRateLimits();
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
    clearAllLoginRateLimits();
    await app.close();
    await prisma.$disconnect();
  });

  async function loginAsCookie(email: string, password: string): Promise<string[]> {
    const res = await request(app.server)
      .post('/api/auth/login')
      .send({ email, password })
      .expect(200);

    // Hardening web: não expõe token bruto sem header X-Auth-Client: bearer
    expect(res.body.token).toBeUndefined();
    const cookies = res.headers['set-cookie'];
    expect(Array.isArray(cookies) && cookies.length > 0).toBe(true);
    return cookies as unknown as string[];
  }

  it('Fluxos Críticos 1 e 2 (BRD §6.1 e §6.2): onboarding, importação pré-validada, otimização, execução fora de ordem, painel e histórico + isolamento cross-tenant', async () => {
    const pwdHash = await hashPassword('Admin@123');
    await prisma.user.create({
      data: {
        name: 'Administrador Geral',
        email: 'admin@e2e.local',
        passwordHash: pwdHash,
        role: 'SUPER_ADMIN',
        active: true,
      },
    });

    // 1. SUPER_ADMIN cria Empresa A + Gestor inicial e Empresa B (para validar isolamento cross-tenant)
    const adminCookie = await loginAsCookie('admin@e2e.local', 'Admin@123');

    const createTenantA = await request(app.server)
      .post('/api/admin/tenants')
      .set('Cookie', adminCookie)
      .send({
        name: 'Messias Entregas E2E',
        document: '12.345.678/0001-99',
        manager: {
          name: 'Messias Gestor',
          email: 'messias@e2e.local',
          password: 'Password@123',
          phone: '11999990001',
        },
      })
      .expect(201);
    expect(createTenantA.body.tenant.status).toBe('ACTIVE');

    await request(app.server)
      .post('/api/admin/tenants')
      .set('Cookie', adminCookie)
      .send({
        name: 'Empresa Concorrente B',
        manager: {
          name: 'Gestor B',
          email: 'gestorb@e2e.local',
          password: 'Password@123',
        },
      })
      .expect(201);

    // 2. Gestor A configura endereço base e cadastra motorista
    const managerACookie = await loginAsCookie('messias@e2e.local', 'Password@123');
    const managerBCookie = await loginAsCookie('gestorb@e2e.local', 'Password@123');

    const companyRes = await request(app.server)
      .patch('/api/company')
      .set('Cookie', managerACookie)
      .send({
        defaultOriginAddress: 'Av. Paulista, 1000 - São Paulo - SP',
      })
      .expect(200);
    expect(companyRes.body.defaultOriginLat).not.toBeNull();

    const driverRes = await request(app.server)
      .post('/api/drivers')
      .set('Cookie', managerACookie)
      .send({
        name: 'Carlos Motorista',
        email: 'carlos@e2e.local',
        password: 'Password@123',
        phone: '11988887777',
        vehicleInfo: 'Fiorino Branca • ABC-1D23',
      })
      .expect(201);
    const driverId = driverRes.body.driver.id as string;

    // 3. Importação CSV em 2 fases (RN-005): 2 válidas + 1 inválida
    const csvContent = [
      'endereco,destinatario,telefone,pedido,observacoes',
      '"Rua Augusta, 500 - São Paulo - SP",Ana Paula,11911112222,PED-101,Portaria lateral',
      '"Rua Vergueiro, 1200 - São Paulo - SP",Bruno Lima,11922223333,PED-102,Ligar ao chegar',
      '"",Sem Endereço,,,Linha inválida',
    ].join('\n');

    const validateRes = await request(app.server)
      .post('/api/deliveries/import/validate')
      .set('Cookie', managerACookie)
      .attach('file', Buffer.from(csvContent, 'utf-8'), {
        filename: 'entregas.csv',
        contentType: 'text/csv',
      })
      .expect(200);

    expect(validateRes.body.summary).toEqual({ total: 3, valid: 2, invalid: 1 });
    // RN-005: nada gravado antes da confirmação
    expect(await prisma.delivery.count()).toBe(0);

    const validRows = (
      validateRes.body.rows as Array<{
        valid: boolean;
        data: {
          recipientName: string;
          addressText: string;
          recipientPhone: string | null;
          orderCode: string | null;
          notes: string | null;
        };
        geocode: { lat: number; lng: number } | null;
      }>
    )
      .filter((r) => r.valid)
      .map((r) => ({
        ...r.data,
        lat: r.geocode?.lat ?? null,
        lng: r.geocode?.lng ?? null,
      }));

    const confirmRes = await request(app.server)
      .post('/api/deliveries/import/confirm')
      .set('Cookie', managerACookie)
      .send({ rows: validRows })
      .expect(201);
    expect(confirmRes.body.createdCount).toBe(2);

    // Cadastro manual complementar (RF-005)
    const manualRes = await request(app.server)
      .post('/api/deliveries')
      .set('Cookie', managerACookie)
      .send({
        recipientName: 'Carla Souza',
        addressText: 'Rua da Consolação, 2200 - São Paulo - SP',
        orderCode: 'PED-103',
      })
      .expect(201);

    const deliveryIds = [
      ...(confirmRes.body.items as Array<{ id: string }>).map((d) => d.id),
      manualRes.body.delivery.id as string,
    ];

    // 4. Gestor cria rota em DRAFT, otimiza, ajusta ordem manual e publica
    const today = '2026-11-30';
    const routeRes = await request(app.server)
      .post('/api/routes')
      .set('Cookie', managerACookie)
      .send({
        title: 'Turno Manhã — Centro E2E',
        routeDate: today,
        driverId,
        deliveryIds,
      })
      .expect(201);
    const routeId = routeRes.body.route.id as string;
    expect(routeRes.body.route.status).toBe('DRAFT');
    expect(routeRes.body.route.returnToBase).toBe(false);

    // Motorista ainda NÃO enxerga rota em DRAFT (RN-009)
    const driverCookie = await loginAsCookie('carlos@e2e.local', 'Password@123');
    const driverDraftCheck = await request(app.server)
      .get('/api/driver/routes')
      .set('Cookie', driverCookie)
      .expect(200);
    expect(driverDraftCheck.body.items).toHaveLength(0);

    // Otimização + Reordenação manual + Publicação
    const optRes = await request(app.server)
      .post(`/api/routes/${routeId}/optimize`)
      .set('Cookie', managerACookie)
      .expect(200);
    expect(optRes.body.stops).toHaveLength(3);
    expect(optRes.body.route.estimatedDistanceMeters).toBeGreaterThan(0);

    const optimizedStopIds = (optRes.body.stops as Array<{ id: string }>).map((s) => s.id);
    const manualOrder = [optimizedStopIds[1], optimizedStopIds[0], optimizedStopIds[2]];

    await request(app.server)
      .patch(`/api/routes/${routeId}/stops/reorder`)
      .set('Cookie', managerACookie)
      .send({ orderedStopIds: manualOrder })
      .expect(200);

    await request(app.server)
      .post(`/api/routes/${routeId}/publish`)
      .set('Cookie', managerACookie)
      .expect(200);

    // RN-001: Empresa B não acessa rota nem entregas da Empresa A
    await request(app.server)
      .get(`/api/routes/${routeId}`)
      .set('Cookie', managerBCookie)
      .expect(404);

    // 5. Motorista vê rota publicada, inicia, conclui fora de ordem (#2 -> #1 -> #3) e encerra
    const driverRoutesRes = await request(app.server)
      .get('/api/driver/routes')
      .set('Cookie', driverCookie)
      .expect(200);
    expect(driverRoutesRes.body.items).toHaveLength(1);
    expect(driverRoutesRes.body.items[0].id).toBe(routeId);

    const startRes = await request(app.server)
      .post(`/api/driver/routes/${routeId}/start`)
      .set('Cookie', driverCookie)
      .expect(200);
    expect(startRes.body.route.status).toBe('IN_PROGRESS');

    const activeStops = startRes.body.stops as Array<{ id: string; sequenceOrder: number }>;
    // Conclui parada #2 primeiro (RN-012)
    await request(app.server)
      .post(`/api/driver/routes/${routeId}/stops/${activeStops[1].id}/complete`)
      .set('Cookie', driverCookie)
      .send({ receiverName: 'Porteiro José', executionNotes: 'Entregue sem avarias' })
      .expect(200);

    await request(app.server)
      .post(`/api/driver/routes/${routeId}/stops/${activeStops[0].id}/complete`)
      .set('Cookie', driverCookie)
      .send({})
      .expect(200);

    await request(app.server)
      .post(`/api/driver/routes/${routeId}/stops/${activeStops[2].id}/complete`)
      .set('Cookie', driverCookie)
      .send({})
      .expect(200);

    const finishRes = await request(app.server)
      .post(`/api/driver/routes/${routeId}/finish`)
      .set('Cookie', driverCookie)
      .expect(200);
    expect(finishRes.body.route.status).toBe('COMPLETED');

    // 6. Painel consolidado do dia + Histórico com logs de auditoria
    const dashRes = await request(app.server)
      .get(`/api/dashboard/today?date=${today}`)
      .set('Cookie', managerACookie)
      .expect(200);

    expect(dashRes.body.totals.totalDeliveries).toBe(3);
    expect(dashRes.body.totals.completed).toBe(3);
    expect(dashRes.body.totals.pending).toBe(0);
    expect(dashRes.body.totals.failed).toBe(0);
    expect(dashRes.body.byDriver).toHaveLength(1);
    expect(dashRes.body.byDriver[0].driverName).toBe('Carlos Motorista');

    const historyRes = await request(app.server)
      .get(`/api/history/routes?dateFrom=${today}&dateTo=${today}&driverId=${driverId}`)
      .set('Cookie', managerACookie)
      .expect(200);
    expect(historyRes.body.items).toHaveLength(1);

    const historyDetailRes = await request(app.server)
      .get(`/api/history/routes/${routeId}`)
      .set('Cookie', managerACookie)
      .expect(200);
    expect(historyDetailRes.body.stops).toHaveLength(3);
    expect(historyDetailRes.body.logs.length).toBeGreaterThanOrEqual(3);
  });

  it('Fluxo Crítico 3 (BRD §6.3): ocorrências RN-014, reversão RN-015, urgência, proteção COMPLETED RN-011, troca de motorista, encerramento manual RN-016 e reagendamento RN-013', async () => {
    const pwdHash = await hashPassword('Password@123');

    const tenant = await prisma.tenant.create({
      data: {
        name: 'Operação Exceções',
        status: 'ACTIVE',
        defaultOriginAddress: 'Av. Paulista, 1000 - São Paulo - SP',
        defaultOriginLat: -23.5614,
        defaultOriginLng: -46.6559,
      },
    });

    await prisma.user.create({
      data: {
        tenantId: tenant.id,
        name: 'Gestor Exceções',
        email: 'gestor@exc.local',
        passwordHash: pwdHash,
        role: 'MANAGER',
        active: true,
      },
    });

    const driver1 = await prisma.user.create({
      data: {
        tenantId: tenant.id,
        name: 'Motorista Um',
        email: 'drv1@exc.local',
        passwordHash: pwdHash,
        role: 'DRIVER',
        active: true,
      },
    });

    const driver2 = await prisma.user.create({
      data: {
        tenantId: tenant.id,
        name: 'Motorista Dois',
        email: 'drv2@exc.local',
        passwordHash: pwdHash,
        role: 'DRIVER',
        active: true,
      },
    });

    const managerCookie = await loginAsCookie('gestor@exc.local', 'Password@123');
    const driver1Cookie = await loginAsCookie('drv1@exc.local', 'Password@123');
    const driver2Cookie = await loginAsCookie('drv2@exc.local', 'Password@123');

    // Criar 4 entregas (3 na rota inicial + 1 urgente)
    const createdDeliveries: string[] = [];
    for (let i = 1; i <= 4; i++) {
      const res = await request(app.server)
        .post('/api/deliveries')
        .set('Cookie', managerCookie)
        .send({
          recipientName: `Cliente ${i}`,
          addressText: `Rua Exemplo ${i * 100}, São Paulo - SP`,
        })
        .expect(201);
      createdDeliveries.push(res.body.delivery.id as string);
    }

    const createRouteRes = await request(app.server)
      .post('/api/routes')
      .set('Cookie', managerCookie)
      .send({
        title: 'Rota Imprevistos',
        routeDate: '2026-11-30',
        driverId: driver1.id,
        deliveryIds: createdDeliveries.slice(0, 3),
      })
      .expect(201);
    const routeId = createRouteRes.body.route.id as string;

    await request(app.server)
      .post(`/api/routes/${routeId}/publish`)
      .set('Cookie', managerCookie)
      .expect(200);

    const startRes = await request(app.server)
      .post(`/api/driver/routes/${routeId}/start`)
      .set('Cookie', driver1Cookie)
      .expect(200);
    const stops = startRes.body.stops as Array<{ id: string; deliveryId: string }>;

    // RN-014: OTHER sem observação é rejeitado
    await request(app.server)
      .post(`/api/driver/routes/${routeId}/stops/${stops[0].id}/fail`)
      .set('Cookie', driver1Cookie)
      .send({ failureReason: 'OTHER', executionNotes: '' })
      .expect(400);

    // RN-014: OTHER com observação válida funciona
    await request(app.server)
      .post(`/api/driver/routes/${routeId}/stops/${stops[0].id}/fail`)
      .set('Cookie', driver1Cookie)
      .send({ failureReason: 'OTHER', executionNotes: 'Rua bloqueada por obra da prefeitura' })
      .expect(200);

    // RN-015: marcação por engano em stops[1] seguida de reversão para PENDING
    await request(app.server)
      .post(`/api/driver/routes/${routeId}/stops/${stops[1].id}/complete`)
      .set('Cookie', driver1Cookie)
      .send({ receiverName: 'Engano' })
      .expect(200);

    await request(app.server)
      .post(`/api/driver/routes/${routeId}/stops/${stops[1].id}/revert`)
      .set('Cookie', driver1Cookie)
      .send({ targetStatus: 'PENDING', executionNotes: 'Marcada na parada errada' })
      .expect(200);

    // Motorista 1 conclui stops[2] de verdade
    await request(app.server)
      .post(`/api/driver/routes/${routeId}/stops/${stops[2].id}/complete`)
      .set('Cookie', driver1Cookie)
      .send({ receiverName: 'Recebedor Oficial' })
      .expect(200);

    // Gestor inclui entrega urgente #4 na rota em andamento (RF-011)
    await request(app.server)
      .post(`/api/routes/${routeId}/stops`)
      .set('Cookie', managerCookie)
      .send({ deliveryId: createdDeliveries[3] })
      .expect(201);

    // RN-011: Gestor tenta remover parada já concluída -> 409 COMPLETED_STOP_LOCKED
    const lockedRes = await request(app.server)
      .delete(`/api/routes/${routeId}/stops/${stops[2].id}`)
      .set('Cookie', managerCookie)
      .expect(409);
    expect(lockedRes.body.error.code).toBe('COMPLETED_STOP_LOCKED');

    // RN-011: Troca de motorista preserva completedByDriverId original e transfere rota ao driver2
    await request(app.server)
      .patch(`/api/routes/${routeId}/driver`)
      .set('Cookie', managerCookie)
      .send({ driverId: driver2.id })
      .expect(200);

    const driver2Routes = await request(app.server)
      .get('/api/driver/routes')
      .set('Cookie', driver2Cookie)
      .expect(200);
    expect(driver2Routes.body.items).toHaveLength(1);
    expect(driver2Routes.body.items[0].id).toBe(routeId);

    const persistedCompletedStop = await prisma.routeStop.findUnique({ where: { id: stops[2].id } });
    expect(persistedCompletedStop?.completedByDriverId).toBe(driver1.id);

    // RN-016: Encerramento manual pelo gestor devolve pendentes ao pool e libera FAILED para reagendamento
    await request(app.server)
      .post(`/api/routes/${routeId}/close`)
      .set('Cookie', managerCookie)
      .send({ reason: 'Quebra de veículo' })
      .expect(200);

    // RN-015: Após encerramento, motorista não pode reverter parada (409 ROUTE_CLOSED)
    const closedRevert = await request(app.server)
      .post(`/api/driver/routes/${routeId}/stops/${stops[2].id}/revert`)
      .set('Cookie', driver2Cookie)
      .send({ targetStatus: 'PENDING' })
      .expect(409);
    expect(closedRevert.body.error.code).toBe('ROUTE_CLOSED');

    // Entrega pendente (createdDeliveries[1]) voltou ao pool livre e FAILED (createdDeliveries[0]) pode ser reagendada
    const deliveryFailed = await prisma.delivery.findUnique({ where: { id: createdDeliveries[0] } });
    const deliveryPending = await prisma.delivery.findUnique({ where: { id: createdDeliveries[1] } });
    expect(deliveryFailed?.status).toBe('FAILED');
    expect(deliveryFailed?.currentRouteId).toBeNull();
    expect(deliveryPending?.status).toBe('PENDING');
    expect(deliveryPending?.currentRouteId).toBeNull();

    // RN-013: Gestor reagenda a entrega FAILED em nova rota preservando a tentativa anterior
    const rescheduleRoute = await request(app.server)
      .post('/api/routes')
      .set('Cookie', managerCookie)
      .send({
        title: 'Reagendamento Dia Seguinte',
        routeDate: '2026-12-01',
        driverId: driver2.id,
        deliveryIds: [createdDeliveries[0], createdDeliveries[1]],
      })
      .expect(201);
    expect(rescheduleRoute.body.stops).toHaveLength(2);
  });

  it('Hardening HTTP, Rate Limit e Error Handling padronizado (RNF-001)', async () => {
    // 1. Cabeçalhos de segurança + Cache-Control: no-store
    const healthRes = await request(app.server).get('/api/health').expect(200);
    expect(healthRes.headers['x-content-type-options']).toBe('nosniff');
    expect(healthRes.headers['x-frame-options']).toBe('DENY');
    expect(healthRes.headers['cache-control']).toBe('no-store');

    // 2. 404 padronizado
    const notFoundRes = await request(app.server).get('/api/rota-inexistente').expect(404);
    expect(notFoundRes.body.error.code).toBe('NOT_FOUND');

    // 3. 400 padronizado para JSON malformado
    const malformedRes = await request(app.server)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{json-invalido')
      .expect(400);
    expect(malformedRes.body.error.code).toBe('INVALID_REQUEST');

    // 4. Rate limit contra força bruta no login (após 15 tentativas falhas -> 429)
    for (let i = 0; i < 15; i++) {
      await request(app.server)
        .post('/api/auth/login')
        .send({ email: 'alvo@bruteforce.local', password: 'errada' })
        .expect(401);
    }
    const blockedRes = await request(app.server)
      .post('/api/auth/login')
      .send({ email: 'alvo@bruteforce.local', password: 'errada' })
      .expect(429);
    expect(blockedRes.body.error.code).toBe('TOO_MANY_REQUESTS');
  });

  it('Observabilidade Pino JSON e Privacidade LGPD sem vazamento de PII nos logs e no geocode_cache (RNF-002, RNF-004)', async () => {
    const capturedLines: string[] = [];
    const logStream = new Writable({
      write(chunk, _encoding, callback) {
        capturedLines.push(chunk.toString('utf-8'));
        callback();
      },
    });

    const loggedApp = buildApp({ logStream });
    await loggedApp.ready();

    try {
      const pwd = 'SuperSecretPassword@999';
      const pwdHash = await hashPassword(pwd);
      const tenant = await prisma.tenant.create({
        data: { name: 'Tenant Logs', status: 'ACTIVE' },
      });
      const manager = await prisma.user.create({
        data: {
          tenantId: tenant.id,
          name: 'Gestor Logs',
          email: 'logs@rnf.local',
          passwordHash: pwdHash,
          role: 'MANAGER',
          active: true,
        },
      });

      const loginRes = await request(loggedApp.server)
        .post('/api/auth/login')
        .send({ email: 'logs@rnf.local', password: pwd })
        .expect(200);

      const cookie = loginRes.headers['set-cookie'] as unknown as string[];
      const secretPhone = '11977776666';

      await request(loggedApp.server)
        .post('/api/deliveries')
        .set('Cookie', cookie)
        .send({
          recipientName: 'Destinatário Confidencial',
          recipientPhone: secretPhone,
          addressText: 'Rua dos Pinheiros, 800 - São Paulo - SP',
        })
        .expect(201);

      const combinedLogs = capturedLines.join('\n');
      expect(combinedLogs.length).toBeGreaterThan(0);

      // RNF-002: nunca imprime senha, telefone ou cookie nos logs
      expect(combinedLogs).not.toContain(pwd);
      expect(combinedLogs).not.toContain(secretPhone);
      expect(combinedLogs).not.toContain('rotas_token=');

      // RNF-004: campos estruturados obrigatórios presentes no JSON do Pino
      const parsedEntries = capturedLines
        .flatMap((chunk) => chunk.trim().split('\n'))
        .filter(Boolean)
        .map((line) => JSON.parse(line) as Record<string, unknown>);

      const deliveryLog = parsedEntries.find(
        (entry) => entry.route === '/api/deliveries' && entry.method === 'POST'
      );
      expect(deliveryLog).toBeDefined();
      expect(deliveryLog?.requestId).toBeTruthy();
      expect(deliveryLog?.tenantId).toBe(tenant.id);
      expect(deliveryLog?.userId).toBe(manager.id);
      expect(deliveryLog?.statusCode).toBe(201);
      expect(typeof deliveryLog?.durationMs).toBe('number');

      // RNF-002: geocode_cache sem PII (apenas endereço e coordenadas)
      const cacheEntries = await prisma.geocodeCache.findMany();
      expect(cacheEntries.length).toBeGreaterThan(0);
      for (const entry of cacheEntries) {
        const serialized = JSON.stringify(entry);
        expect(serialized).not.toContain('Destinatário Confidencial');
        expect(serialized).not.toContain(secretPhone);
      }
    } finally {
      await loggedApp.close();
    }
  });

  it('Performance RNF-003: lote de 50 entregas importadas, otimização de 40 paradas (< 5s) e painel do dia (< 300ms)', async () => {
    const pwdHash = await hashPassword('Password@123');
    const tenant = await prisma.tenant.create({
      data: {
        name: 'Operação Performance',
        status: 'ACTIVE',
        defaultOriginAddress: 'Av. Paulista, 1000 - São Paulo - SP',
        defaultOriginLat: -23.5614,
        defaultOriginLng: -46.6559,
      },
    });
    await prisma.user.create({
      data: {
        tenantId: tenant.id,
        name: 'Gestor Perf',
        email: 'perf@rnf.local',
        passwordHash: pwdHash,
        role: 'MANAGER',
        active: true,
      },
    });
    const driver = await prisma.user.create({
      data: {
        tenantId: tenant.id,
        name: 'Motorista Perf',
        email: 'drv@perf.local',
        passwordHash: pwdHash,
        role: 'DRIVER',
        active: true,
      },
    });

    const managerCookie = await loginAsCookie('perf@rnf.local', 'Password@123');

    // Importação confirmada de 50 entregas
    const rows = Array.from({ length: 50 }, (_, idx) => ({
      recipientName: `Destinatário ${idx + 1}`,
      addressText: `Rua Performance ${idx + 1}, 100 - São Paulo - SP`,
      lat: -23.5 + (idx % 10) * 0.006,
      lng: -46.6 + Math.floor(idx / 10) * 0.006,
      orderCode: `PERF-${idx + 1}`,
    }));

    const importStart = performance.now();
    const confirmRes = await request(app.server)
      .post('/api/deliveries/import/confirm')
      .set('Cookie', managerCookie)
      .send({ rows })
      .expect(201);
    const importMs = performance.now() - importStart;
    expect(confirmRes.body.createdCount).toBe(50);
    expect(importMs).toBeLessThan(5000);

    const fortyIds = (confirmRes.body.items as Array<{ id: string }>)
      .slice(0, 40)
      .map((d) => d.id);

    const routeRes = await request(app.server)
      .post('/api/routes')
      .set('Cookie', managerCookie)
      .send({
        title: 'Rota 40 Paradas',
        routeDate: '2026-11-30',
        driverId: driver.id,
        deliveryIds: fortyIds,
      })
      .expect(201);
    const routeId = routeRes.body.route.id as string;

    const optStart = performance.now();
    const optRes = await request(app.server)
      .post(`/api/routes/${routeId}/optimize`)
      .set('Cookie', managerCookie)
      .expect(200);
    const optMs = performance.now() - optStart;

    expect(optRes.body.stops).toHaveLength(40);
    expect(optMs).toBeLessThan(5000);

    await request(app.server)
      .post(`/api/routes/${routeId}/publish`)
      .set('Cookie', managerCookie)
      .expect(200);

    const dashStart = performance.now();
    const dashRes = await request(app.server)
      .get('/api/dashboard/today?date=2026-11-30')
      .set('Cookie', managerCookie)
      .expect(200);
    const dashMs = performance.now() - dashStart;

    expect(dashRes.body.totals.totalDeliveries).toBe(40);
    expect(dashMs).toBeLessThan(300);
  });
});
