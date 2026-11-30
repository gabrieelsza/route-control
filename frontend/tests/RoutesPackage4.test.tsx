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
import type { RouteDetailResponse } from '../src/types/api';

vi.mock('../src/components/maps/RoutePreviewMap', () => ({
  RoutePreviewMap: ({ stops }: { stops: Array<{ id: string }> }) => (
    <div data-testid="route-preview-map">Mapa Leaflet Mock ({stops.length} paradas)</div>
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
    addStop: vi.fn(),
    removeStop: vi.fn(),
    optimizeRoute: vi.fn(),
    reorderStops: vi.fn(),
    publishRoute: vi.fn(),
    unpublishRoute: vi.fn(),
    cancelRoute: vi.fn(),
  },
}));

function renderRoutes(initialEntry: string) {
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

const sampleDraftDetail: RouteDetailResponse = {
  route: {
    id: 'route-draft-1',
    tenantId: 'tenant-1',
    driverId: 'drv-1',
    driver: {
      id: 'drv-1',
      name: 'Carlos Henrique',
      vehicleInfo: 'Fiat Fiorino',
      active: true,
    },
    title: 'Rota Manhã — Centro',
    routeDate: '2026-11-30',
    status: 'DRAFT',
    originAddress: 'Av. Paulista, 1000 - São Paulo',
    originLat: -23.5649,
    originLng: -46.652,
    returnToBase: false,
    estimatedDistanceMeters: 14000,
    estimatedDurationSeconds: 1800,
    baselineDistanceMeters: 14000,
    estimatedSavingsMeters: 0,
    savingsPercent: 0,
    publishedAt: null,
    startedAt: null,
    completedAt: null,
    counts: { total: 2, completed: 0, failed: 0, pending: 2 },
    createdAt: '2026-11-30T10:00:00.000Z',
    updatedAt: '2026-11-30T10:00:00.000Z',
  },
  stops: [
    {
      id: 'stop-1',
      routeId: 'route-draft-1',
      deliveryId: 'del-1',
      sequenceOrder: 1,
      status: 'PENDING',
      completedByDriverId: null,
      completedByDriverName: null,
      executedAt: null,
      receiverName: null,
      failureReason: null,
      executionNotes: null,
      delivery: {
        id: 'del-1',
        recipientName: 'Padaria Bela Vista',
        recipientPhone: null,
        addressText: 'Rua Frei Caneca, 512',
        lat: -23.5542,
        lng: -46.6531,
        geocoded: true,
        orderCode: 'PED-101',
        notes: null,
        status: 'PENDING',
      },
    },
    {
      id: 'stop-2',
      routeId: 'route-draft-1',
      deliveryId: 'del-2',
      sequenceOrder: 2,
      status: 'PENDING',
      completedByDriverId: null,
      completedByDriverName: null,
      executedAt: null,
      receiverName: null,
      failureReason: null,
      executionNotes: null,
      delivery: {
        id: 'del-2',
        recipientName: 'Farmácia Jardins',
        recipientPhone: null,
        addressText: 'Rua Augusta, 2150',
        lat: -23.5618,
        lng: -46.6625,
        geocoded: true,
        orderCode: 'PED-102',
        notes: null,
        status: 'PENDING',
      },
    },
  ],
};

describe('Pacote 4 — Planejamento de Rotas, Otimização, Mapa e Reordenação Manual', () => {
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
        defaultOriginAddress: 'Av. Paulista, 1000 - São Paulo',
        defaultOriginLat: -23.5649,
        defaultOriginLng: -46.652,
      },
    });

    vi.mocked(companyService.getCompanySummary).mockResolvedValue({
      id: 'tenant-1',
      name: 'Messias Entregas',
      document: null,
      status: 'ACTIVE',
      defaultOriginAddress: 'Av. Paulista, 1000 - São Paulo',
      defaultOriginLat: -23.5649,
      defaultOriginLng: -46.652,
      stats: {
        managersCount: 1,
        driversCount: 2,
        pendingDeliveriesCount: 5,
        activeRoutesCount: 1,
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
          createdAt: '2026-11-30T08:00:00.000Z',
          updatedAt: '2026-11-30T08:00:00.000Z',
        },
      ],
    });
  });

  it('RF-008 / RN-007: pré-preenche endereço padrão da empresa e permite criar rascunho de rota', async () => {
    vi.mocked(deliveryService.listDeliveries).mockResolvedValue({
      total: 1,
      counts: { all: 1, PENDING: 1, IN_ROUTE: 0, COMPLETED: 0, FAILED: 0, CANCELLED: 0 },
      items: [
        {
          id: 'del-10',
          tenantId: 'tenant-1',
          recipientName: 'Pet Shop Amigo Fiel',
          recipientPhone: null,
          addressText: 'Rua Cardoso de Almeida, 720',
          lat: -23.5396,
          lng: -46.6712,
          geocoded: true,
          orderCode: 'PED-1007',
          notes: null,
          status: 'PENDING',
          currentRouteId: null,
          currentRoute: null,
          attemptsCount: 0,
          lastAttempt: null,
          canBeScheduled: true,
          createdAt: '2026-11-30T08:00:00.000Z',
          updatedAt: '2026-11-30T08:00:00.000Z',
        },
      ],
    });

    vi.mocked(routeService.createRoute).mockResolvedValue(sampleDraftDetail);
    vi.mocked(routeService.getRoute).mockResolvedValue(sampleDraftDetail);

    renderRoutes('/app/rotas/nova');

    await waitFor(() => {
      expect(screen.getByDisplayValue('Av. Paulista, 1000 - São Paulo')).toBeInTheDocument();
      expect(screen.getByText('Pet Shop Amigo Fiel')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/TÍTULO \/ TURNO DA ROTA/i), {
      target: { value: 'Rota Manhã — Centro' },
    });
    fireEvent.change(screen.getByLabelText(/MOTORISTA ATIVO/i), {
      target: { value: 'drv-1' },
    });
    fireEvent.click(screen.getByText('Pet Shop Amigo Fiel'));
    fireEvent.click(screen.getByRole('button', { name: /Criar Rascunho da Rota/i }));

    await waitFor(() => {
      expect(routeService.createRoute).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Rota Manhã — Centro',
          driverId: 'drv-1',
          deliveryIds: ['del-10'],
          returnToBase: false,
        })
      );
    });
  });

  it('RF-009 / RF-010: otimiza sequência, reordena via botões ↑/↓ e libera a rota para o motorista', async () => {
    vi.mocked(routeService.getRoute).mockResolvedValue(sampleDraftDetail);

    vi.mocked(routeService.optimizeRoute).mockResolvedValue({
      ...sampleDraftDetail,
      route: {
        ...sampleDraftDetail.route,
        estimatedDistanceMeters: 10800,
        estimatedDurationSeconds: 1380,
        baselineDistanceMeters: 14000,
        estimatedSavingsMeters: 3200,
        savingsPercent: 22.9,
      },
      stops: [
        { ...sampleDraftDetail.stops[1], sequenceOrder: 1 },
        { ...sampleDraftDetail.stops[0], sequenceOrder: 2 },
      ],
      optimizationMeta: {
        provider: 'LOCAL_2OPT',
        fallbackUsed: true,
        baselineDistanceMeters: 14000,
        estimatedDistanceMeters: 10800,
        estimatedSavingsMeters: 3200,
        savingsPercent: 22.9,
        estimatedDurationSeconds: 1380,
        ungeocodedCount: 0,
        warning: 'Provedor externo indisponível. Fallback local utilizado.',
      },
    });

    vi.mocked(routeService.reorderStops).mockResolvedValue(sampleDraftDetail);

    vi.mocked(routeService.publishRoute).mockResolvedValue({
      ...sampleDraftDetail,
      route: {
        ...sampleDraftDetail.route,
        status: 'PUBLISHED',
        publishedAt: '2026-11-30T11:00:00.000Z',
      },
    });

    renderRoutes('/app/rotas/route-draft-1');

    await waitFor(() => {
      expect(screen.getByText('Padaria Bela Vista')).toBeInTheDocument();
      expect(screen.getByTestId('route-preview-map')).toBeInTheDocument();
    });

    // Otimizar
    fireEvent.click(screen.getByRole('button', { name: /Otimizar Sequência/i }));
    await waitFor(() => {
      expect(routeService.optimizeRoute).toHaveBeenCalledWith('route-draft-1');
      expect(screen.getByText(/FALLBACK LOCAL ATIVADO/i)).toBeInTheDocument();
      expect(screen.getAllByText(/3,2 km/i).length).toBeGreaterThanOrEqual(1);
    });

    // Reordenação manual via botão ↓ na parada 1
    fireEvent.click(screen.getByRole('button', { name: /Mover parada 1 para baixo/i }));
    await waitFor(() => {
      expect(routeService.reorderStops).toHaveBeenCalledWith('route-draft-1', [
        'stop-1',
        'stop-2',
      ]);
    });

    // Liberar Rota
    fireEvent.click(screen.getByRole('button', { name: /Liberar Rota/i }));
    await waitFor(() => {
      expect(routeService.publishRoute).toHaveBeenCalledWith('route-draft-1');
      expect(screen.getByText(/Rota liberada!/i)).toBeInTheDocument();
    });
  });

  it('lista rotas com métricas de distância, tempo e economia', async () => {
    vi.mocked(routeService.listRoutes).mockResolvedValue({
      items: [
        {
          ...sampleDraftDetail.route,
          estimatedDistanceMeters: 11400,
          estimatedDurationSeconds: 2100,
          baselineDistanceMeters: 13800,
          estimatedSavingsMeters: 2400,
          savingsPercent: 17.4,
        },
      ],
    });

    renderRoutes('/app/rotas');

    await waitFor(() => {
      expect(screen.getByText('Rota Manhã — Centro')).toBeInTheDocument();
      expect(screen.getByText(/11,4 km/i)).toBeInTheDocument();
      expect(screen.getByText(/ECONOMIA: 2,4 km/i)).toBeInTheDocument();
    });
  });
});
