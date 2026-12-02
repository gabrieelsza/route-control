import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DriverRoutePage } from '../src/pages/driver/DriverRoutePage';
import { DeliveriesPage } from '../src/pages/manager/DeliveriesPage';
import { RouteBuilderPage } from '../src/pages/manager/RouteBuilderPage';
import { authService } from '../src/services/authService';
import { companyService } from '../src/services/companyService';
import { deliveryService } from '../src/services/deliveryService';
import { driverManagementService } from '../src/services/driverManagementService';
import { driverRoutesService } from '../src/services/driverRoutesService';
import { routeService } from '../src/services/routeService';

vi.mock('../src/components/maps/RoutePreviewMap', () => ({
  RoutePreviewMap: () => <div data-testid="mock-route-map">Mapa mock</div>,
}));

vi.mock('../src/services/authService', () => ({
  authService: {
    me: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
  },
}));

vi.mock('../src/services/companyService', () => ({
  companyService: {
    getCompanySummary: vi.fn(),
    updateCompany: vi.fn(),
    listManagers: vi.fn(),
    createManager: vi.fn(),
    updateManager: vi.fn(),
  },
}));

vi.mock('../src/services/driverManagementService', () => ({
  driverManagementService: {
    listDrivers: vi.fn(),
  },
}));

vi.mock('../src/services/deliveryService', () => ({
  deliveryService: {
    listDeliveries: vi.fn(),
    createDelivery: vi.fn(),
    updateDelivery: vi.fn(),
    deleteDelivery: vi.fn(),
    reopenDelivery: vi.fn(),
    validateImport: vi.fn(),
    confirmImport: vi.fn(),
    downloadTemplate: vi.fn(),
  },
}));

vi.mock('../src/services/routeService', () => ({
  routeService: {
    listRoutes: vi.fn(),
    getRoute: vi.fn(),
    createRoute: vi.fn(),
    updateRoute: vi.fn(),
    updateRouteNotes: vi.fn(),
    addStop: vi.fn(),
    removeStop: vi.fn(),
    optimizeRoute: vi.fn(),
    reorderStops: vi.fn(),
    publishRoute: vi.fn(),
    unpublishRoute: vi.fn(),
    cancelRoute: vi.fn(),
    changeDriver: vi.fn(),
    closeRoute: vi.fn(),
  },
}));

vi.mock('../src/services/driverRoutesService', () => ({
  driverRoutesService: {
    listMyRoutes: vi.fn(),
    getRoute: vi.fn(),
    startRoute: vi.fn(),
    completeStop: vi.fn(),
    failStop: vi.fn(),
    revertStop: vi.fn(),
    finishRoute: vi.fn(),
  },
}));

