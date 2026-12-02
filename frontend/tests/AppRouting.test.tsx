import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../src/App';
import { ApiClientError } from '../src/services/apiClient';
import { authService } from '../src/services/authService';
import { companyService } from '../src/services/companyService';
import { dashboardService } from '../src/services/dashboardService';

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

vi.mock('../src/services/dashboardService', () => ({
  dashboardService: {
    getToday: vi.fn(),
    listHistoryRoutes: vi.fn(),
    getHistoryRouteDetail: vi.fn(),
  },
}));

function renderWithRoute(initialRoute: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialRoute]}>
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('Hardening de Rotas e Workspaces — Pacote 2', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('redireciona tentativa de acesso direto a /admin sem sessão para /login sem expor dados administrativos', async () => {
    vi.mocked(authService.me).mockRejectedValueOnce(
      new ApiClientError(401, 'UNAUTHORIZED', 'Sessão não autenticada.')
    );

    renderWithRoute('/admin');

    await waitFor(() => {
      expect(screen.getByText('CONTROLE DE ROTAS')).toBeInTheDocument();
    });
    expect(screen.queryByText(/EMPRESAS CLIENTES/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Admin@123/i)).not.toBeInTheDocument();
  });

  it('redireciona gestor que tentar acessar /admin pela URL para o workspace neutro /app sem carregar painel administrativo', async () => {
    vi.mocked(authService.me).mockResolvedValueOnce({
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
        defaultOriginAddress: 'Rua Base, 100',
        defaultOriginLat: null,
        defaultOriginLng: null,
      },
    });

    vi.mocked(companyService.getCompanySummary).mockResolvedValueOnce({
      id: 'tenant-1',
      name: 'Messias Entregas',
      document: null,
      status: 'ACTIVE',
      defaultOriginAddress: 'Rua Base, 100',
      defaultOriginLat: null,
      defaultOriginLng: null,
      stats: {
        managersCount: 1,
        driversCount: 2,
        pendingDeliveriesCount: 5,
        activeRoutesCount: 1,
      },
    });

    vi.mocked(dashboardService.getToday).mockResolvedValueOnce({
      date: '2026-11-30',
      totals: {
        routesCount: 0,
        publishedRoutesCount: 0,
        inProgressRoutesCount: 0,
        completedRoutesCount: 0,
        draftRoutesCount: 0,
        totalDeliveries: 0,
        completed: 0,
        pending: 0,
        failed: 0,
        completionRate: 0,
      },
      byDriver: [],
      activeRoutes: [],
    });

    renderWithRoute('/admin');

    await waitFor(() => {
      expect(screen.getByText('Planejar Rotas')).toBeInTheDocument();
    });
    expect(screen.queryByText(/EMPRESAS CLIENTES/i)).not.toBeInTheDocument();
  });
});
