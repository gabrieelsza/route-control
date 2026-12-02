import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LoginPage } from '../src/pages/LoginPage';
import { DriverRoutePage } from '../src/pages/driver/DriverRoutePage';
import { authService } from '../src/services/authService';
import { driverRoutesService } from '../src/services/driverRoutesService';
import type { DriverRouteDetailResponse } from '../src/types/api';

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

const frontendSourceModules = import.meta.glob('../src/**/*.{ts,tsx}', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const sampleDriverRoute: DriverRouteDetailResponse = {
  route: {
    id: 'route-rnf-1',
    title: 'Turno Manhã — Validação Mobile',
    routeDate: '2026-11-30',
    status: 'IN_PROGRESS',
    originAddress: 'Av. Paulista, 1000 - São Paulo - SP',
    originLat: -23.5614,
    originLng: -46.6559,
    returnToBase: false,
    estimatedDistanceMeters: 8500,
    estimatedDurationSeconds: 1400,
    publishedAt: '2026-11-30T08:00:00.000Z',
    startedAt: '2026-11-30T08:15:00.000Z',
    completedAt: null,
    counts: { total: 1, completed: 0, pending: 1, failed: 0 },
  },
  stops: [
    {
      id: 'stop-1',
      routeId: 'route-rnf-1',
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
        recipientName: 'Padaria Central',
        recipientPhone: '11999990000',
        addressText: 'Rua Augusta, 500 - São Paulo - SP',
        lat: -23.553,
        lng: -46.658,
        orderCode: 'PED-800',
        notes: 'Entregar na lateral',
        status: 'IN_ROUTE',
      },
    },
  ],
  allStopsResolved: false,
};

describe('Pacote 8 — Conformidade RNF-002 (Privacidade) e RNF-005 (Design System & Mobile-First)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(authService.me).mockResolvedValue({
      user: {
        id: 'drv-1',
        name: 'Carlos Henrique',
        email: 'carlos@piloto.local',
        role: 'DRIVER',
        tenantId: 't-1',
        tenantName: 'Messias Entregas (Piloto)',
      },
      tenant: {
        id: 't-1',
        name: 'Messias Entregas (Piloto)',
        document: null,
        status: 'ACTIVE',
        defaultOriginAddress: 'Av. Paulista, 1000',
        defaultOriginLat: -23.5614,
        defaultOriginLng: -46.6559,
      },
    });
    vi.mocked(driverRoutesService.getRoute).mockResolvedValue(sampleDriverRoute);
  });

  it('RNF-002 / RN-017 (v1.1): navigator.geolocation está isolado exclusivamente em hooks/useDriverLocationTracker.ts', () => {
    const entries = Object.entries(frontendSourceModules);
    expect(entries.length).toBeGreaterThan(10);

    const filesUsingGeolocation: string[] = [];
    for (const [filePath, content] of entries) {
      if (/navigator\.geolocation|watchPosition|getCurrentPosition/.test(content)) {
        filesUsingGeolocation.push(filePath);
      }
    }

    expect(filesUsingGeolocation).toHaveLength(1);
    expect(filesUsingGeolocation[0]).toMatch(/hooks\/useDriverLocationTracker\.ts$/);
  });

  it('RNF-005: tela de Login usa tema Dark, inputs 50px/4px sem credenciais hardcoded e sem zoom iOS', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </QueryClientProvider>
    );

    const darkWrapper = container.querySelector('[data-theme="dark"]');
    expect(darkWrapper).not.toBeNull();

    const emailInput = screen.getByLabelText(/E-MAIL DE ACESSO/i);
    expect(emailInput.className).toContain('h-[50px]');
    expect(emailInput.className).toContain('rounded-[4px]');
    expect(emailInput.className).toContain('text-base');

    // Hardening: nenhuma senha de demonstração exposta no DOM
    expect(container.textContent).not.toContain('Admin@123');
    expect(container.textContent).not.toContain('Messias@123');
    expect(container.textContent).not.toContain('Driver@123');
  });

  it('RNF-005: interface do Motorista usa tema Cream e alvos táteis de 50px nas ações principais e navegação', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/app/rotas/route-rnf-1']}>
          <Routes>
            <Route path="/app/rotas/:id" element={<DriverRoutePage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Padaria Central')).toBeInTheDocument();
    });

    const creamWrapper = container.querySelector('[data-theme="cream"]');
    expect(creamWrapper).not.toBeNull();

    const navLink = screen.getByRole('link', { name: /^NAVEGAR$/i });
    expect(navLink.className).toContain('h-[50px]');
    expect(navLink.className).toContain('rounded-[4px]');

    const copyBtn = screen.getByRole('button', { name: /^COPIAR$/i });
    expect(copyBtn.className).toContain('h-[50px]');

    const completeBtn = screen.getByRole('button', { name: /ENTREGUE/i });
    expect(completeBtn.className).toContain('h-[50px]');
    expect(completeBtn.className).toContain('rounded-[4px]');
    expect(completeBtn.className).not.toContain('rounded-full');

    const failBtn = screen.getByRole('button', { name: /NÃO REALIZADA/i });
    expect(failBtn.className).toContain('h-[50px]');
  });
});
