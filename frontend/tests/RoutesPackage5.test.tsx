import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RouteBuilderPage } from '../src/pages/manager/RouteBuilderPage';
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
    changeDriver: vi.fn(),
    closeRoute: vi.fn(),
  },
}));

function renderActiveRoute(initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/app/rotas/:id" element={<RouteBuilderPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

const sampleInProgressRoute: RouteDetailResponse = {
  route: {
    id: 'route-active-1',
    tenantId: 'tenant-1',
    driverId: 'drv-1',
    driver: {
      id: 'drv-1',
      name: 'Carlos Henrique',
      vehicleInfo: 'Fiat Fiorino',
      active: true,
    },
    title: 'Rota Manhã — Em Execução',
    routeDate: '2026-11-30',
    status: 'IN_PROGRESS',
    originAddress: 'Av. Paulista, 1000 - São Paulo',
    originLat: -23.5649,
    originLng: -46.652,
    returnToBase: false,
    estimatedDistanceMeters: 12000,
    estimatedDurationSeconds: 1800,
    baselineDistanceMeters: 14000,
    estimatedSavingsMeters: 2000,
    savingsPercent: 14.3,
    publishedAt: '2026-11-30T08:00:00.000Z',
    startedAt: '2026-11-30T08:30:00.000Z',
    completedAt: null,
    counts: { total: 3, completed: 1, failed: 0, pending: 2 },
    createdAt: '2026-11-30T07:30:00.000Z',
    updatedAt: '2026-11-30T08:30:00.000Z',
  },
  stops: [
    {
      id: 'stop-completed-1',
      routeId: 'route-active-1',
      deliveryId: 'del-1',
      sequenceOrder: 1,
      status: 'COMPLETED',
      completedByDriverId: 'drv-1',
      completedByDriverName: 'Carlos Henrique',
      executedAt: '2026-11-30T09:05:00.000Z',
      receiverName: 'Recepção Maria',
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
        status: 'COMPLETED',
      },
    },
    {
      id: 'stop-pending-2',
      routeId: 'route-active-1',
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
        status: 'IN_ROUTE',
      },
    },
    {
      id: 'stop-pending-3',
      routeId: 'route-active-1',
      deliveryId: 'del-3',
      sequenceOrder: 3,
      status: 'PENDING',
      completedByDriverId: null,
      completedByDriverName: null,
      executedAt: null,
      receiverName: null,
      failureReason: null,
      executionNotes: null,
      delivery: {
        id: 'del-3',
        recipientName: 'Mercado São José',
        recipientPhone: null,
        addressText: 'Alameda Lorena, 840',
        lat: -23.5683,
        lng: -46.6641,
        geocoded: true,
        orderCode: 'PED-103',
        notes: null,
        status: 'IN_ROUTE',
      },
    },
  ],
};

