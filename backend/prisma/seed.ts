import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

function normalizeAddress(address: string): string {
  return address
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getYesterdayDateString(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

async function main(): Promise<void> {
  const adminHash = await bcrypt.hash('Admin@123', 10);
  const managerHash = await bcrypt.hash('Messias@123', 10);
  const driverHash = await bcrypt.hash('Driver@123', 10);

  // 1. Administrador Geral da Plataforma (SUPER_ADMIN)
  await prisma.user.upsert({
    where: { email: 'admin@rotas.local' },
    update: {
      name: 'Administrador Geral',
      role: 'SUPER_ADMIN',
      active: true,
      tenantId: null,
    },
    create: {
      id: 'user-super-admin',
      name: 'Administrador Geral',
      email: 'admin@rotas.local',
      passwordHash: adminHash,
      role: 'SUPER_ADMIN',
      active: true,
      tenantId: null,
    },
  });

  // 2. Empresa-Piloto: Messias Entregas (Piloto)
  const pilotOrigin = 'Av. Paulista, 1000 - Bela Vista, São Paulo - SP';
  const pilotTenant = await prisma.tenant.upsert({
    where: { id: 'tenant-messias-piloto' },
    update: {
      name: 'Messias Entregas (Piloto)',
      document: '12.345.678/0001-90',
      status: 'ACTIVE',
      defaultOriginAddress: pilotOrigin,
      defaultOriginLat: -23.5649,
      defaultOriginLng: -46.652,
    },
    create: {
      id: 'tenant-messias-piloto',
      name: 'Messias Entregas (Piloto)',
      document: '12.345.678/0001-90',
      status: 'ACTIVE',
      defaultOriginAddress: pilotOrigin,
      defaultOriginLat: -23.5649,
      defaultOriginLng: -46.652,
    },
  });

  // 3. Gestor Inicial: Messias
  const manager = await prisma.user.upsert({
    where: { email: 'messias@piloto.local' },
    update: {
      name: 'Messias Silva',
      phone: '(11) 99999-0001',
      role: 'MANAGER',
      active: true,
      tenantId: pilotTenant.id,
    },
    create: {
      id: 'user-messias-manager',
      tenantId: pilotTenant.id,
      name: 'Messias Silva',
      email: 'messias@piloto.local',
      phone: '(11) 99999-0001',
      passwordHash: managerHash,
      role: 'MANAGER',
      active: true,
    },
  });

  // 4. Dois Motoristas Ativos
  const driverCarlos = await prisma.user.upsert({
    where: { email: 'carlos@piloto.local' },
    update: {
      name: 'Carlos Henrique',
      phone: '(11) 98888-1001',
      role: 'DRIVER',
      active: true,
      vehicleInfo: 'Fiat Fiorino — ABC-1D23',
      tenantId: pilotTenant.id,
    },
    create: {
      id: 'user-driver-carlos',
      tenantId: pilotTenant.id,
      name: 'Carlos Henrique',
      email: 'carlos@piloto.local',
      phone: '(11) 98888-1001',
      passwordHash: driverHash,
      role: 'DRIVER',
      active: true,
      vehicleInfo: 'Fiat Fiorino — ABC-1D23',
    },
  });

  const driverJoao = await prisma.user.upsert({
    where: { email: 'joao@piloto.local' },
    update: {
      name: 'João Pedro',
      phone: '(11) 98888-1002',
      role: 'DRIVER',
      active: true,
      vehicleInfo: 'Honda CG 160 Cargo — XYZ-9K88',
      tenantId: pilotTenant.id,
    },
    create: {
      id: 'user-driver-joao',
      tenantId: pilotTenant.id,
      name: 'João Pedro',
      email: 'joao@piloto.local',
      phone: '(11) 98888-1002',
      passwordHash: driverHash,
      role: 'DRIVER',
      active: true,
      vehicleInfo: 'Honda CG 160 Cargo — XYZ-9K88',
    },
  });

  const today = getTodayDateString();
  const yesterday = getYesterdayDateString();

  // 5. Rota Publicada pronta para teste imediato (Carlos)
  const publishedRoute = await prisma.route.upsert({
    where: { id: 'route-piloto-manha-01' },
    update: {
      title: 'Rota Manhã — Centro / Jardins',
      routeDate: today,
      status: 'PUBLISHED',
      driverId: driverCarlos.id,
    },
    create: {
      id: 'route-piloto-manha-01',
      tenantId: pilotTenant.id,
      driverId: driverCarlos.id,
      title: 'Rota Manhã — Centro / Jardins',
      routeDate: today,
      status: 'PUBLISHED',
      originAddress: pilotOrigin,
      originLat: -23.5649,
      originLng: -46.652,
      returnToBase: false,
      estimatedDistanceMeters: 11400,
      estimatedDurationSeconds: 2100,
      baselineDistanceMeters: 13800,
      estimatedSavingsMeters: 2400,
      publishedAt: new Date(),
    },
  });

  // 6. Rota em Rascunho (não deve aparecer para o motorista — valida RN-009)
  const draftRoute = await prisma.route.upsert({
    where: { id: 'route-piloto-tarde-draft' },
    update: {
      title: 'Rota Tarde — Vila Mariana (Rascunho)',
      routeDate: today,
      status: 'DRAFT',
      driverId: driverCarlos.id,
    },
    create: {
      id: 'route-piloto-tarde-draft',
      tenantId: pilotTenant.id,
      driverId: driverCarlos.id,
      title: 'Rota Tarde — Vila Mariana (Rascunho)',
      routeDate: today,
      status: 'DRAFT',
      originAddress: pilotOrigin,
      originLat: -23.5649,
      originLng: -46.652,
      returnToBase: true,
    },
  });

  // 7. Rota Histórica Concluída (João — ontem)
  const completedRoute = await prisma.route.upsert({
    where: { id: 'route-piloto-historico-01' },
    update: {
      title: 'Rota Expressa — Pinheiros',
      routeDate: yesterday,
      status: 'COMPLETED',
      driverId: driverJoao.id,
    },
    create: {
      id: 'route-piloto-historico-01',
      tenantId: pilotTenant.id,
      driverId: driverJoao.id,
      title: 'Rota Expressa — Pinheiros',
      routeDate: yesterday,
      status: 'COMPLETED',
      originAddress: pilotOrigin,
      originLat: -23.5649,
      originLng: -46.652,
      returnToBase: false,
      estimatedDistanceMeters: 8600,
      estimatedDurationSeconds: 1620,
      baselineDistanceMeters: 9900,
      estimatedSavingsMeters: 1300,
      publishedAt: new Date(Date.now() - 86400000),
      startedAt: new Date(Date.now() - 82800000),
      completedAt: new Date(Date.now() - 79200000),
    },
  });

  // 8. 12 Entregas Fictícias Realistas (4 na rota publicada, 2 em rascunho, 3 histórico, 3 pendentes livres)
  const deliveriesSeed = [
    // Na rota publicada (IN_ROUTE)
    {
      id: 'del-piloto-01',
      recipientName: 'Padaria Bela Vista',
      recipientPhone: '(11) 3251-1010',
      addressText: 'Rua Frei Caneca, 512 - Consolação, São Paulo - SP',
      lat: -23.5542,
      lng: -46.6531,
      orderCode: 'PED-1001',
      notes: 'Entregar na porta lateral de carga.',
      status: 'IN_ROUTE',
      currentRouteId: publishedRoute.id,
    },
    {
      id: 'del-piloto-02',
      recipientName: 'Farmácia Jardins Sul',
      recipientPhone: '(11) 3082-2244',
      addressText: 'Rua Augusta, 2150 - Cerqueira César, São Paulo - SP',
      lat: -23.5618,
      lng: -46.6625,
      orderCode: 'PED-1002',
      notes: 'Procurar por Fernanda no balcão.',
      status: 'IN_ROUTE',
      currentRouteId: publishedRoute.id,
    },
    {
      id: 'del-piloto-03',
      recipientName: 'Mercado São José',
      recipientPhone: '(11) 3885-4411',
      addressText: 'Alameda Lorena, 840 - Jardim Paulista, São Paulo - SP',
      lat: -23.5683,
      lng: -46.6641,
      orderCode: 'PED-1003',
      notes: null,
      status: 'IN_ROUTE',
      currentRouteId: publishedRoute.id,
    },
    {
      id: 'del-piloto-04',
      recipientName: 'Clínica Vida Plena',
      recipientPhone: '(11) 3284-7788',
      addressText: 'Av. Brigadeiro Luís Antônio, 2720 - Jardim Paulista, São Paulo - SP',
      lat: -23.5735,
      lng: -46.6548,
      orderCode: 'PED-1004',
      notes: 'Recepção térreo — caixa frágil.',
      status: 'IN_ROUTE',
      currentRouteId: publishedRoute.id,
    },
    // Na rota em rascunho (PENDING alocada em draftRoute)
    {
      id: 'del-piloto-05',
      recipientName: 'Papelaria Central Vila Mariana',
      recipientPhone: '(11) 5571-3030',
      addressText: 'Rua Domingos de Morais, 1810 - Vila Mariana, São Paulo - SP',
      lat: -23.5892,
      lng: -46.6347,
      orderCode: 'PED-1005',
      notes: 'Horário comercial até 17h.',
      status: 'PENDING',
      currentRouteId: draftRoute.id,
    },
    {
      id: 'del-piloto-06',
      recipientName: 'Oficina AutoPrime',
      recipientPhone: '(11) 5549-9090',
      addressText: 'Rua Vergueiro, 2940 - Vila Mariana, São Paulo - SP',
      lat: -23.5914,
      lng: -46.6368,
      orderCode: 'PED-1006',
      notes: null,
      status: 'PENDING',
      currentRouteId: draftRoute.id,
    },
    // Histórico (2 concluídas, 1 não realizada para reagendamento)
    {
      id: 'del-piloto-07',
      recipientName: 'Café Pinheiros Artesanal',
      recipientPhone: '(11) 3031-5151',
      addressText: 'Rua dos Pinheiros, 620 - Pinheiros, São Paulo - SP',
      lat: -23.5664,
      lng: -46.6821,
      orderCode: 'PED-0991',
      notes: null,
      status: 'COMPLETED',
      currentRouteId: null,
    },
    {
      id: 'del-piloto-08',
      recipientName: 'Livraria Horizonte',
      recipientPhone: '(11) 3814-6262',
      addressText: 'Rua Teodoro Sampaio, 1450 - Pinheiros, São Paulo - SP',
      lat: -23.5612,
      lng: -46.6845,
      orderCode: 'PED-0992',
      notes: null,
      status: 'COMPLETED',
      currentRouteId: null,
    },
    {
      id: 'del-piloto-09',
      recipientName: 'Restaurante Sabor da Vila',
      recipientPhone: '(11) 3819-7373',
      addressText: 'Rua Fradique Coutinho, 980 - Pinheiros, São Paulo - SP',
      lat: -23.5597,
      lng: -46.6901,
      orderCode: 'PED-0993',
      notes: 'Tentar entregar antes das 11h30.',
      status: 'FAILED',
      currentRouteId: null,
    },
    // Pendentes livres (pool disponível)
    {
      id: 'del-piloto-10',
      recipientName: 'Pet Shop Amigo Fiel',
      recipientPhone: '(11) 3862-1212',
      addressText: 'Rua Cardoso de Almeida, 720 - Perdizes, São Paulo - SP',
      lat: -23.5396,
      lng: -46.6712,
      orderCode: 'PED-1007',
      notes: '2 sacos de ração 15kg.',
      status: 'PENDING',
      currentRouteId: null,
    },
    {
      id: 'del-piloto-11',
      recipientName: 'Estúdio Forma & Design',
      recipientPhone: '(11) 3661-4545',
      addressText: 'Av. Angélica, 1996 - Higienópolis, São Paulo - SP',
      lat: -23.5491,
      lng: -46.6584,
      orderCode: 'PED-1008',
      notes: 'Portaria recebe com assinatura.',
      status: 'PENDING',
      currentRouteId: null,
    },
    {
      id: 'del-piloto-12',
      recipientName: 'Distribuidora Ponto Certo',
      recipientPhone: '(11) 3227-8989',
      addressText: 'Rua Santa Ifigênia, 420 - Centro, São Paulo - SP',
      lat: -23.5405,
      lng: -46.6382,
      orderCode: 'PED-1009',
      notes: 'Ligar 10 min antes.',
      status: 'PENDING',
      currentRouteId: null,
    },
  ];

  for (const d of deliveriesSeed) {
    const normalized = normalizeAddress(d.addressText);
    await prisma.delivery.upsert({
      where: { id: d.id },
      update: {
        recipientName: d.recipientName,
        recipientPhone: d.recipientPhone,
        addressText: d.addressText,
        addressNormalized: normalized,
        lat: d.lat,
        lng: d.lng,
        orderCode: d.orderCode,
        notes: d.notes,
        status: d.status,
        currentRouteId: d.currentRouteId,
      },
      create: {
        id: d.id,
        tenantId: pilotTenant.id,
        recipientName: d.recipientName,
        recipientPhone: d.recipientPhone,
        addressText: d.addressText,
        addressNormalized: normalized,
        lat: d.lat,
        lng: d.lng,
        orderCode: d.orderCode,
        notes: d.notes,
        status: d.status,
        currentRouteId: d.currentRouteId,
      },
    });

    await prisma.geocodeCache.upsert({
      where: { addressNormalized: normalized },
      update: { formattedAddress: d.addressText, lat: d.lat, lng: d.lng, provider: 'OSM' },
      create: {
        addressNormalized: normalized,
        formattedAddress: d.addressText,
        lat: d.lat,
        lng: d.lng,
        provider: 'OSM',
      },
    });
  }

  // Paradas da rota publicada
  const publishedStops = ['del-piloto-01', 'del-piloto-02', 'del-piloto-03', 'del-piloto-04'];
  for (let i = 0; i < publishedStops.length; i++) {
    const stopId = `stop-pub-0${i + 1}`;
    await prisma.routeStop.upsert({
      where: { id: stopId },
      update: { sequenceOrder: i + 1 },
      create: {
        id: stopId,
        tenantId: pilotTenant.id,
        routeId: publishedRoute.id,
        deliveryId: publishedStops[i],
        sequenceOrder: i + 1,
        status: 'PENDING',
      },
    });
  }

  // Paradas da rota rascunho
  const draftStops = ['del-piloto-05', 'del-piloto-06'];
  for (let i = 0; i < draftStops.length; i++) {
    const stopId = `stop-draft-0${i + 1}`;
    await prisma.routeStop.upsert({
      where: { id: stopId },
      update: { sequenceOrder: i + 1 },
      create: {
        id: stopId,
        tenantId: pilotTenant.id,
        routeId: draftRoute.id,
        deliveryId: draftStops[i],
        sequenceOrder: i + 1,
        status: 'PENDING',
      },
    });
  }

  // Paradas da rota histórica concluída
  const historicStops = [
    {
      id: 'stop-hist-01',
      deliveryId: 'del-piloto-07',
      order: 1,
      status: 'COMPLETED',
      receiverName: 'Juliana (Caixa)',
      failureReason: null,
      executionNotes: 'Entregue sem intercorrências.',
    },
    {
      id: 'stop-hist-02',
      deliveryId: 'del-piloto-08',
      order: 2,
      status: 'COMPLETED',
      receiverName: 'Marcos',
      failureReason: null,
      executionNotes: null,
    },
    {
      id: 'stop-hist-03',
      deliveryId: 'del-piloto-09',
      order: 3,
      status: 'FAILED',
      receiverName: null,
      failureReason: 'ESTABLISHMENT_CLOSED',
      executionNotes: 'Porta fechada às 15h40.',
    },
  ];

  for (const s of historicStops) {
    await prisma.routeStop.upsert({
      where: { id: s.id },
      update: { sequenceOrder: s.order },
      create: {
        id: s.id,
        tenantId: pilotTenant.id,
        routeId: completedRoute.id,
        deliveryId: s.deliveryId,
        sequenceOrder: s.order,
        status: s.status,
        completedByDriverId: driverJoao.id,
        executedAt: new Date(Date.now() - 80000000),
        receiverName: s.receiverName,
        failureReason: s.failureReason,
        executionNotes: s.executionNotes,
      },
    });
  }

  // Log de auditoria exemplo na entrega com falha
  await prisma.deliveryStatusLog.upsert({
    where: { id: 'log-hist-03' },
    update: {},
    create: {
      id: 'log-hist-03',
      tenantId: pilotTenant.id,
      deliveryId: 'del-piloto-09',
      routeId: completedRoute.id,
      routeStopId: 'stop-hist-03',
      changedByUserId: driverJoao.id,
      previousStatus: 'IN_ROUTE',
      newStatus: 'FAILED',
      reason: 'ESTABLISHMENT_CLOSED',
      notes: 'Porta fechada às 15h40.',
    },
  });

  console.log('Seed executado com sucesso:', {
    superAdmin: 'admin@rotas.local',
    tenant: pilotTenant.name,
    manager: manager.email,
    drivers: [driverCarlos.email, driverJoao.email],
    deliveriesCount: deliveriesSeed.length,
  });
}

main()
  .catch((err) => {
    console.error('Erro ao executar seed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
