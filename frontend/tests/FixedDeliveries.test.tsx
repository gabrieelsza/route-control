import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DeliveriesPage } from '../src/pages/manager/DeliveriesPage';
import { RouteBuilderPage } from '../src/pages/manager/RouteBuilderPage';
import { authService } from '../src/services/authService';
import { companyService } from '../src/services/companyService';
import { deliveryService } from '../src/services/deliveryService';
import { driverManagementService } from '../src/services/driverManagementService';
import { routeService } from '../src/services/routeService';
import type { FixedDeliveryItem, RouteDetailResponse } from '../src/types/api';

vi.mock('../src/components/maps/RoutePreviewMap', () => ({
  RoutePreviewMap: () => <div data-testid="route-preview-map">Mapa Mock</div>,
}));

vi.mock('../src/services/authService', () => ({
  authService: { me: vi.fn(), login: vi.fn(), logout: vi.fn() },
}));

vi.mock('../src/services/companyService', () => ({
  companyService: { getCompanySummary: vi.fn() },
}));

vi.mock('../src/services/driverManagementService', () => ({
  driverManagementService: { listDrivers: vi.fn() },
}));

vi.mock('../src/services/deliveryService', () => ({
  deliveryService: {
    listDeliveries: vi.fn(),
    listFixedDeliveries: vi.fn(),
    createFixedDelivery: vi.fn(),
    updateFixedDelivery: vi.fn(),
    deleteFixedDelivery: vi.fn(),
  },
}));

vi.mock('../src/services/routeService', () => ({
  routeService: {
    listRoutes: vi.fn(),
    getRoute: vi.fn(),
    createRoute: vi.fn(),
    addFixedStop: vi.fn(),
  },
}));

const sampleFixed: FixedDeliveryItem[] = [
  {
    id: 'fixed-sabin-as-01',
    tenantId: 'tenant-1',
    recipientName: 'Sabin — Centro Clínico Sul',
    region: 'Asa Sul',
    recipientPhone: null,
    addressText: 'SHLS 716, Conjunto L, Bloco 2 - Asa Sul, Brasília - DF',
    lat: -15.8265,
    lng: -47.9283,
    geocoded: true,
    orderCode: 'SAB-AS-01',
    isStandard: true,
    productNotes: null,
    notes: null,
    active: true,
    createdAt: '2026-12-10T10:00:00.000Z',
    updatedAt: '2026-12-10T10:00:00.000Z',
  },
  {
    id: 'fixed-sabin-luz-01',
    tenantId: 'tenant-1',
    recipientName: 'Sabin — Luziânia Centro',
    region: 'Luziânia (GO)',
    recipientPhone: null,
    addressText: 'Praça da Matriz, 88, Edifício Tamboril - Centro, Luziânia - GO',
    lat: -16.2528,
    lng: -47.9502,
    geocoded: true,
    orderCode: 'SAB-LUZ-01',
    isStandard: true,
    productNotes: null,
    notes: null,
    active: true,
    createdAt: '2026-12-10T10:00:00.000Z',
    updatedAt: '2026-12-10T10:00:00.000Z',
  },
];

