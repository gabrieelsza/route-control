import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DeliveriesPage } from '../src/pages/manager/DeliveriesPage';
import { DeliveryImportPage } from '../src/pages/manager/DeliveryImportPage';
import { authService } from '../src/services/authService';
import { deliveryService } from '../src/services/deliveryService';

vi.mock('../src/services/authService', () => ({
  authService: {
    me: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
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

function renderPage(ui: React.ReactElement, route = '/app/entregas') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe('Pacote 3 — Entregas e Importação com Pré-Validação', () => {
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
        defaultOriginAddress: 'Av. Paulista, 1000',
        defaultOriginLat: -23.56,
        defaultOriginLng: -46.65,
      },
    });
  });

  it('RF-005 / RF-007: exibe entregas com contadores, oculta edição em concluídas e oferece reagendamento em falhas', async () => {
    vi.mocked(deliveryService.listDeliveries).mockResolvedValue({
      total: 2,
      counts: {
        all: 2,
        PENDING: 0,
        IN_ROUTE: 0,
        COMPLETED: 1,
        FAILED: 1,
        CANCELLED: 0,
      },
      items: [
        {
          id: 'del-completed',
          tenantId: 'tenant-1',
          recipientName: 'Café Concluído',
          recipientPhone: null,
          addressText: 'Rua dos Pinheiros, 620',
          lat: -23.56,
          lng: -46.68,
          geocoded: true,
          orderCode: 'PED-01',
          notes: null,
          status: 'COMPLETED',
          currentRouteId: null,
          currentRoute: null,
          attemptsCount: 1,
          lastAttempt: {
            stopId: 'stop-1',
            status: 'COMPLETED',
            failureReason: null,
            executionNotes: null,
            receiverName: 'Juliana',
            executedAt: '2026-11-29T15:00:00.000Z',
            routeId: 'r-1',
            routeTitle: 'Rota Pinheiros',
            routeDate: '2026-11-29',
            driverName: 'João',
          },
          canBeScheduled: false,
          createdAt: '2026-11-29T10:00:00.000Z',
          updatedAt: '2026-11-29T15:00:00.000Z',
        },
        {
          id: 'del-failed',
          tenantId: 'tenant-1',
          recipientName: 'Restaurante Falha',
          recipientPhone: '11999990000',
          addressText: 'Rua Fradique Coutinho, 980',
          lat: -23.55,
          lng: -46.69,
          geocoded: true,
          orderCode: 'PED-02',
          notes: null,
          status: 'FAILED',
          currentRouteId: null,
          currentRoute: null,
          attemptsCount: 1,
          lastAttempt: {
            stopId: 'stop-2',
            status: 'FAILED',
            failureReason: 'ESTABLISHMENT_CLOSED',
            executionNotes: 'Porta fechada',
            receiverName: null,
            executedAt: '2026-11-29T16:00:00.000Z',
            routeId: 'r-1',
            routeTitle: 'Rota Pinheiros',
            routeDate: '2026-11-29',
            driverName: 'João',
          },
          canBeScheduled: true,
          createdAt: '2026-11-29T10:00:00.000Z',
          updatedAt: '2026-11-29T16:00:00.000Z',
        },
      ],
    });

    renderPage(<DeliveriesPage />);

    await waitFor(() => {
      expect(screen.getByText('Café Concluído')).toBeInTheDocument();
      expect(screen.getByText('Restaurante Falha')).toBeInTheDocument();
    });

    expect(screen.getByText('Estabelecimento fechado')).toBeInTheDocument();
    // Apenas 1 botão "Editar" (somente para a entrega FAILED; a COMPLETED fica travada)
    expect(screen.getAllByRole('button', { name: /Editar/i })).toHaveLength(1);
    expect(screen.getByRole('button', { name: /Reagendar/i })).toBeInTheDocument();
  });

  it('RF-006 / RN-005: exibe pré-validação detalhada e confirma somente as linhas válidas', async () => {
    vi.mocked(deliveryService.validateImport).mockResolvedValue({
      fileName: 'entregas.csv',
      summary: { total: 2, valid: 1, invalid: 1 },
      rows: [
        {
          rowNumber: 2,
          valid: true,
          errors: [],
          data: {
            recipientName: 'Padaria Central',
            addressText: 'Rua Augusta, 1500 - São Paulo',
            recipientPhone: '11999991111',
            orderCode: 'PED-10',
            notes: null,
          },
          geocode: {
            formattedAddress: 'Rua Augusta, 1500 - São Paulo',
            lat: -23.56,
            lng: -46.66,
            provider: 'MOCK',
            fromCache: false,
          },
        },
        {
          rowNumber: 3,
          valid: false,
          errors: ['Endereço não localizado na geocodificação.'],
          data: {
            recipientName: 'Cliente Inválido',
            addressText: 'Endereco Invalido XXX',
            recipientPhone: null,
            orderCode: 'PED-11',
            notes: null,
          },
          geocode: null,
        },
      ],
    });

    vi.mocked(deliveryService.confirmImport).mockResolvedValue({
      createdCount: 1,
      items: [],
    });

    renderPage(<DeliveryImportPage />, '/app/entregas/importar');

    const input = document.getElementById('import-file-input') as HTMLInputElement;
    const csvFile = new File(['endereco,destinatario\nRua A,Cliente'], 'entregas.csv', {
      type: 'text/csv',
    });
    fireEvent.change(input, { target: { files: [csvFile] } });

    fireEvent.click(screen.getByRole('button', { name: /Pré-Validar Planilha/i }));

    await waitFor(() => {
      expect(screen.getByText('Padaria Central')).toBeInTheDocument();
      expect(screen.getByText(/Endereço não localizado na geocodificação/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Confirmar Importação \(1\)/i }));

    await waitFor(() => {
      expect(deliveryService.confirmImport).toHaveBeenCalledWith([
        {
          rowNumber: 2,
          recipientName: 'Padaria Central',
          addressText: 'Rua Augusta, 1500 - São Paulo',
          recipientPhone: '11999991111',
          orderCode: 'PED-10',
          isStandard: false,
          productNotes: null,
          notes: null,
        },
      ]);
      expect(screen.getByText(/1 entrega\(s\) importada\(s\)/i)).toBeInTheDocument();
    });
  });
});
