import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DashboardPage } from '../src/pages/manager/DashboardPage';
import { HistoryPage } from '../src/pages/manager/HistoryPage';
import { authService } from '../src/services/authService';
import { companyService } from '../src/services/companyService';
import { dashboardService } from '../src/services/dashboardService';
import type {
  DashboardTodayResponse,
  HistoryRouteDetailResponse,
  HistoryRoutesResponse,
} from '../src/types/api';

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
    listHistoryRoutes: vi.fn(),
    getHistoryRouteDetail: vi.fn(),
  },
}));

function renderManagerRoute(initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/app" element={<DashboardPage />} />
          <Route path="/app/historico" element={<HistoryPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

const sampleDashboard: DashboardTodayResponse = {
  date: '2026-11-30',
  totals: {
    routesCount: 1,
    publishedRoutesCount: 0,
    inProgressRoutesCount: 1,
    completedRoutesCount: 0,
    draftRoutesCount: 1,
    totalDeliveries: 3,
    completed: 1,
    pending: 1,
    failed: 1,
    completionRate: 33,
  },
  byDriver: [
    {
      driverId: 'drv-1',
      driverName: 'Carlos Henrique',
      vehicleInfo: 'Fiorino',
      driverActive: true,
      routesCount: 1,
      activeRoutesCount: 1,
      total: 3,
      completed: 1,
      pending: 1,
      failed: 1,
      completionRate: 33,
      routes: [
        {
          id: 'route-1',
          title: 'Turno Manhã — Centro',
          status: 'IN_PROGRESS',
          startedAt: '2026-11-30T08:30:00.000Z',
          completedAt: null,
          counts: { total: 3, completed: 1, pending: 1, failed: 1, completionRate: 33 },
        },
      ],
    },
  ],
  activeRoutes: [
    {
      id: 'route-1',
      title: 'Turno Manhã — Centro',
      routeDate: '2026-11-30',
      status: 'IN_PROGRESS',
      originAddress: 'Av. Paulista, 1000',
      returnToBase: false,
      estimatedDistanceMeters: 8500,
      estimatedDurationSeconds: 1800,
      publishedAt: '2026-11-30T08:00:00.000Z',
      startedAt: '2026-11-30T08:30:00.000Z',
      completedAt: null,
      driver: { id: 'drv-1', name: 'Carlos Henrique', vehicleInfo: 'Fiorino', active: true },
      counts: { total: 3, completed: 1, pending: 1, failed: 1, completionRate: 33 },
      stops: [
        {
          id: 'stop-1',
          sequenceOrder: 1,
          status: 'COMPLETED',
          executedAt: '2026-11-30T09:10:00.000Z',
          receiverName: 'Dona Maria',
          failureReason: null,
          executionNotes: null,
          completedByDriverId: 'drv-1',
          completedByDriverName: 'Carlos Henrique',
          delivery: {
            id: 'del-1',
            recipientName: 'Padaria Sol',
            recipientPhone: null,
            addressText: 'Rua Augusta, 100',
            orderCode: 'PED-701',
            notes: null,
            status: 'COMPLETED',
            canBeScheduled: false,
          },
        },
        {
          id: 'stop-2',
          sequenceOrder: 2,
          status: 'FAILED',
          executedAt: '2026-11-30T09:30:00.000Z',
          receiverName: null,
          failureReason: 'RECIPIENT_ABSENT',
          executionNotes: 'Sem atendimento',
          completedByDriverId: null,
          completedByDriverName: null,
          delivery: {
            id: 'del-2',
            recipientName: 'Farmácia Estrela',
            recipientPhone: null,
            addressText: 'Alameda Santos, 300',
            orderCode: 'PED-702',
            notes: null,
            status: 'FAILED',
            canBeScheduled: true,
          },
        },
      ],
    },
  ],
};

const sampleHistoryList: HistoryRoutesResponse = {
  items: [
    {
      id: 'hist-1',
      title: 'Rota Encerrada Sábado',
      routeDate: '2026-11-28',
      status: 'COMPLETED',
      originAddress: 'Av. Paulista, 1000',
      returnToBase: false,
      estimatedDistanceMeters: 12000,
      estimatedDurationSeconds: 2400,
      startedAt: '2026-11-28T09:00:00.000Z',
      completedAt: '2026-11-28T12:15:00.000Z',
      driver: { id: 'drv-2', name: 'João Antigo', vehicleInfo: 'Moto', active: false },
      counts: { total: 2, completed: 1, pending: 0, failed: 1, completionRate: 50 },
      reschedulableFailedCount: 1,
    },
  ],
  drivers: [
    { id: 'drv-1', name: 'Carlos Henrique', vehicleInfo: 'Fiorino', active: true },
    { id: 'drv-2', name: 'João Antigo', vehicleInfo: 'Moto', active: false },
  ],
};

const sampleHistoryDetail: HistoryRouteDetailResponse = {
  route: {
    ...sampleHistoryList.items[0],
    publishedAt: '2026-11-28T08:00:00.000Z',
  },
  stops: [
    {
      id: 'hstop-1',
      sequenceOrder: 1,
      status: 'COMPLETED',
      executedAt: '2026-11-28T10:15:00.000Z',
      receiverName: 'Portaria',
      failureReason: null,
      executionNotes: null,
      completedByDriverId: 'drv-2',
      completedByDriverName: 'João Antigo',
      delivery: {
        id: 'hdel-1',
        recipientName: 'Cliente Histórico Concluído',
        recipientPhone: null,
        addressText: 'Av. Rebouças, 900',
        orderCode: 'PED-601',
        notes: null,
        status: 'COMPLETED',
        canBeScheduled: false,
      },
    },
    {
      id: 'hstop-2',
      sequenceOrder: 2,
      status: 'FAILED',
      executedAt: '2026-11-28T11:20:00.000Z',
      receiverName: null,
      failureReason: 'ESTABLISHMENT_CLOSED',
      executionNotes: 'Fechado no sábado',
      completedByDriverId: null,
      completedByDriverName: null,
      delivery: {
        id: 'hdel-2',
        recipientName: 'Cliente Histórico Falha',
        recipientPhone: null,
        addressText: 'Rua Haddock Lobo, 400',
        orderCode: 'PED-602',
        notes: null,
        status: 'FAILED',
        canBeScheduled: true,
      },
    },
  ],
  logs: [
    {
      id: 'log-1',
      deliveryId: 'hdel-1',
      recipientName: 'Cliente Histórico Concluído',
      orderCode: 'PED-601',
      changedByUserId: 'drv-2',
      changedByName: 'João Antigo',
      changedByRole: 'DRIVER',
      previousStatus: 'PENDING',
      newStatus: 'COMPLETED',
      reason: null,
      notes: 'Entregue na portaria',
      createdAt: '2026-11-28T10:15:00.000Z',
    },
  ],
};

describe('Pacote 7 — Painel do Dia (RF-017) e Histórico Operacional (RF-018)', () => {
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
      tenant: null,
    });
    vi.mocked(companyService.getCompanySummary).mockResolvedValue({
      id: 'tenant-1',
      name: 'Messias Entregas',
      document: null,
      status: 'ACTIVE',
      defaultOriginAddress: 'Av. Paulista, 1000',
      defaultOriginLat: -23.56,
      defaultOriginLng: -46.65,
      stats: {
        managersCount: 1,
        driversCount: 2,
        pendingDeliveriesCount: 4,
        activeRoutesCount: 1,
      },
    });
  });

  it('RF-017: exibe painel consolidado por motorista com drill-down de paradas e link de reagendamento', async () => {
    vi.mocked(dashboardService.getToday).mockResolvedValue(sampleDashboard);

    renderManagerRoute('/app');

    expect(await screen.findByText('Carlos Henrique')).toBeInTheDocument();
    expect(screen.getByText(/^AO VIVO$/i)).toBeInTheDocument();
    expect(screen.getByText('MOTORISTA')).toBeInTheDocument();
    expect(screen.getByText('COM FALHA')).toBeInTheDocument();

    // Expande motorista e abre drill-down de paradas
    fireEvent.click(screen.getByRole('button', { name: /inspecionar/i }));
    fireEvent.click(await screen.findByRole('button', { name: /^paradas$/i }));

    expect(await screen.findByText('Padaria Sol')).toBeInTheDocument();
    expect(screen.getByText(/dona maria/i)).toBeInTheDocument();
    expect(screen.getByText('Farmácia Estrela')).toBeInTheDocument();
    expect(screen.getByText(/destinatário ausente/i)).toBeInTheDocument();

    const rescheduleLink = screen.getByRole('link', { name: /reagendar em nova rota/i });
    expect(rescheduleLink).toHaveAttribute('href', '/app/rotas/nova?preselectDelivery=del-2');
  });

  it('RF-018: filtra histórico por motorista (incluindo inativo), abre detalhamento, logs e reagendamento de FAILED', async () => {
    vi.mocked(dashboardService.listHistoryRoutes).mockResolvedValue(sampleHistoryList);
    vi.mocked(dashboardService.getHistoryRouteDetail).mockResolvedValue(sampleHistoryDetail);

    renderManagerRoute('/app/historico');

    expect(await screen.findByText('Rota Encerrada Sábado')).toBeInTheDocument();
    expect(screen.getByText(/1 falha\(s\) para reagendar/i)).toBeInTheDocument();

    // Aplica filtro de motorista inativo
    fireEvent.change(screen.getByLabelText(/motorista/i), { target: { value: 'drv-2' } });
    await waitFor(() => {
      expect(dashboardService.listHistoryRoutes).toHaveBeenCalledWith({
        dateFrom: undefined,
        dateTo: undefined,
        driverId: 'drv-2',
      });
    });

    // Abre detalhamento da rota encerrada
    fireEvent.click(await screen.findByRole('button', { name: /detalhes/i }));

    expect(await screen.findByText('Cliente Histórico Concluído')).toBeInTheDocument();
    expect(screen.getByText('Cliente Histórico Falha')).toBeInTheDocument();
    expect(screen.getByText(/estabelecimento fechado/i)).toBeInTheDocument();
    expect(screen.getByText(/registro de alterações \(1\)/i)).toBeInTheDocument();

    const rescheduleLink = screen.getByRole('link', { name: /reagendar em nova rota/i });
    expect(rescheduleLink).toHaveAttribute('href', '/app/rotas/nova?preselectDelivery=hdel-2');
  });
});