function renderApp(initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/app/entregas" element={<DeliveriesPage />} />
          <Route path="/app/rotas/nova" element={<RouteBuilderPage />} />
          <Route path="/app/rotas/:id" element={<RouteBuilderPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('Entregas Fixas Reutilizáveis (RN-020)', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(authService.me).mockResolvedValue({
      user: {
        id: 'mgr-1',
        name: 'Messias Silva',
        email: 'messias@piloto.local',
        role: 'MANAGER',
        tenantId: 'tenant-1',
        tenantName: 'Messias Entregas — Brasília DF',
      },
      tenant: {
        id: 'tenant-1',
        name: 'Messias Entregas — Brasília DF',
        document: null,
        status: 'ACTIVE',
        defaultOriginAddress: 'Av. Recanto das Emas, Quadra 201 - Brasília - DF',
        defaultOriginLat: -15.904,
        defaultOriginLng: -48.0738,
      },
    });

    vi.mocked(companyService.getCompanySummary).mockResolvedValue({
      id: 'tenant-1',
      name: 'Messias Entregas — Brasília DF',
      document: null,
      status: 'ACTIVE',
      defaultOriginAddress: 'Av. Recanto das Emas, Quadra 201 - Brasília - DF',
      defaultOriginLat: -15.904,
      defaultOriginLng: -48.0738,
      stats: { managersCount: 1, driversCount: 1, pendingDeliveriesCount: 0, activeRoutesCount: 0 },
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
      total: 0,
      counts: { all: 0, PENDING: 0, IN_ROUTE: 0, COMPLETED: 0, FAILED: 0, CANCELLED: 0 },
      items: [],
    });

    vi.mocked(deliveryService.listFixedDeliveries).mockResolvedValue({
      items: sampleFixed,
      total: 2,
      totalAll: 2,
      activeCount: 2,
      regions: [
        { name: 'Asa Sul', count: 1 },
        { name: 'Luziânia (GO)', count: 1 },
      ],
    });

    vi.mocked(routeService.listRoutes).mockResolvedValue({ items: [] });
  });

  it('exibe automaticamente o catálogo de Entregas Fixas quando o perfil está limpo de entregas do dia', async () => {
    renderApp('/app/entregas');

    await waitFor(() => {
      expect(screen.getByText('Sabin — Centro Clínico Sul')).toBeInTheDocument();
      expect(screen.getByText('Sabin — Luziânia Centro')).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: /ENTREGAS FIXAS \(2\)/i })).toBeInTheDocument();
  });

  it('permite filtrar entregas fixas por região em Nova Rota e enviar fixedDeliveryIds', async () => {
    const createdDetail: RouteDetailResponse = {
      route: {
        id: 'route-fixed-1',
        tenantId: 'tenant-1',
        driverId: 'drv-1',
        driver: { id: 'drv-1', name: 'Carlos Henrique', vehicleInfo: 'Fiat Fiorino', active: true },
        title: 'Rota 10/12/2026',
        routeDate: '2026-12-10',
        status: 'DRAFT',
        originAddress: 'Av. Recanto das Emas, Quadra 201 - Brasília - DF',
        originLat: -15.904,
        originLng: -48.0738,
        returnToBase: false,
        isStandard: false,
        estimatedDistanceMeters: 15000,
        estimatedDurationSeconds: 1800,
        baselineDistanceMeters: 15000,
        estimatedSavingsMeters: 0,
        savingsPercent: 0,
        publishedAt: null,
        startedAt: null,
        completedAt: null,
        counts: { total: 1, completed: 0, failed: 0, pending: 1 },
        createdAt: '2026-12-10T10:00:00.000Z',
        updatedAt: '2026-12-10T10:00:00.000Z',
      },
      stops: [],
    };
    vi.mocked(routeService.createRoute).mockResolvedValue(createdDetail);
    vi.mocked(routeService.getRoute).mockResolvedValue(createdDetail);

    renderApp('/app/rotas/nova');

    await waitFor(() => {
      expect(screen.getByText('Sabin — Centro Clínico Sul')).toBeInTheDocument();
      expect(screen.getByText('Sabin — Luziânia Centro')).toBeInTheDocument();
    });

    // Filtra por Asa Sul
    fireEvent.change(screen.getByLabelText('Filtrar entregas fixas por região'), {
      target: { value: 'Asa Sul' },
    });

    expect(screen.getByText('Sabin — Centro Clínico Sul')).toBeInTheDocument();
    expect(screen.queryByText('Sabin — Luziânia Centro')).not.toBeInTheDocument();

    // Seleciona a unidade e cria rascunho
    fireEvent.click(screen.getByText('Sabin — Centro Clínico Sul'));
    fireEvent.click(screen.getByRole('button', { name: /Criar Rascunho da Rota/i }));

    await waitFor(() => {
      expect(routeService.createRoute).toHaveBeenCalledWith(
        expect.objectContaining({
          driverId: 'drv-1',
          deliveryIds: [],
          fixedDeliveryIds: ['fixed-sabin-as-01'],
        })
      );
    });
  });
});