describe('Pacote 9 (v1.1) — Entregas Padrão, Privacidade de Produtos e Observações Gerais de Rota', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(authService.me).mockResolvedValue({
      user: {
        id: 'mgr-1',
        name: 'Messias',
        email: 'messias@piloto.local',
        role: 'MANAGER',
        tenantId: 't-1',
        tenantName: 'Messias Entregas',
      },
      tenant: {
        id: 't-1',
        name: 'Messias Entregas',
        document: null,
        status: 'ACTIVE',
        defaultOriginAddress: 'Av. Recanto das Emas, Quadra 201',
        defaultOriginLat: -15.904,
        defaultOriginLng: -48.0738,
        defaultProductNotes: 'Malote térmico lacrado',
      },
    });
  });

  it('RF-005 / RN-004: exibe badge ENTREGA PADRÃO, mostra produto apenas quando preenchido e permite omitir por privacidade no cadastro', async () => {
    vi.mocked(deliveryService.listDeliveries).mockResolvedValue({
      items: [
        {
          id: 'del-1',
          tenantId: 't-1',
          recipientName: 'Sabin Asa Sul',
          recipientPhone: null,
          addressText: 'SHLS 716 - Asa Sul, Brasília - DF',
          lat: -15.82,
          lng: -47.92,
          geocoded: true,
          orderCode: 'SAB-1',
          isStandard: true,
          productNotes: 'Malote térmico lacrado',
          notes: null,
          status: 'PENDING',
          currentRouteId: null,
          currentRoute: null,
          attemptsCount: 0,
          lastAttempt: null,
          canBeScheduled: true,
          createdAt: '2026-12-02T10:00:00.000Z',
          updatedAt: '2026-12-02T10:00:00.000Z',
        },
        {
          id: 'del-2',
          tenantId: 't-1',
          recipientName: 'Cliente Sigiloso',
          recipientPhone: null,
          addressText: 'CLSW 105 - Sudoeste, Brasília - DF',
          lat: -15.8,
          lng: -47.93,
          geocoded: true,
          orderCode: 'SIG-2',
          isStandard: false,
          productNotes: null,
          notes: null,
          status: 'PENDING',
          currentRouteId: null,
          currentRoute: null,
          attemptsCount: 0,
          lastAttempt: null,
          canBeScheduled: true,
          createdAt: '2026-12-02T10:00:00.000Z',
          updatedAt: '2026-12-02T10:00:00.000Z',
        },
      ],
      total: 2,
      counts: { all: 2, PENDING: 2, IN_ROUTE: 0, COMPLETED: 0, FAILED: 0, CANCELLED: 0 },
    });

    vi.mocked(deliveryService.createDelivery).mockResolvedValue({
      delivery: {
        id: 'del-3',
        tenantId: 't-1',
        recipientName: 'Nova Unidade',
        recipientPhone: null,
        addressText: 'SQS 308 - Asa Sul, Brasília - DF',
        lat: -15.81,
        lng: -47.91,
        geocoded: true,
        orderCode: null,
        isStandard: true,
        productNotes: null,
        notes: null,
        status: 'PENDING',
        currentRouteId: null,
        currentRoute: null,
        attemptsCount: 0,
        lastAttempt: null,
        canBeScheduled: true,
        createdAt: '2026-12-02T10:00:00.000Z',
        updatedAt: '2026-12-02T10:00:00.000Z',
      },
    });

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <DeliveriesPage />
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Sabin Asa Sul')).toBeInTheDocument();
    });

    expect(screen.getByText('ENTREGA PADRÃO')).toBeInTheDocument();
    expect(screen.getByText(/Malote térmico lacrado/)).toBeInTheDocument();

    // Abre modal Nova Entrega, marca Entrega Padrão (pré-preenche padrão), depois limpa por privacidade
    fireEvent.click(screen.getByRole('button', { name: /Nova Entrega/i }));

    fireEvent.change(screen.getByLabelText(/NOME DO DESTINATÁRIO/i), {
      target: { value: 'Nova Unidade' },
    });
    fireEvent.change(screen.getByLabelText(/ENDEREÇO COMPLETO/i), {
      target: { value: 'SQS 308 - Asa Sul, Brasília - DF' },
    });

    const standardCheckbox = screen.getByLabelText(/ENTREGA PADRÃO/i);
    fireEvent.click(standardCheckbox);

    const productInput = screen.getByLabelText(
      /OBSERVAÇÕES SOBRE O PRODUTO/i
    ) as HTMLInputElement;
    expect(productInput.value).toBe('Malote térmico lacrado');

    // Limpa explicitamente por privacidade
    fireEvent.change(productInput, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar Entrega/i }));

    await waitFor(() => {
      expect(deliveryService.createDelivery).toHaveBeenCalledWith(
        expect.objectContaining({
          recipientName: 'Nova Unidade',
          isStandard: true,
          productNotes: null,
        })
      );
    });
  });

  it('RF-012 / RN-004 / RN-018: motorista vê observações gerais da rota em destaque e omite bloco de produto quando nulo', async () => {
    vi.mocked(authService.me).mockResolvedValue({
      user: {
        id: 'drv-1',
        name: 'Carlos',
        email: 'carlos@piloto.local',
        role: 'DRIVER',
        tenantId: 't-1',
        tenantName: 'Messias Entregas',
      },
      tenant: {
        id: 't-1',
        name: 'Messias Entregas',
        document: null,
        status: 'ACTIVE',
        defaultOriginAddress: 'Base',
        defaultOriginLat: -15.9,
        defaultOriginLng: -48.07,
      },
    });

    vi.mocked(driverRoutesService.getRoute).mockResolvedValue({
      route: {
        id: 'route-1',
        title: 'Turno Manhã BSB',
        routeDate: '2026-12-02',
        status: 'IN_PROGRESS',
        originAddress: 'Av. Recanto das Emas',
        originLat: -15.9,
        originLng: -48.07,
        returnToBase: false,
        notes: 'Retirar malote extra no balcão 2 antes de sair.',
        estimatedDistanceMeters: 12000,
        estimatedDurationSeconds: 1800,
        publishedAt: '2026-12-02T08:00:00.000Z',
        startedAt: '2026-12-02T08:15:00.000Z',
        completedAt: null,
        counts: { total: 2, completed: 0, pending: 2, failed: 0 },
      },
      stops: [
        {
          id: 'stop-1',
          routeId: 'route-1',
          deliveryId: 'd-1',
          sequenceOrder: 1,
          status: 'PENDING',
          completedByDriverId: null,
          completedByDriverName: null,
          executedAt: null,
          receiverName: null,
          failureReason: null,
          executionNotes: null,
          delivery: {
            id: 'd-1',
            recipientName: 'Sabin Taguatinga',
            recipientPhone: null,
            addressText: 'QSA 02 - Taguatinga Sul',
            lat: -15.83,
            lng: -48.05,
            orderCode: 'SAB-10',
            isStandard: true,
            productNotes: 'Caixa refrigerada lacrada',
            notes: null,
            status: 'IN_ROUTE',
          },
        },
        {
          id: 'stop-2',
          routeId: 'route-1',
          deliveryId: 'd-2',
          sequenceOrder: 2,
          status: 'PENDING',
          completedByDriverId: null,
          completedByDriverName: null,
          executedAt: null,
          receiverName: null,
          failureReason: null,
          executionNotes: null,
          delivery: {
            id: 'd-2',
            recipientName: 'Destinatário Confidencial',
            recipientPhone: null,
            addressText: 'CLSW 105 - Sudoeste',
            lat: -15.8,
            lng: -47.93,
            orderCode: null,
            isStandard: false,
            productNotes: null,
            notes: null,
            status: 'IN_ROUTE',
          },
        },
      ],
      allStopsResolved: false,
    });

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/app/rotas/route-1']}>
          <Routes>
            <Route path="/app/rotas/:id" element={<DriverRoutePage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('OBSERVAÇÕES GERAIS DA ROTA')).toBeInTheDocument();
    });

    expect(
      screen.getByText('Retirar malote extra no balcão 2 antes de sair.')
    ).toBeInTheDocument();
    expect(screen.getByText('Caixa refrigerada lacrada')).toBeInTheDocument();
    expect(screen.getAllByText('OBSERVAÇÃO DO PRODUTO')).toHaveLength(1);
  });

  it('RF-011 / RN-018: gestor edita observações gerais de rota ativa chamando updateRouteNotes', async () => {
    vi.mocked(companyService.getCompanySummary).mockResolvedValue({
      id: 't-1',
      name: 'Messias Entregas',
      document: null,
      status: 'ACTIVE',
      defaultOriginAddress: 'Base',
      defaultOriginLat: -15.9,
      defaultOriginLng: -48.07,
      defaultProductNotes: null,
      stats: { managersCount: 1, driversCount: 2, pendingDeliveriesCount: 0, activeRoutesCount: 1 },
    });
    vi.mocked(driverManagementService.listDrivers).mockResolvedValue({ items: [] });

    const activeRoute = {
      route: {
        id: 'route-active-1',
        tenantId: 't-1',
        driverId: 'drv-1',
        driver: { id: 'drv-1', name: 'Carlos', vehicleInfo: 'Fiorino', active: true },
        title: 'Rota Ativa Sabin',
        routeDate: '2026-12-02',
        status: 'IN_PROGRESS' as const,
        originAddress: 'Av. Recanto das Emas',
        originLat: -15.9,
        originLng: -48.07,
        returnToBase: false,
        notes: 'Recado inicial',
        estimatedDistanceMeters: 10000,
        estimatedDurationSeconds: 1200,
        baselineDistanceMeters: 11000,
        estimatedSavingsMeters: 1000,
        savingsPercent: 9.1,
        publishedAt: '2026-12-02T08:00:00.000Z',
        startedAt: '2026-12-02T08:10:00.000Z',
        completedAt: null,
        counts: { total: 1, completed: 0, pending: 1, failed: 0 },
        createdAt: '2026-12-02T07:00:00.000Z',
        updatedAt: '2026-12-02T08:10:00.000Z',
      },
      stops: [],
    };

    vi.mocked(routeService.getRoute).mockResolvedValue(activeRoute);
    vi.mocked(routeService.updateRouteNotes).mockResolvedValue({
      ...activeRoute,
      route: { ...activeRoute.route, notes: 'Recado atualizado em campo' },
    });

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/app/rotas/route-active-1']}>
          <Routes>
            <Route path="/app/rotas/:id" element={<RouteBuilderPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue('Recado inicial')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Observações gerais da rota/i), {
      target: { value: 'Recado atualizado em campo' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Salvar Observações/i }));

    await waitFor(() => {
      expect(routeService.updateRouteNotes).toHaveBeenCalledWith(
        'route-active-1',
        'Recado atualizado em campo'
      );
    });
  });
});
