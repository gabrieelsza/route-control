import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LiveDeliveriesMapPage } from '../src/pages/manager/LiveDeliveriesMapPage';
import { authService } from '../src/services/authService';
import { companyService } from '../src/services/companyService';
import { dashboardService } from '../src/services/dashboardService';
import type { DashboardLiveMapResponse } from '../src/types/api';

vi.mock('../src/components/maps/DailyDeliveriesLiveMap', () => ({
  DailyDeliveriesLiveMap: ({
    deliveries,
    onSelectDelivery,
  }: {
    deliveries: DashboardLiveMapResponse['deliveries'];
    onSelectDelivery: (id: string) => void;
  }) => (
    <div data-testid="mock-daily-live-map">
      {deliveries.map((item) => (
        <button
          key={item.id}
          type="button"
          data-testid={`map-pin-${item.mapNumber}`}
          data-status={item.mapStatus}
          onClick={() => onSelectDelivery(item.id)}
        >
          Pin #{item.mapNumber}
        </button>
      ))}
    </div>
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

vi.mock('../src/services/dashboardService', () => ({
  dashboardService: {
    getToday: vi.fn(),
    getLiveMap: vi.fn(),
    listHistoryRoutes: vi.fn(),
    getHistoryRouteDetail: vi.fn(),
  },
}));

const sampleLiveMap: DashboardLiveMapResponse = {
  date: '2026-12-09',
  base: {
    address: 'Av. Recanto das Emas, Quadra 201 - Brasília - DF',
    lat: -15.904,
    lng: -48.0738,
  },
  summary: {
    total: 3,
    completed: 1,
    pending: 1,
    issues: 1,
    geocodedCount: 3,
    ungeocodedCount: 0,
    routesCount: 1,
  },
  routes: [
    {
      id: 'route-1',
      title: 'Rota Sabin Asa Sul — Centros Médicos',
      status: 'IN_PROGRESS',
      driverName: 'Carlos Henrique',
      vehicleInfo: 'Fiorino',
      totalStops: 3,
      estimatedDistanceKm: 36.4,
      originLat: -15.904,
      originLng: -48.0738,
      lastLocation: null,
      pathCoordinates: [],
    },
  ],
  deliveries: [
    {
      id: 'stop-1',
      mapNumber: 1,
      deliveryId: 'del-1',
      recipientName: 'Sabin — Via Brasil (Asa Sul)',
      mapStatus: 'COMPLETED',
      rawStatus: 'COMPLETED',
      lat: -15.8168,
      lng: -47.9165,
      distanceKm: 25.3,
      legDistanceKm: 25.3,
      description: {
        orderCode: 'SAB-VB-2X78',
        productNotes: 'Carga: 2 X 78 kits de coleta',
        notes: 'Entregar na doca técnica',
        addressText: 'SGAS 710/910, Centro Clínico Via Brasil - Asa Sul, Brasília - DF',
        recipientPhone: '(61) 3329-8000',
        isStandard: true,
        failureReason: null,
        executionNotes: 'Entregue sem avarias',
        receiverName: 'Camila',
        executedAt: '2026-12-09T10:15:00.000Z',
      },
      route: {
        id: 'route-1',
        title: 'Rota Sabin Asa Sul — Centros Médicos',
        status: 'IN_PROGRESS',
        driverName: 'Carlos Henrique',
        vehicleInfo: 'Fiorino',
        sequenceOrder: 1,
        totalStops: 3,
        estimatedDistanceKm: 36.4,
        estimatedDurationSeconds: 4320,
      },
    },
    {
      id: 'stop-2',
      mapNumber: 2,
      deliveryId: 'del-2',
      recipientName: 'Sabin — Luziânia Centro (Praça da Matriz)',
      mapStatus: 'PENDING',
      rawStatus: 'PENDING',
      lat: -16.2528,
      lng: -47.9502,
      distanceKm: 53.2,
      legDistanceKm: 16.4,
      description: {
        orderCode: 'SAB-LUZ1-048',
        productNotes: 'Carga: 48 kits laboratoriais',
        notes: 'Edifício Tamboril térreo',
        addressText: 'Praça da Matriz, 88 - Centro, Luziânia - GO',
        recipientPhone: '(61) 3329-8000',
        isStandard: true,
        failureReason: null,
        executionNotes: null,
        receiverName: null,
        executedAt: null,
      },
      route: {
        id: 'route-1',
        title: 'Rota Sabin Asa Sul — Centros Médicos',
        status: 'IN_PROGRESS',
        driverName: 'Carlos Henrique',
        vehicleInfo: 'Fiorino',
        sequenceOrder: 2,
        totalStops: 3,
        estimatedDistanceKm: 36.4,
        estimatedDurationSeconds: 4320,
      },
    },
    {
      id: 'stop-3',
      mapNumber: 3,
      deliveryId: 'del-3',
      recipientName: 'Sabin — Hospital DF Star',
      mapStatus: 'ISSUE',
      rawStatus: 'FAILED',
      lat: -15.8235,
      lng: -47.9228,
      distanceKm: 23.8,
      legDistanceKm: 1.9,
      description: {
        orderCode: 'SAB-DFS-036',
        productNotes: 'Carga: 36 kits hospitalares',
        notes: 'Subsolo de fornecedores',
        addressText: 'SGAS 914, Conj H - Asa Sul, Brasília - DF',
        recipientPhone: '(61) 3329-8000',
        isStandard: true,
        failureReason: 'ESTABLISHMENT_CLOSED',
        executionNotes: 'Doca em higienização',
        receiverName: null,
        executedAt: '2026-12-09T10:40:00.000Z',
      },
      route: {
        id: 'route-1',
        title: 'Rota Sabin Asa Sul — Centros Médicos',
        status: 'IN_PROGRESS',
        driverName: 'Carlos Henrique',
        vehicleInfo: 'Fiorino',
        sequenceOrder: 3,
        totalStops: 3,
        estimatedDistanceKm: 36.4,
        estimatedDurationSeconds: 4320,
      },
    },
  ],
};

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/app/mapa-entregas']}>
        <Routes>
          <Route path="/app/mapa-entregas" element={<LiveDeliveriesMapPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('Mapa Único de Entregas do Dia (NavBar + Mapa Numerado + Detalhes ao Clicar)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(authService.me).mockResolvedValue({
      user: {
        id: 'mgr-1',
        name: 'Messias Silva',
        email: 'messias@piloto.local',
        role: 'MANAGER',
        tenantId: 'tenant-messias-piloto',
        tenantName: 'Messias Entregas — Brasília DF',
      },
      tenant: null,
    });
    vi.mocked(companyService.getCompanySummary).mockResolvedValue({
      id: 'tenant-messias-piloto',
      name: 'Messias Entregas — Brasília DF',
      document: null,
      status: 'ACTIVE',
      defaultOriginAddress: 'Recanto das Emas, Brasília - DF',
      defaultOriginLat: -15.904,
      defaultOriginLng: -48.0738,
      stats: {
        managersCount: 1,
        driversCount: 2,
        pendingDeliveriesCount: 10,
        activeRoutesCount: 4,
      },
    });
    vi.mocked(dashboardService.getLiveMap).mockResolvedValue(sampleLiveMap);
  });

  it('exibe link Mapa Ao Vivo na NavBar, lista cada unidade só com status e nome, e ao clicar exibe nome, descrição, km de distância e rota', async () => {
    renderPage();

    // Link na NavBar
    const navLink = await screen.findByRole('link', { name: 'Mapa Ao Vivo' });
    expect(navLink).toHaveAttribute('href', '/app/mapa-entregas');

    // Todas as unidades numeradas no mapa com status verde (COMPLETED), amarelo (PENDING) e vermelho (ISSUE)
    expect(await screen.findByTestId('map-pin-1')).toHaveAttribute('data-status', 'COMPLETED');
    expect(screen.getByTestId('map-pin-2')).toHaveAttribute('data-status', 'PENDING');
    expect(screen.getByTestId('map-pin-3')).toHaveAttribute('data-status', 'ISSUE');

    // Lista contém nome e status atual, sem exibir descrição completa antes do clique
    expect(screen.getByText('Sabin — Via Brasil (Asa Sul)')).toBeInTheDocument();
    expect(screen.getByText('Sabin — Luziânia Centro (Praça da Matriz)')).toBeInTheDocument();
    expect(screen.getByText('Sabin — Hospital DF Star')).toBeInTheDocument();
    expect(screen.queryByText(/Carga: 2 X 78 kits de coleta/i)).not.toBeInTheDocument();

    // Ao clicar no pino #1, exibe nome, descrição da entrega, km de distância e rota
    fireEvent.click(screen.getByTestId('map-pin-1'));

    expect(await screen.findByText(/Carga: 2 X 78 kits de coleta/i)).toBeInTheDocument();
    expect(screen.getByText('25,3 km')).toBeInTheDocument();
    expect(screen.getByText('Rota Sabin Asa Sul — Centros Médicos')).toBeInTheDocument();
    expect(screen.getByText(/PARADA #1\/3/i)).toBeInTheDocument();

    // Filtra apenas por Pendências (vermelho)
    fireEvent.click(screen.getByRole('button', { name: /Pendências \(1\)/i }));
    await waitFor(() => {
      expect(screen.queryByTestId('map-pin-1')).not.toBeInTheDocument();
      expect(screen.getByTestId('map-pin-3')).toBeInTheDocument();
    });
  });
});