describe('Pacote 5 — Gestão de Imprevistos em Rota Ativa (RF-011, RN-011, RN-016)', () => {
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
        pendingDeliveriesCount: 3,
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
        {
          id: 'drv-2',
          tenantId: 'tenant-1',
          name: 'João Pedro',
          email: 'joao@piloto.local',
          phone: null,
          vehicleInfo: 'Honda CG 160',
          role: 'DRIVER',
          active: true,
          createdAt: '2026-11-30T08:00:00.000Z',
          updatedAt: '2026-11-30T08:00:00.000Z',
        },
      ],
    });

    vi.mocked(deliveryService.listDeliveries).mockResolvedValue({
      total: 1,
      counts: { all: 1, PENDING: 1, IN_ROUTE: 0, COMPLETED: 0, FAILED: 0, CANCELLED: 0 },
      items: [
        {
          id: 'del-urgent',
          tenantId: 'tenant-1',
          recipientName: 'Cliente Urgente VIP',
          recipientPhone: null,
          addressText: 'Rua Vergueiro, 2200',
          lat: -23.584,
          lng: -46.64,
          geocoded: true,
          orderCode: 'PED-999',
          notes: null,
          status: 'PENDING',
          currentRouteId: null,
          currentRoute: null,
          attemptsCount: 0,
          lastAttempt: null,
          canBeScheduled: true,
          createdAt: '2026-11-30T09:00:00.000Z',
          updatedAt: '2026-11-30T09:00:00.000Z',
        },
      ],
    });
  });

  it('RF-011 / RN-011: trava parada concluída com autoria original, permite incluir urgente, remover pendente e trocar motorista', async () => {
    vi.mocked(routeService.getRoute).mockResolvedValue(sampleInProgressRoute);

    vi.mocked(routeService.addStop).mockResolvedValue({
      ...sampleInProgressRoute,
      route: {
        ...sampleInProgressRoute.route,
        counts: { total: 4, completed: 1, failed: 0, pending: 3 },
      },
      stops: [
        ...sampleInProgressRoute.stops,
        {
          id: 'stop-urgent-4',
          routeId: 'route-active-1',
          deliveryId: 'del-urgent',
          sequenceOrder: 4,
          status: 'PENDING',
          completedByDriverId: null,
          completedByDriverName: null,
          executedAt: null,
          receiverName: null,
          failureReason: null,
          executionNotes: null,
          delivery: {
            id: 'del-urgent',
            recipientName: 'Cliente Urgente VIP',
            recipientPhone: null,
            addressText: 'Rua Vergueiro, 2200',
            lat: -23.584,
            lng: -46.64,
            geocoded: true,
            orderCode: 'PED-999',
            notes: null,
            status: 'IN_ROUTE',
          },
        },
      ],
    });

    vi.mocked(routeService.removeStop).mockResolvedValue({
      ...sampleInProgressRoute,
      route: {
        ...sampleInProgressRoute.route,
        counts: { total: 2, completed: 1, failed: 0, pending: 1 },
      },
      stops: [sampleInProgressRoute.stops[0], { ...sampleInProgressRoute.stops[2], sequenceOrder: 2 }],
    });

    vi.mocked(routeService.changeDriver).mockResolvedValue({
      ...sampleInProgressRoute,
      route: {
        ...sampleInProgressRoute.route,
        driverId: 'drv-2',
        driver: {
          id: 'drv-2',
          name: 'João Pedro',
          vehicleInfo: 'Honda CG 160',
          active: true,
        },
      },
      driverChange: {
        previousDriverId: 'drv-1',
        previousDriverName: 'Carlos Henrique',
        newDriverId: 'drv-2',
        newDriverName: 'João Pedro',
        preservedCompletedStopsCount: 1,
      },
    });

    renderActiveRoute('/app/rotas/route-active-1');

    // Parada concluída aparece travada com autoria original e sem botão de remover
    await waitFor(() => {
      expect(screen.getByText('[ TRAVADA ]')).toBeInTheDocument();
      expect(screen.getByText(/CONCLUÍDA POR Carlos Henrique/i)).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /Remover parada 1 da rota/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Remover parada 2 da rota/i })).toBeInTheDocument();

    // 1. Incluir Entrega Urgente em rota ativa
    fireEvent.click(screen.getByRole('button', { name: /Incluir Entrega Urgente/i }));
    await waitFor(() => {
      expect(screen.getByText('Cliente Urgente VIP')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Incluir$/i }));
    await waitFor(() => {
      expect(routeService.addStop).toHaveBeenCalledWith('route-active-1', 'del-urgent');
    });

    // Fecha modal de inclusão
    fireEvent.click(screen.getByRole('button', { name: /Fechar janela/i }));

    // 2. Remover parada pendente com confirmação em rota ativa
    fireEvent.click(screen.getByRole('button', { name: /Remover parada 2 da rota/i }));
    await waitFor(() => {
      expect(screen.getByText(/Remover Parada da Rota Ativa\?/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Confirmar Remoção/i }));
    await waitFor(() => {
      expect(routeService.removeStop).toHaveBeenCalledWith('route-active-1', 'stop-pending-2');
    });

    // 3. Trocar Motorista preservando entregas já concluídas (RN-011)
    fireEvent.click(screen.getAllByRole('button', { name: /Trocar Motorista/i })[0]);
    await waitFor(() => {
      expect(screen.getByText(/Proteção de Histórico \(RN-011\)/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Confirmar Troca/i }));
    await waitFor(() => {
      expect(routeService.changeDriver).toHaveBeenCalledWith('route-active-1', 'drv-2');
      expect(screen.getByText(/Motorista alterado para João Pedro/i)).toBeInTheDocument();
    });
  });

  it('RF-011 / RN-016: encerra rota manualmente enviando observação e devolvendo pendentes à carteira', async () => {
    vi.mocked(routeService.getRoute).mockResolvedValue(sampleInProgressRoute);

    vi.mocked(routeService.closeRoute).mockResolvedValue({
      route: {
        ...sampleInProgressRoute.route,
        status: 'COMPLETED',
        completedAt: '2026-11-30T11:15:00.000Z',
        counts: { total: 1, completed: 1, failed: 0, pending: 0 },
      },
      stops: [sampleInProgressRoute.stops[0]],
      closureSummary: {
        returnedToPoolCount: 2,
        completedCount: 1,
        failedCount: 0,
      },
    });

    renderActiveRoute('/app/rotas/route-active-1');

    await waitFor(() => {
      expect(screen.getByText('Rota Manhã — Em Execução')).toBeInTheDocument();
    });

    fireEvent.click(screen.getAllByRole('button', { name: /Encerrar Rota/i })[0]);

    await waitFor(() => {
      expect(screen.getByText(/Encerrar Rota Manualmente\?/i)).toBeInTheDocument();
      expect(screen.getByText(/PENDENTES \(2\)/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/MOTIVO \/ OBSERVAÇÃO/i), {
      target: { value: 'Quebra de veículo na Av. Paulista' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Confirmar Encerramento/i }));

    await waitFor(() => {
      expect(routeService.closeRoute).toHaveBeenCalledWith('route-active-1', {
        notes: 'Quebra de veículo na Av. Paulista',
      });
      expect(
        screen.getByText(/2 entrega\(s\) pendente\(s\) devolvida\(s\) à carteira/i)
      ).toBeInTheDocument();
    });
  });
});
