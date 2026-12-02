import { execSync } from 'node:child_process';
import type { FastifyInstance } from 'fastify';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { sseHub } from '../../src/services/sseHub.js';
import { hashPassword } from '../../src/utils/password.js';

describe('Pacote 9 (v1.1) — Entregas Padrão, Privacidade de Produtos e Observações Gerais de Rota', () => {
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
        email: `gestor-${normalizedSuffix}@teste.local`,
        passwordHash: pwdHash,
        role: 'MANAGER',
        active: true,
      },
    });

    const driver = await prisma.user.create({
      data: {
        tenantId: tenant.id,
        name: `Motorista ${normalizedSuffix.toUpperCase()}`,
        email: `motorista-${normalizedSuffix}@teste.local`,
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

    const driverLogin = await request(app.server)
      .post('/api/auth/login')
      .set('X-Auth-Client', 'bearer')
      .send({ email: driver.email, password: 'Senha@123' })
      .expect(200);

    return {
      tenant,
      manager,
      driver,
      managerToken: managerLogin.body.token as string,
      driverToken: driverLogin.body.token as string,
    };
  }

  it('RF-003 / RF-005 / RN-004: configura observação padrão de produto na empresa, herda quando optado e respeita sigilo/omissão por privacidade', async () => {
    const { managerToken } = await seedTenantWithManagerAndDriver('p9');

    // Configura defaultProductNotes na empresa
    const patchCompanyRes = await request(app.server)
      .patch('/api/company')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        defaultProductNotes: 'Malote térmico lacrado — manter na vertical',
      })
      .expect(200);

    expect(patchCompanyRes.body.defaultProductNotes).toBe(
      'Malote térmico lacrado — manter na vertical'
    );

    const getCompanyRes = await request(app.server)
      .get('/api/company')
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(200);
    expect(getCompanyRes.body.defaultProductNotes).toBe(
      'Malote térmico lacrado — manter na vertical'
    );

    // 1) Entrega padrão herdando defaultProductNotes (quando useDefaultProductNotes=true e productNotes omitido)
    const inheritedRes = await request(app.server)
      .post('/api/deliveries')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        recipientName: 'Unidade Sabin Asa Sul',
        addressText: 'SHLS 716 Bloco E - Asa Sul, Brasília - DF',
        isStandard: true,
        useDefaultProductNotes: true,
      })
      .expect(201);

    expect(inheritedRes.body.delivery.isStandard).toBe(true);
    expect(inheritedRes.body.delivery.productNotes).toBe(
      'Malote térmico lacrado — manter na vertical'
    );

    // 2) Entrega padrão com productNotes explicitamente omitido (null / "") por privacidade — nunca deve herdar à força
    const privateNullRes = await request(app.server)
      .post('/api/deliveries')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        recipientName: 'Cliente Sigiloso 1',
        addressText: 'SQS 308 Bloco B - Asa Sul, Brasília - DF',
        isStandard: true,
        useDefaultProductNotes: true,
        productNotes: '',
      })
      .expect(201);

    expect(privateNullRes.body.delivery.isStandard).toBe(true);
    expect(privateNullRes.body.delivery.productNotes).toBeNull();

    // 3) Entrega comum com observação customizada e posterior remoção por privacidade via PATCH
    const customRes = await request(app.server)
      .post('/api/deliveries')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        recipientName: 'Clínica Sudoeste',
        addressText: 'CLSW 105 Bloco A - Sudoeste, Brasília - DF',
        isStandard: false,
        productNotes: 'Caixa frágil',
      })
      .expect(201);

    expect(customRes.body.delivery.isStandard).toBe(false);
    expect(customRes.body.delivery.productNotes).toBe('Caixa frágil');

    const clearedRes = await request(app.server)
      .patch(`/api/deliveries/${customRes.body.delivery.id}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        isStandard: true,
        productNotes: null,
      })
      .expect(200);

    expect(clearedRes.body.delivery.isStandard).toBe(true);
    expect(clearedRes.body.delivery.productNotes).toBeNull();

    // Limpar defaultProductNotes da empresa
    const clearCompanyRes = await request(app.server)
      .patch('/api/company')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ defaultProductNotes: '' })
      .expect(200);
    expect(clearCompanyRes.body.defaultProductNotes).toBeNull();
  });

  it('RF-006 / RN-004 / RN-005: template CSV traz colunas novas e importação aceita planilhas antigas (retrocompatível) e novas sem bloquear omissão de produto', async () => {
    const { managerToken } = await seedTenantWithManagerAndDriver('imp');

    const templateRes = await request(app.server)
      .get('/api/deliveries/import/template')
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(200);

    expect(templateRes.text).toContain(
      'endereco,destinatario,telefone,pedido,entrega_padrao,observacoes_produto,observacoes'
    );

    // Planilha legada (sem colunas novas) deve continuar 100% válida
    const legacyCsv = [
      'endereco,destinatario,telefone,pedido,observacoes',
      '"Rua Augusta, 1500 - São Paulo - SP","Padaria Antiga","11999990000","LEG-1","Portão azul"',
    ].join('\n');

    const legacyVal = await request(app.server)
      .post('/api/deliveries/import/validate')
      .set('Authorization', `Bearer ${managerToken}`)
      .attach('file', Buffer.from(legacyCsv, 'utf8'), 'legado.csv')
      .expect(200);

    expect(legacyVal.body.summary).toEqual({ total: 1, valid: 1, invalid: 0 });
    expect(legacyVal.body.rows[0].data.isStandard).toBe(false);
    expect(legacyVal.body.rows[0].data.productNotes).toBeNull();

    // Planilha v1.1 com entrega_padrao e observacoes_produto (uma preenchida, outra vazia por privacidade)
    const v11Csv = [
      'endereco,destinatario,telefone,pedido,entrega_padrao,observacoes_produto,observacoes',
      '"Av. Paulista, 1000 - São Paulo - SP","Unidade 1","11911112222","V11-1","sim","Kit padrão lacrado","Portaria B"',
      '"Av. Faria Lima, 2000 - São Paulo - SP","Unidade Sigilosa","11933334444","V11-2","sim","","Sem citar conteúdo"',
    ].join('\n');

    const v11Val = await request(app.server)
      .post('/api/deliveries/import/validate')
      .set('Authorization', `Bearer ${managerToken}`)
      .attach('file', Buffer.from(v11Csv, 'utf8'), 'entregas-v11.csv')
      .expect(200);

    expect(v11Val.body.summary).toEqual({ total: 2, valid: 2, invalid: 0 });
    expect(v11Val.body.rows[0].data.isStandard).toBe(true);
    expect(v11Val.body.rows[0].data.productNotes).toBe('Kit padrão lacrado');
    expect(v11Val.body.rows[1].data.isStandard).toBe(true);
    expect(v11Val.body.rows[1].data.productNotes).toBeNull();

    const confirmRes = await request(app.server)
      .post('/api/deliveries/import/confirm')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        rows: v11Val.body.rows.map((r: { rowNumber: number; data: Record<string, unknown> }) => ({
          rowNumber: r.rowNumber,
          ...r.data,
        })),
      })
      .expect(201);

    expect(confirmRes.body.createdCount).toBe(2);
    expect(confirmRes.body.items.some((d: { productNotes: string | null }) => d.productNotes === 'Kit padrão lacrado')).toBe(true);
    expect(confirmRes.body.items.some((d: { isStandard: boolean; productNotes: string | null }) => d.isStandard && d.productNotes === null)).toBe(true);
  });

  it('RF-008 / RF-011 / RF-012 / RF-018 / RN-018: observações gerais da rota editáveis em rascunho/ativa com SSE, visíveis ao motorista, bloqueadas após encerramento e preservadas no histórico', async () => {
    const ctxA = await seedTenantWithManagerAndDriver('rtA');
    const ctxB = await seedTenantWithManagerAndDriver('rtB');

    const deliveryRes = await request(app.server)
      .post('/api/deliveries')
      .set('Authorization', `Bearer ${ctxA.managerToken}`)
      .send({
        recipientName: 'Sabin Taguatinga',
        addressText: 'QSA 02 Lote 15 - Taguatinga Sul, Brasília - DF',
        isStandard: true,
        productNotes: 'Malote refrigerado',
      })
      .expect(201);

    const deliveryId = deliveryRes.body.delivery.id as string;

    // Cria rota com observações gerais em DRAFT
    const createRouteRes = await request(app.server)
      .post('/api/routes')
      .set('Authorization', `Bearer ${ctxA.managerToken}`)
      .send({
        title: 'Turno Manhã — Observações v1.1',
        routeDate: '2026-12-02',
        driverId: ctxA.driver.id,
        deliveryIds: [deliveryId],
        notes: 'Retirar malote extra no balcão 2 antes de sair.',
      })
      .expect(201);

    const routeId = createRouteRes.body.route.id as string;
    expect(createRouteRes.body.route.notes).toBe(
      'Retirar malote extra no balcão 2 antes de sair.'
    );
    expect(createRouteRes.body.stops[0].delivery.isStandard).toBe(true);
    expect(createRouteRes.body.stops[0].delivery.productNotes).toBe('Malote refrigerado');

    // Publica rota
    await request(app.server)
      .post(`/api/routes/${routeId}/publish`)
      .set('Authorization', `Bearer ${ctxA.managerToken}`)
      .expect(200);

    // Registra cliente SSE para verificar emissão de NOTES_UPDATED em rota ativa
    const receivedEvents: Array<{ event: string; payload: unknown }> = [];
    const client = sseHub.register({
      tenantId: ctxA.tenant.id,
      userId: ctxA.driver.id,
      role: 'DRIVER',
      send: (eventName, payload) => {
        receivedEvents.push({ event: eventName, payload });
      },
      close: () => {},
    });

    // Atualiza observações via PATCH /api/routes/:id/notes em PUBLISHED
    const patchNotesRes = await request(app.server)
      .patch(`/api/routes/${routeId}/notes`)
      .set('Authorization', `Bearer ${ctxA.managerToken}`)
      .send({
        notes: 'Atenção: portaria da QSA 02 fecha às 12h.',
      })
      .expect(200);

    expect(patchNotesRes.body.route.notes).toBe('Atenção: portaria da QSA 02 fecha às 12h.');
    expect(receivedEvents).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          event: 'route.updated',
          payload: expect.objectContaining({
            routeId,
            changeType: 'NOTES_UPDATED',
          }),
        }),
      ])
    );
    sseHub.unregister(client.id);

    // Cross-tenant não pode alterar observações da rota
    await request(app.server)
      .patch(`/api/routes/${routeId}/notes`)
      .set('Authorization', `Bearer ${ctxB.managerToken}`)
      .send({ notes: 'Tentativa indevida' })
      .expect(404);

    // Motorista visualiza as observações da rota e da entrega
    const driverListRes = await request(app.server)
      .get('/api/driver/routes')
      .set('Authorization', `Bearer ${ctxA.driverToken}`)
      .expect(200);
    expect(driverListRes.body.items[0].notes).toBe(
      'Atenção: portaria da QSA 02 fecha às 12h.'
    );

    const driverDetailRes = await request(app.server)
      .get(`/api/driver/routes/${routeId}`)
      .set('Authorization', `Bearer ${ctxA.driverToken}`)
      .expect(200);
    expect(driverDetailRes.body.route.notes).toBe(
      'Atenção: portaria da QSA 02 fecha às 12h.'
    );
    expect(driverDetailRes.body.stops[0].delivery.isStandard).toBe(true);
    expect(driverDetailRes.body.stops[0].delivery.productNotes).toBe('Malote refrigerado');

    const stopId = driverDetailRes.body.stops[0].id as string;

    // Motorista inicia rota, conclui parada e encerra
    await request(app.server)
      .post(`/api/driver/routes/${routeId}/start`)
      .set('Authorization', `Bearer ${ctxA.driverToken}`)
      .expect(200);

    // Gestor ainda pode atualizar observações enquanto IN_PROGRESS
    await request(app.server)
      .patch(`/api/routes/${routeId}/notes`)
      .set('Authorization', `Bearer ${ctxA.managerToken}`)
      .send({ notes: 'Aviso atualizado em campo: entregar na recepção.' })
      .expect(200);

    await request(app.server)
      .post(`/api/driver/routes/${routeId}/stops/${stopId}/complete`)
      .set('Authorization', `Bearer ${ctxA.driverToken}`)
      .send({ receiverName: 'Ana Paula' })
      .expect(200);

    await request(app.server)
      .post(`/api/driver/routes/${routeId}/finish`)
      .set('Authorization', `Bearer ${ctxA.driverToken}`)
      .expect(200);

    // RN-018: após encerrada (COMPLETED), observações ficam travadas (409 ROUTE_CLOSED)
    const lockedRes = await request(app.server)
      .patch(`/api/routes/${routeId}/notes`)
      .set('Authorization', `Bearer ${ctxA.managerToken}`)
      .send({ notes: 'Tentativa pós-encerramento' })
      .expect(409);

    expect(lockedRes.body.error.code).toBe('ROUTE_CLOSED');

    // RF-018: histórico preserva observações gerais da rota e observação de produto da entrega
    const historyListRes = await request(app.server)
      .get('/api/history/routes')
      .set('Authorization', `Bearer ${ctxA.managerToken}`)
      .expect(200);
    expect(historyListRes.body.items[0].notes).toBe(
      'Aviso atualizado em campo: entregar na recepção.'
    );

    const historyDetailRes = await request(app.server)
      .get(`/api/history/routes/${routeId}`)
      .set('Authorization', `Bearer ${ctxA.managerToken}`)
      .expect(200);
    expect(historyDetailRes.body.route.notes).toBe(
      'Aviso atualizado em campo: entregar na recepção.'
    );
    expect(historyDetailRes.body.stops[0].delivery.isStandard).toBe(true);
    expect(historyDetailRes.body.stops[0].delivery.productNotes).toBe('Malote refrigerado');
  });
});
