import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RouteBuilderPage } from '../src/pages/manager/RouteBuilderPage';
import { RoutesPage } from '../src/pages/manager/RoutesPage';
import { authService } from '../src/services/authService';
import { companyService } from '../src/services/companyService';
import { deliveryService } from '../src/services/deliveryService';
import { driverManagementService } from '../src/services/driverManagementService';
import { routeService } from '../src/services/routeService';
import type { RouteDetailResponse, RouteSummaryItem } from '../src/types/api';

vi.mock('../src/components/maps/RoutePreviewMap', () => ({
  RoutePreviewMap: ({ stops }: { stops: Array<{ id: string }> }) => (
    <div data-testid="route-preview-map">Mapa Mock ({stops.length} paradas)</div>
  ),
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
  },
}));

vi.mock('../src/services/routeService', () => ({
  routeService: {
    listRoutes: vi.fn(),
    getRoute: vi.fn(),
    createRoute: vi.fn(),
    updateRoute: vi.fn(),
    updateRouteNotes: vi.fn(),
    updateRouteStandard: vi.fn(),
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

function renderApp(initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/app/rotas" element={<RoutesPage />} />
          <Route path="/app/rotas/nova" element={<RouteBuilderPage />} />
          <Route path="/app/rotas/:id" element={<RouteBuilderPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

const standardRouteSummary: RouteSummaryItem = {
  id: 'route-std-1',
  tenantId: 'tenant-1',
  driverId: 'drv-1',
  driver: {
    id: 'drv-1',
    name: 'Carlos Henrique',
    vehicleInfo: 'Fiat Fiorino',
    active: true,
  },
  title: 'Rota Sabin Brasília — Manhã',
  routeDate: '2026-12-01',
  status: 'COMPLETED',
  originAddress: 'Av. Recanto das Emas, Quadra 201 - Brasília - DF',
  originLat: -15.904,
  originLng: -48.0738,
  returnToBase: true,
  isStandard: true,
  notes: 'Conferir lacre térmico na saída.',
  estimatedDistanceMeters: 42000,
  estimatedDurationSeconds: 4800,
  baselineDistanceMeters: 48000,
  estimatedSavingsMeters: 6000,
  savingsPercent: 12.5,
  publishedAt: '2026-12-01T08:00:00.000Z',
  startedAt: '2026-12-01T08:15:00.000Z',
  completedAt: '2026-12-01T11:30:00.000Z',
  counts: { total: 2, completed: 2, failed: 0, pending: 0 },
  createdAt: '2026-12-01T07:50:00.000Z',
  updatedAt: '2026-12-01T11:30:00.000Z',
};

const standardRouteDetail: RouteDetailResponse = {
  route: standardRouteSummary,
  stops: [
    {
      id: 'stop-std-1',
      routeId: 'route-std-1',
      deliveryId: 'del-std-1',
      sequenceOrder: 1,
      status: 'COMPLETED',
      completedByDriverId: 'drv-1',
      completedByDriverName: 'Carlos Henrique',
      executedAt: '2026-12-01T09:00:00.000Z',
      receiverName: 'Recepção',
      failureReason: null,
      executionNotes: null,
      delivery: {
        id: 'del-std-1',
        recipientName: 'Sabin — Taguatinga Sul',
        recipientPhone: null,
        addressText: 'QSA 02, Lote 15 - Taguatinga Sul, Brasília - DF',
        lat: -15.835,
        lng: -48.056,
        geocoded: true,
        orderCode: 'SAB-01',
        isStandard: true,
        productNotes: 'Malote térmico',
        notes: null,
        status: 'COMPLETED',
      },
    },
    {
      id: 'stop-std-2',
      routeId: 'route-std-1',
      deliveryId: 'del-std-2',
      sequenceOrder: 2,
      status: 'COMPLETED',
      completedByDriverId: 'drv-1',
      completedByDriverName: 'Carlos Henrique',
      executedAt: '2026-12-01T10:00:00.000Z',
      receiverName: 'Portaria',
      failureReason: null,
      executionNotes: null,
      delivery: {
        id: 'del-std-2',
        recipientName: 'Sabin — Águas Claras',
        recipientPhone: null,
        addressText: 'Av. das Araucárias, Lote 1835 - Águas Claras, Brasília - DF',
        lat: -15.8371,
        lng: -48.0273,
        geocoded: true,
        orderCode: 'SAB-02',
        isStandard: false,
        productNotes: null,
        notes: null,
        status: 'COMPLETED',
      },
    },
  ],
};

describe('v1.2 — Nova Rota sem Bloqueio e Reutilização de Rotas Padrão', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(authService.me).mockResolvedValue({
      user: {
        id: 'mgr-1',
        name: 'Messias',
        email: 'messias@piloto.local',
        role: 'MANAGER',
        tenantId: 'tenant-1',
        tenantName: 'Messias Entregas',
      },
      tenant: {
        id: 'tenant-1',
        name: 'Messias Entregas',
        document: null,
        status: 'ACTIVE',
        defaultOriginAddress: 'Av. Recanto das Emas, Quadra 201 - Brasília - DF',
        defaultOriginLat: -15.904,
        defaultOriginLng: -48.0738,
      },
    });

    vi.mocked(companyService.getCompanySummary).mockResolvedValue({
      id: 'tenant-1',
      name: 'Messias Entregas',
      document: null,
      status: 'ACTIVE',
      defaultOriginAddress: 'Av. Recanto das Emas, Quadra 201 - Brasília - DF',
      defaultOriginLat: -15.904,
      defaultOriginLng: -48.0738,
      stats: {
        managersCount: 1,
        driversCount: 1,
        pendingDeliveriesCount: 1,
        activeRoutesCount: 0,
      },
    });

    vi.mocked(driverManagementService.listDrivers).mockResolvedValue({
      items: [
        {
          id: 'drv-1',
          tenantId: 'tenant-1',
          name: 'Carlos Henrique',
          email: 'carlos@piloto.local',
          phone: null,
          vehicleInfo: 'Fiat Fiorino',
          role: 'DRIVER',
          active: true,
          createdAt: '2026-12-01T08:00:00.000Z',
          updatedAt: '2026-12-01T08:00:00.000Z',
        },
      ],
    });

    vi.mocked(deliveryService.listDeliveries).mockResolvedValue({
      total: 1,
      counts: { all: 1, PENDING: 1, IN_ROUTE: 0, COMPLETED: 0, FAILED: 0, CANCELLED: 0 },
      items: [
        {
          id: 'del-avulsa-1',
          tenantId: 'tenant-1',
          recipientName: 'Sabin — Asa Sul',
          recipientPhone: null,
          addressText: 'SHLS 716 - Asa Sul, Brasília - DF',
          lat: -15.8261,
          lng: -47.9267,
          geocoded: true,
          orderCode: 'SAB-99',
          notes: null,
          status: 'PENDING',
          currentRouteId: null,
          currentRoute: null,
          attemptsCount: 0,
          lastAttempt: null,
          canBeScheduled: true,
          createdAt: '2026-12-03T08:00:00.000Z',
          updatedAt: '2026-12-03T08:00:00.000Z',
        },
      ],
    });

    vi.mocked(routeService.listRoutes).mockResolvedValue({
      items: [standardRouteSummary],
    });
  });

  it('envia Nova Rota selecionando entregas disponíveis sem precisar preencher título (motorista único auto-selecionado e base herdada)', async () => {
    const createdResponse: RouteDetailResponse = {
      ...standardRouteDetail,
      route: { ...standardRouteSummary, id: 'route-created-1', status: 'DRAFT', title: 'Rota 03/12/2026' },
    };
    vi.mocked(routeService.createRoute).mockResolvedValue(createdResponse);
    vi.mocked(routeService.getRoute).mockResolvedValue(createdResponse);

    renderApp('/app/rotas/nova');

    await waitFor(() => {
      expect(screen.getByText('Sabin — Asa Sul')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Av. Recanto das Emas, Quadra 201 - Brasília - DF')).toBeInTheDocument();
    });

    // Marca entrega disponível e envia direto SEM preencher título
    fireEvent.click(screen.getByText('Sabin — Asa Sul'));
    fireEvent.click(screen.getByRole('button', { name: /Criar Rascunho da Rota/i }));

    await waitFor(() => {
      expect(routeService.createRoute).toHaveBeenCalledWith(
        expect.objectContaining({
          title: undefined,
          driverId: 'drv-1',
          deliveryIds: ['del-avulsa-1'],
          isStandard: false,
        })
      );
    });
  });

  it('ao selecionar uma Rota Padrão, preenche os campos acima automaticamente e permite escolher quais paradas reutilizar', async () => {
    vi.mocked(routeService.getRoute).mockResolvedValue(standardRouteDetail);
    const createdResponse: RouteDetailResponse = {
      ...standardRouteDetail,
      route: { ...standardRouteSummary, id: 'route-reused-1', status: 'DRAFT' },
    };
    vi.mocked(routeService.createRoute).mockResolvedValue(createdResponse);

    renderApp('/app/rotas/nova');

    await waitFor(() => {
      expect(screen.getByText('Rota Sabin Brasília — Manhã')).toBeInTheDocument();
    });

    // Clica no card da Rota Padrão
    fireEvent.click(screen.getByText('Rota Sabin Brasília — Manhã'));

    await waitFor(() => {
      expect(screen.getByDisplayValue('Rota Sabin Brasília — Manhã')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Conferir lacre térmico na saída.')).toBeInTheDocument();
      expect(screen.getByText('Sabin — Taguatinga Sul')).toBeInTheDocument();
      expect(screen.getByText('Sabin — Águas Claras')).toBeInTheDocument();
    });

    // Desmarca a segunda parada e envia
    fireEvent.click(screen.getByText('Sabin — Águas Claras'));
    fireEvent.click(screen.getByRole('button', { name: /Criar Rascunho da Rota/i }));

    await waitFor(() => {
      expect(routeService.createRoute).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Rota Sabin Brasília — Manhã',
          driverId: 'drv-1',
          sourceRouteId: 'route-std-1',
          sourceStopIds: ['stop-std-1'],
          returnToBase: true,
        })
      );
    });
  });

  it('na listagem de Rotas, exibe badge ROTA PADRÃO, permite filtrar por Rotas Padrão e alternar status padrão', async () => {
    vi.mocked(routeService.updateRouteStandard).mockResolvedValue({
      ...standardRouteDetail,
      route: { ...standardRouteSummary, isStandard: false },
    });

    renderApp('/app/rotas');

    await waitFor(() => {
      expect(screen.getByText('Rota Sabin Brasília — Manhã')).toBeInTheDocument();
      expect(screen.getByText('ROTA PADRÃO')).toBeInTheDocument();
    });

    // Ativa filtro ROTAS PADRÃO
    fireEvent.click(screen.getByRole('button', { name: /ROTAS PADRÃO/i }));
    await waitFor(() => {
      expect(routeService.listRoutes).toHaveBeenCalledWith(
        expect.objectContaining({ standardOnly: true })
      );
    });

    // Aguarda recarregar a lista filtrada e clica em Padrão para desmarcar
    const toggleBtn = await screen.findByRole('button', { name: /^Padrão$/i });
    fireEvent.click(toggleBtn);
    await waitFor(() => {
      expect(routeService.updateRouteStandard).toHaveBeenCalledWith('route-std-1', false);
    });
  });
});
