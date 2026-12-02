import { execSync } from 'node:child_process';
import ExcelJS from 'exceljs';
import type { FastifyInstance } from 'fastify';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { normalizeAddress } from '../../src/utils/normalizeAddress.js';
import { hashPassword } from '../../src/utils/password.js';

describe('Pacote 3 — Geocodificação, Gestão e Importação de Entregas', () => {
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

    const superAdmin = await prisma.user.create({
      data: {
        name: 'Super Admin',
        email: 'admin@p3.local',
        passwordHash: pwd,
        role: 'SUPER_ADMIN',
        active: true,
      },
    });

    const tenantA = await prisma.tenant.create({
      data: {
        name: 'Messias Entregas',
        status: 'ACTIVE',
        defaultOriginAddress: 'Av. Paulista, 1000 - São Paulo',
      },
    });

    const tenantB = await prisma.tenant.create({
      data: {
        name: 'Logística Beta',
        status: 'ACTIVE',
      },
    });

    const managerA = await prisma.user.create({
      data: {
        tenantId: tenantA.id,
        name: 'Messias Gestor',
        email: 'messias@p3.local',
        passwordHash: pwd,
        role: 'MANAGER',
        active: true,
      },
    });

    const managerB = await prisma.user.create({
      data: {
        tenantId: tenantB.id,
        name: 'Gestor Beta',
        email: 'beta@p3.local',
        passwordHash: pwd,
        role: 'MANAGER',
        active: true,
      },
    });

    const driverA = await prisma.user.create({
      data: {
        tenantId: tenantA.id,
        name: 'Carlos Motorista',
        email: 'carlos@p3.local',
        passwordHash: pwd,
        role: 'DRIVER',
        active: true,
      },
    });

    return { superAdmin, tenantA, tenantB, managerA, managerB, driverA };
  }

  async function loginAs(email: string) {
    const res = await request(app.server)
      .post('/api/auth/login')
      .send({ email, password: 'Senha@123' });
    expect(res.status).toBe(200);
    return res.headers['set-cookie'];
  }

  it('RF-005 / RN-004: valida obrigatórios, cria entrega com geocodificação automática, edita e protege concluídas', async () => {
    const { tenantA, driverA } = await seedBase();
    const managerCookie = await loginAs('messias@p3.local');

    // Rejeita sem endereço ou sem destinatário
    const missingFields = await request(app.server)
      .post('/api/deliveries')
      .set('Cookie', managerCookie)
      .send({ recipientName: '', addressText: 'abc' });
    expect(missingFields.status).toBe(400);
    expect(missingFields.body.error.code).toBe('VALIDATION_ERROR');
    expect(missingFields.body.error.details.length).toBeGreaterThanOrEqual(2);

    // Cria entrega completa com campos opcionais e geocodifica automaticamente
    const createRes = await request(app.server)
      .post('/api/deliveries')
      .set('Cookie', managerCookie)
      .send({
        recipientName: 'Padaria Bela Vista',
        addressText: 'Rua Frei Caneca, 512 - Consolação, São Paulo - SP',
        recipientPhone: '(11) 99999-1234',
        orderCode: 'PED-3001',
        notes: 'Entregar na porta lateral',
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.delivery.recipientName).toBe('Padaria Bela Vista');
    expect(createRes.body.delivery.orderCode).toBe('PED-3001');
    expect(createRes.body.delivery.status).toBe('PENDING');
    expect(createRes.body.delivery.geocoded).toBe(true);
    expect(typeof createRes.body.delivery.lat).toBe('number');
    expect(typeof createRes.body.delivery.lng).toBe('number');
    expect(createRes.body.geocode.resolved).toBe(true);

    const deliveryId = createRes.body.delivery.id as string;
    const initialLat = createRes.body.delivery.lat as number;

    // Edita endereço e re-geocodifica
    const editRes = await request(app.server)
      .patch(`/api/deliveries/${deliveryId}`)
      .set('Cookie', managerCookie)
      .send({
        addressText: 'Alameda Santos, 1200 - Jardim Paulista, São Paulo - SP',
        notes: 'Portaria principal',
      });
    expect(editRes.status).toBe(200);
    expect(editRes.body.delivery.notes).toBe('Portaria principal');
    expect(editRes.body.delivery.lat).not.toBe(initialLat);

    // Excluir entrega PENDING sem histórico remove fisicamente
    const deleteRes = await request(app.server)
      .delete(`/api/deliveries/${deliveryId}`)
      .set('Cookie', managerCookie);
    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.action).toBe('DELETED');

    const existsAfterDelete = await prisma.delivery.findUnique({ where: { id: deliveryId } });
    expect(existsAfterDelete).toBeNull();

    // Entrega COMPLETED não pode ser editada nem excluída (409)
    const completedDelivery = await prisma.delivery.create({
      data: {
        tenantId: tenantA.id,
        recipientName: 'Cliente Finalizado',
        addressText: 'Rua Augusta, 900 - São Paulo',
        addressNormalized: normalizeAddress('Rua Augusta, 900 - São Paulo'),
        status: 'COMPLETED',
      },
    });

    const editCompleted = await request(app.server)
      .patch(`/api/deliveries/${completedDelivery.id}`)
      .set('Cookie', managerCookie)
      .send({ recipientName: 'Adulterado' });
    expect(editCompleted.status).toBe(409);
    expect(editCompleted.body.error.code).toBe('DELIVERY_COMPLETED_LOCKED');

    const deleteCompleted = await request(app.server)
      .delete(`/api/deliveries/${completedDelivery.id}`)
      .set('Cookie', managerCookie);
    expect(deleteCompleted.status).toBe(409);
    expect(deleteCompleted.body.error.code).toBe('DELIVERY_COMPLETED_LOCKED');

    // Entrega vinculada a rota ativa não pode ser excluída diretamente
    const route = await prisma.route.create({
      data: {
        tenantId: tenantA.id,
        driverId: driverA.id,
        title: 'Rota Manhã',
        routeDate: '2026-11-30',
        status: 'PUBLISHED',
        originAddress: 'Av. Paulista, 1000',
      },
    });

    const inRouteDelivery = await prisma.delivery.create({
      data: {
        tenantId: tenantA.id,
        recipientName: 'Cliente Em Rota',
        addressText: 'Rua Vergueiro, 2000 - São Paulo',
        addressNormalized: normalizeAddress('Rua Vergueiro, 2000 - São Paulo'),
        status: 'IN_ROUTE',
        currentRouteId: route.id,
      },
    });

    const deleteInRoute = await request(app.server)
      .delete(`/api/deliveries/${inRouteDelivery.id}`)
      .set('Cookie', managerCookie);
    expect(deleteInRoute.status).toBe(409);
    expect(deleteInRoute.body.error.code).toBe('DELIVERY_IN_ACTIVE_ROUTE');
  });

  it('RF-007: combina filtros (status, busca, data, availableOnly), cancela preservando histórico e reabre FAILED para reagendamento', async () => {
    const { tenantA, driverA } = await seedBase();
    const managerCookie = await loginAs('messias@p3.local');

    const historicRoute = await prisma.route.create({
      data: {
        tenantId: tenantA.id,
        driverId: driverA.id,
        title: 'Rota Ontem',
        routeDate: '2026-11-29',
        status: 'COMPLETED',
        originAddress: 'Av. Paulista, 1000',
      },
    });

    const draftRoute = await prisma.route.create({
      data: {
        tenantId: tenantA.id,
        driverId: driverA.id,
        title: 'Rascunho Hoje',
        routeDate: '2026-11-30',
        status: 'DRAFT',
        originAddress: 'Av. Paulista, 1000',
      },
    });

    const dPendingFree = await prisma.delivery.create({
      data: {
        tenantId: tenantA.id,
        recipientName: 'Café São José',
        addressText: 'Rua Oscar Freire, 300 - São Paulo',
        addressNormalized: normalizeAddress('Rua Oscar Freire, 300 - São Paulo'),
        orderCode: 'PED-A1',
        status: 'PENDING',
        createdAt: new Date('2026-11-30T12:00:00.000Z'),
      },
    });

    await prisma.delivery.create({
      data: {
        tenantId: tenantA.id,
        recipientName: 'Farmácia Alocada',
        addressText: 'Rua Haddock Lobo, 100 - São Paulo',
        addressNormalized: normalizeAddress('Rua Haddock Lobo, 100 - São Paulo'),
        orderCode: 'PED-A2',
        status: 'PENDING',
        currentRouteId: draftRoute.id,
        createdAt: new Date('2026-11-30T13:00:00.000Z'),
      },
    });

    const dFailed = await prisma.delivery.create({
      data: {
        tenantId: tenantA.id,
        recipientName: 'Restaurante Vila Nova',
        addressText: 'Rua Fradique Coutinho, 980 - Pinheiros',
        addressNormalized: normalizeAddress('Rua Fradique Coutinho, 980 - Pinheiros'),
        orderCode: 'PED-F1',
        status: 'FAILED',
        currentRouteId: null,
        createdAt: new Date('2026-11-28T10:00:00.000Z'),
      },
    });

    await prisma.routeStop.create({
      data: {
        tenantId: tenantA.id,
        routeId: historicRoute.id,
        deliveryId: dFailed.id,
        sequenceOrder: 1,
        status: 'FAILED',
        completedByDriverId: driverA.id,
        failureReason: 'ESTABLISHMENT_CLOSED',
        executionNotes: 'Fechado no horário do almoço',
        executedAt: new Date('2026-11-29T15:00:00.000Z'),
      },
    });

    // Filtro por busca sem acento
    const searchRes = await request(app.server)
      .get('/api/deliveries?search=cafe sao jose')
      .set('Cookie', managerCookie);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.items).toHaveLength(1);
    expect(searchRes.body.items[0].id).toBe(dPendingFree.id);

    // Filtro combinado status + dateFrom/dateTo
    const dateFilterRes = await request(app.server)
      .get('/api/deliveries?status=FAILED&dateFrom=2026-11-28&dateTo=2026-11-28')
      .set('Cookie', managerCookie);
    expect(dateFilterRes.status).toBe(200);
    expect(dateFilterRes.body.items).toHaveLength(1);
    expect(dateFilterRes.body.items[0].lastAttempt.failureReason).toBe('ESTABLISHMENT_CLOSED');

    // Filtro availableOnly=true retorna PENDING livre + FAILED livre (exclui alocada em draft)
    const availRes = await request(app.server)
      .get('/api/deliveries?availableOnly=true')
      .set('Cookie', managerCookie);
    expect(availRes.status).toBe(200);
    expect(availRes.body.items.map((i: { id: string }) => i.id).sort()).toEqual(
      [dPendingFree.id, dFailed.id].sort()
    );

    // Reabrir entrega FAILED preserva histórico da tentativa anterior e grava log
    const reopenRes = await request(app.server)
      .post(`/api/deliveries/${dFailed.id}/reopen`)
      .set('Cookie', managerCookie);
    expect(reopenRes.status).toBe(200);
    expect(reopenRes.body.delivery.status).toBe('PENDING');
    expect(reopenRes.body.delivery.attemptsCount).toBe(1);
    expect(reopenRes.body.delivery.lastAttempt.failureReason).toBe('ESTABLISHMENT_CLOSED');

    // Cancelar entrega que possui histórico faz soft-cancel preservando routeStops
    const cancelWithHistory = await request(app.server)
      .delete(`/api/deliveries/${dFailed.id}`)
      .set('Cookie', managerCookie);
    expect(cancelWithHistory.status).toBe(200);
    expect(cancelWithHistory.body.action).toBe('CANCELLED');
    expect(cancelWithHistory.body.delivery.status).toBe('CANCELLED');

    const logs = await prisma.deliveryStatusLog.findMany({
      where: { deliveryId: dFailed.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(logs.map((l) => `${l.previousStatus}->${l.newStatus}`)).toEqual([
      'FAILED->PENDING',
      'PENDING->CANCELLED',
    ]);
  });

  it('RF-006 / RN-005: baixa template CSV, pré-valida CSV e XLSX sem gravar, bloqueia inválidas e confirma lote válido', async () => {
    const { tenantA } = await seedBase();
    const managerCookie = await loginAs('messias@p3.local');

    // 1. Download do template CSV
    const templateRes = await request(app.server)
      .get('/api/deliveries/import/template')
      .set('Cookie', managerCookie);
    expect(templateRes.status).toBe(200);
    expect(templateRes.headers['content-type']).toContain('text/csv');
    expect(templateRes.text).toContain(
      'endereco,destinatario,telefone,pedido,entrega_padrao,observacoes_produto,observacoes'
    );

    // 2. Pré-validação CSV com 2 válidas e 2 inválidas (sem destinatário e endereço não localizado)
    const csvContent = [
      'endereco,destinatario,telefone,pedido,observacoes',
      '"Rua Augusta, 1500 - São Paulo, SP","Padaria Central","11999991111","PED-1","Porta lateral"',
      '"Av. Rebouças, 2200 - Pinheiros, São Paulo","Clínica Sul","","PED-2",""',
      '"Rua Vergueiro, 500 - São Paulo","","11988887777","PED-3","Sem nome"',
      '"Endereco Invalido XXX","Cliente Erro","","PED-4",""',
    ].join('\n');

    const validateCsv = await request(app.server)
      .post('/api/deliveries/import/validate')
      .set('Cookie', managerCookie)
      .attach('file', Buffer.from(csvContent, 'utf8'), 'entregas-dia.csv');

    expect(validateCsv.status).toBe(200);
    expect(validateCsv.body.summary).toEqual({ total: 4, valid: 2, invalid: 2 });
    expect(validateCsv.body.rows[0].valid).toBe(true);
    expect(validateCsv.body.rows[0].geocode.lat).toBeTypeOf('number');
    expect(validateCsv.body.rows[2].valid).toBe(false);
    expect(validateCsv.body.rows[2].errors[0]).toContain('destinatário');
    expect(validateCsv.body.rows[3].valid).toBe(false);
    expect(validateCsv.body.rows[3].errors[0]).toContain('não localizado');

    // RN-005: Nenhuma linha pode ter sido gravada no banco durante pré-validação
    expect(await prisma.delivery.count({ where: { tenantId: tenantA.id } })).toBe(0);

    // 3. Pré-validação XLSX com ExcelJS
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Entregas');
    sheet.addRow(['Endereço', 'Destinatário', 'Telefone', 'Pedido', 'Observações']);
    sheet.addRow(['Rua Teodoro Sampaio, 800 - Pinheiros, SP', 'Livraria Alfa', '11977776666', 'XLS-1', 'Térreo']);
    sheet.addRow(['Endereco Inexistente XXX', 'Cliente Invalido', '', 'XLS-2', '']);
    const xlsxBuffer = Buffer.from(await workbook.xlsx.writeBuffer());

    const validateXlsx = await request(app.server)
      .post('/api/deliveries/import/validate')
      .set('Cookie', managerCookie)
      .attach('file', xlsxBuffer, 'lote.xlsx');

    expect(validateXlsx.status).toBe(200);
    expect(validateXlsx.body.summary).toEqual({ total: 2, valid: 1, invalid: 1 });
    expect(validateXlsx.body.rows[0].data.recipientName).toBe('Livraria Alfa');
    expect(await prisma.delivery.count({ where: { tenantId: tenantA.id } })).toBe(0);

    // 4. Tentar confirmar incluindo linha com endereço inválido deve falhar com 422 sem gravar nada
    const confirmWithInvalid = await request(app.server)
      .post('/api/deliveries/import/confirm')
      .set('Cookie', managerCookie)
      .send({
        rows: [
          validateCsv.body.rows[0].data,
          {
            rowNumber: 5,
            recipientName: 'Cliente Erro',
            addressText: 'Endereco Invalido XXX',
          },
        ],
      });
    expect(confirmWithInvalid.status).toBe(422);
    expect(confirmWithInvalid.body.error.code).toBe('IMPORT_VALIDATION_FAILED');
    expect(await prisma.delivery.count({ where: { tenantId: tenantA.id } })).toBe(0);

    // 5. Confirmar apenas linhas válidas (+ 1 linha corrigida inline) grava em transação
    const confirmValid = await request(app.server)
      .post('/api/deliveries/import/confirm')
      .set('Cookie', managerCookie)
      .send({
        rows: [
          validateCsv.body.rows[0].data,
          validateCsv.body.rows[1].data,
          {
            rowNumber: 4,
            recipientName: 'Mercado Corrigido',
            addressText: 'Rua Vergueiro, 500 - São Paulo, SP',
            orderCode: 'PED-3',
          },
        ],
      });

    expect(confirmValid.status).toBe(201);
    expect(confirmValid.body.createdCount).toBe(3);
    expect(confirmValid.body.items).toHaveLength(3);
    expect(await prisma.delivery.count({ where: { tenantId: tenantA.id } })).toBe(3);
  });

  it('RN-001 / RNF-001 / RF-003: isola entregas entre tenants, bloqueia outros perfis e geocodifica base da empresa', async () => {
    const { tenantB } = await seedBase();
    const managerACookie = await loginAs('messias@p3.local');
    const driverACookie = await loginAs('carlos@p3.local');
    const adminCookie = await loginAs('admin@p3.local');

    const deliveryB = await prisma.delivery.create({
      data: {
        tenantId: tenantB.id,
        recipientName: 'Cliente Beta Secreto',
        addressText: 'Av. Brasil, 500 - São Paulo',
        addressNormalized: normalizeAddress('Av. Brasil, 500 - São Paulo'),
        status: 'PENDING',
      },
    });

    // Manager A não lista nem acessa nem edita nem deleta entrega de Tenant B
    const listA = await request(app.server).get('/api/deliveries').set('Cookie', managerACookie);
    expect(listA.status).toBe(200);
    expect(listA.body.items).toHaveLength(0);

    const getCross = await request(app.server)
      .get(`/api/deliveries/${deliveryB.id}`)
      .set('Cookie', managerACookie);
    expect(getCross.status).toBe(404);

    const patchCross = await request(app.server)
      .patch(`/api/deliveries/${deliveryB.id}`)
      .set('Cookie', managerACookie)
      .send({ recipientName: 'Invadido' });
    expect(patchCross.status).toBe(404);

    const deleteCross = await request(app.server)
      .delete(`/api/deliveries/${deliveryB.id}`)
      .set('Cookie', managerACookie);
    expect(deleteCross.status).toBe(404);

    // DRIVER e SUPER_ADMIN bloqueados em /api/deliveries
    const driverAccess = await request(app.server)
      .get('/api/deliveries')
      .set('Cookie', driverACookie);
    expect(driverAccess.status).toBe(403);

    const adminAccess = await request(app.server)
      .get('/api/deliveries')
      .set('Cookie', adminCookie);
    expect(adminAccess.status).toBe(403);

    // RF-003: PATCH /api/company geocodifica automaticamente o endereço padrão de partida
    const patchCompany = await request(app.server)
      .patch('/api/company')
      .set('Cookie', managerACookie)
      .send({
        defaultOriginAddress: 'Av. Brigadeiro Faria Lima, 3477 - Itaim Bibi, São Paulo - SP',
      });
    expect(patchCompany.status).toBe(200);
    expect(typeof patchCompany.body.defaultOriginLat).toBe('number');
    expect(typeof patchCompany.body.defaultOriginLng).toBe('number');
  });
});
