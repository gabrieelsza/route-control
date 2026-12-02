import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DriverHomePage } from '../src/pages/driver/DriverHomePage';
import { DriverRoutePage } from '../src/pages/driver/DriverRoutePage';
import { authService } from '../src/services/authService';
import { driverRoutesService } from '../src/services/driverRoutesService';
import type { DriverRouteDetailResponse, DriverRouteSummary } from '../src/types/api';

vi.mock('../src/services/authService', () => ({
  authService: {
    me: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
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

function renderDriverApp(initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/app" element={<DriverHomePage />} />
          <Route path="/app/rotas/:id" element={<DriverRoutePage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

const sampleSummaryList: DriverRouteSummary[] = [
  {
    id: 'route-1',
    title: 'Turno Manhã — Centro',
    routeDate: '2026-11-30',
    status: 'PUBLISHED',
    originAddress: 'Av. Paulista, 1000 - São Paulo',
    returnToBase: false,
    estimatedDistanceMeters: 8200,
    estimatedDurationSeconds: 1500,
    publishedAt: '2026-11-30T08:00:00.000Z',
    startedAt: null,
    counts: { total: 2, completed: 0, failed: 0, pending: 2 },
  },
  {
    id: 'route-2',
    title: 'Turno Tarde — Zona Sul',
    routeDate: '2026-11-30',
    status: 'IN_PROGRESS',
    originAddress: 'Av. Paulista, 1000 - São Paulo',
    returnToBase: true,
    estimatedDistanceMeters: 12400,
    estimatedDurationSeconds: 2400,
    publishedAt: '2026-11-30T11:30:00.000Z',
    startedAt: '2026-11-30T13:15:00.000Z',
    counts: { total: 3, completed: 1, failed: 0, pending: 2 },
  },
];

function makeRouteDetail(status: 'PUBLISHED' | 'IN_PROGRESS' | 'COMPLETED', stopCount = 2): DriverRouteDetailResponse {
  const stops = Array.from({ length: stopCount }, (_, idx) => ({
    id: `stop-${idx + 1}`,
    routeId: 'route-1',
    deliveryId: `del-${idx + 1}`,
    sequenceOrder: idx + 1,
    status: 'PENDING' as const,
    completedByDriverId: null,
    completedByDriverName: null,
    executedAt: null,
    receiverName: null,
    failureReason: null,
    executionNotes: null,
    delivery: {
      id: `del-${idx + 1}`,
      recipientName: `Cliente ${idx + 1}`,
      recipientPhone: '(11) 99999-0000',
      addressText: `Rua Entrega, ${idx + 1}00 - São Paulo - SP`,
      lat: -23.55,
      lng: -46.65,
      orderCode: `PED-${idx + 1}`,
      notes: idx === 0 ? 'Tocar interfone 12' : null,
      status: 'IN_ROUTE' as const,
    },
  }));

  return {
    route: {
      ...sampleSummaryList[0],
      status,
      startedAt: status === 'PUBLISHED' ? null : '2026-11-30T08:30:00.000Z',
      completedAt: status === 'COMPLETED' ? '2026-11-30T11:45:00.000Z' : null,
      counts: {
        total: stops.length,
        completed: 0,
        failed: 0,
        pending: stops.length,
      },
    },
    stops,
    allStopsResolved: false,
  };
}

describe('Pacote 6 — Interface Mobile Cream do Motorista (RF-012..RF-016, RNF-005)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(authService.me).mockResolvedValue({
      user: {
        id: 'driver-1',
        name: 'Carlos Henrique',
        email: 'carlos@piloto.local',
        role: 'DRIVER',
        tenantId: 'tenant-1',
        tenantName: 'Messias Entregas',
      },
      tenant: null,
    });
  });

  it('lista múltiplas rotas no mesmo dia no tema Cream com links para abrir/continuar (RF-012, RN-010, RNF-005)', async () => {
    vi.mocked(driverRoutesService.listMyRoutes).mockResolvedValue({ items: sampleSummaryList });

    const { container } = renderDriverApp('/app');

    expect(await screen.findByText('Turno Manhã — Centro')).toBeInTheDocument();
    expect(screen.getByText('Turno Tarde — Zona Sul')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /abrir rota/i })).toHaveAttribute('href', '/app/rotas/route-1');
    expect(screen.getByRole('link', { name: /continuar rota/i })).toHaveAttribute('href', '/app/rotas/route-2');
    expect(container.querySelector('[data-theme="cream"]')).toBeInTheDocument();
  });

  it('permite iniciar rota liberada e exibe fatiamento automático em 2 trechos para 11 paradas no Google Maps (RF-013)', async () => {
    const published11 = makeRouteDetail('PUBLISHED', 11);
    const started11 = makeRouteDetail('IN_PROGRESS', 11);

    vi.mocked(driverRoutesService.getRoute).mockResolvedValue(published11);
    vi.mocked(driverRoutesService.startRoute).mockResolvedValue(started11);

    renderDriverApp('/app/rotas/route-1');

    expect(await screen.findByText('Trecho 1: Paradas 1–9')).toBeInTheDocument();
    expect(screen.getByText('Trecho 2: Paradas 10–11')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /iniciar rota/i }));

    await waitFor(() => {
      expect(driverRoutesService.startRoute).toHaveBeenCalledWith('route-1', {
        trackingConsent: 'GRANTED',
      });
    });
    expect(await screen.findByText(/rota iniciada/i)).toBeInTheDocument();
  });

  it('permite confirmar parada fora de ordem, valida motivo Outro obrigatório e permite encerrar rota (RF-014..RF-016, RN-012..RN-016)', async () => {
    const inProgress = makeRouteDetail('IN_PROGRESS', 2);
    const afterCompleteStop2: DriverRouteDetailResponse = {
      ...inProgress,
      route: {
        ...inProgress.route,
        counts: { total: 2, completed: 1, failed: 0, pending: 1 },
      },
      stops: [
        inProgress.stops[0],
        {
          ...inProgress.stops[1],
          status: 'COMPLETED',
          executedAt: '2026-11-30T09:10:00.000Z',
          receiverName: 'Recepção',
        },
      ],
      allStopsResolved: false,
    };

    const afterFailStop1: DriverRouteDetailResponse = {
      ...afterCompleteStop2,
      route: {
        ...afterCompleteStop2.route,
        counts: { total: 2, completed: 1, failed: 1, pending: 0 },
      },
      stops: [
        {
          ...inProgress.stops[0],
          status: 'FAILED',
          executedAt: '2026-11-30T09:20:00.000Z',
          failureReason: 'OTHER',
          executionNotes: 'Portão trancado sem interfone',
        },
        afterCompleteStop2.stops[1],
      ],
      allStopsResolved: true,
    };

    vi.mocked(driverRoutesService.getRoute).mockResolvedValue(inProgress);
    vi.mocked(driverRoutesService.completeStop).mockResolvedValue(afterCompleteStop2);
    vi.mocked(driverRoutesService.failStop).mockResolvedValue(afterFailStop1);
    vi.mocked(driverRoutesService.finishRoute).mockResolvedValue({
      ...afterFailStop1,
      route: {
        ...afterFailStop1.route,
        status: 'COMPLETED',
        completedAt: '2026-11-30T09:25:00.000Z',
      },
      summary: { total: 2, completed: 1, failed: 1 },
    });

    renderDriverApp('/app/rotas/route-1');

    // Confirma parada #2 antes da #1 (RN-012)
    const stop2Item = await screen.findByTestId('driver-stop-2');
    const completeBtns = stop2Item.querySelectorAll('button');
    const entregueBtn = Array.from(completeBtns).find((b) => /entregue/i.test(b.textContent ?? ''))!;
    fireEvent.click(entregueBtn);

    fireEvent.click(await screen.findByRole('button', { name: /confirmar entrega agora/i }));

    await waitFor(() => {
      expect(driverRoutesService.completeStop).toHaveBeenCalledWith('route-1', 'stop-2', {
        receiverName: null,
        executionNotes: null,
      });
    });

    // Abre ocorrência na parada #1 e testa validação de OTHER sem observação (RN-014)
    const stop1Item = screen.getByTestId('driver-stop-1');
    const failBtn = Array.from(stop1Item.querySelectorAll('button')).find((b) =>
      /não realizada/i.test(b.textContent ?? '')
    )!;
    fireEvent.click(failBtn);

    fireEvent.click(await screen.findByRole('radio', { name: /outro/i }));
    fireEvent.click(screen.getByRole('button', { name: /registrar não realizada/i }));

    expect(await screen.findByText(/informe uma observação com pelo menos 3 caracteres/i)).toBeInTheDocument();
    expect(driverRoutesService.failStop).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/observação/i), {
      target: { value: 'Portão trancado sem interfone' },
    });
    fireEvent.click(screen.getByRole('button', { name: /registrar não realizada/i }));

    await waitFor(() => {
      expect(driverRoutesService.failStop).toHaveBeenCalledWith('route-1', 'stop-1', {
        failureReason: 'OTHER',
        executionNotes: 'Portão trancado sem interfone',
      });
    });

    // Com todas as paradas resolvidas, botão ENCERRAR ROTA aparece e encerra a rota (RN-016)
    const finishBtn = await screen.findByRole('button', { name: /encerrar rota/i });
    fireEvent.click(finishBtn);

    await waitFor(() => {
      expect(driverRoutesService.finishRoute).toHaveBeenCalledWith('route-1');
    });

    expect(await screen.findByText(/rota concluída • somente leitura/i)).toBeInTheDocument();
  });
});
