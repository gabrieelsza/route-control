import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LiveRouteMonitorModal } from '../src/components/maps/LiveRouteMonitorModal';
import { useDriverLocationTracker } from '../src/hooks/useDriverLocationTracker';
import { DriverRoutePage } from '../src/pages/driver/DriverRoutePage';
import { authService } from '../src/services/authService';
import { resetConnectionState } from '../src/services/connectionState';
import { driverRoutesService } from '../src/services/driverRoutesService';
import { routeService } from '../src/services/routeService';
import { createTrackingWsClient } from '../src/services/trackingWsClient';

vi.mock('../src/components/maps/RoutePreviewMap', () => ({
  RoutePreviewMap: ({
    driverLocation,
    recentTrail,
  }: {
    driverLocation?: { lat: number; lng: number } | null;
    recentTrail?: Array<{ lat: number; lng: number }>;
  }) => (
    <div data-testid="mock-live-map">
      {driverLocation
        ? `GPS:${driverLocation.lat.toFixed(4)},${driverLocation.lng.toFixed(4)}|TRAIL:${recentTrail?.length ?? 0}`
        : 'SEM_GPS'}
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

vi.mock('../src/services/driverRoutesService', () => ({
  driverRoutesService: {
    listMyRoutes: vi.fn(),
    getRoute: vi.fn(),
    startRoute: vi.fn(),
    updateTrackingConsent: vi.fn(),
    postLocation: vi.fn(),
    completeStop: vi.fn(),
    failStop: vi.fn(),
    revertStop: vi.fn(),
    finishRoute: vi.fn(),
  },
}));

vi.mock('../src/services/routeService', () => ({
  routeService: {
    getRouteLive: vi.fn(),
  },
}));

class MockWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  static instances: MockWebSocket[] = [];

  public url: string;
  public readyState = MockWebSocket.CONNECTING;
  public sentMessages: string[] = [];
  public closedWith: { code?: number; reason?: string } | null = null;
  public onopen: (() => void) | null = null;
  public onmessage: ((ev: { data: string }) => void) | null = null;
  public onclose: ((ev: { code: number; reason: string }) => void) | null = null;
  public onerror: (() => void) | null = null;

  constructor(url: string) {
    this.url = url;
    MockWebSocket.instances.push(this);
  }

  send(data: string) {
    this.sentMessages.push(data);
  }

  close(code = 1000, reason = '') {
    this.readyState = MockWebSocket.CLOSED;
    this.closedWith = { code, reason };
    this.onclose?.({ code, reason });
  }

  triggerOpen() {
    this.readyState = MockWebSocket.OPEN;
    this.onopen?.();
  }

  triggerMessage(payload: unknown) {
    this.onmessage?.({ data: JSON.stringify(payload) });
  }

  triggerErrorAndClose(code = 1006) {
    this.readyState = MockWebSocket.CLOSED;
    this.onclose?.({ code, reason: 'error' });
  }
}

describe('Pacote 10 (v1.1) — WebSocket GPS, Consentimento, Cleanup e Modal Ao Vivo', () => {
  const originalWebSocket = globalThis.WebSocket;
  const originalGeolocation = navigator.geolocation;

  beforeEach(() => {
    vi.clearAllMocks();
    resetConnectionState();
    MockWebSocket.instances = [];
    (globalThis as unknown as { WebSocket: typeof MockWebSocket }).WebSocket = MockWebSocket;
  });

  afterEach(() => {
    (globalThis as unknown as { WebSocket: typeof WebSocket }).WebSocket = originalWebSocket;
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: originalGeolocation,
    });
  });

  it('RNF-002 / RN-017: useDriverLocationTracker só ativa watchPosition com IN_PROGRESS + GRANTED, usa fallback REST e executa clearWatch + close ao revogar/encerrar', async () => {
    let successCallback: ((pos: GeolocationPosition) => void) | null = null;
    const watchPosition = vi.fn((cb: (pos: GeolocationPosition) => void) => {
      successCallback = cb;
      return 42;
    });
    const clearWatch = vi.fn();

    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        watchPosition,
        clearWatch,
        getCurrentPosition: vi.fn(),
      },
    });

    vi.mocked(driverRoutesService.postLocation).mockResolvedValue({
      routeId: 'route-10',
      recordedAt: new Date().toISOString(),
    });

    // 1. Sem consentimento -> não aciona watchPosition nem abre WebSocket
    const { rerender } = renderHook(
      ({ inProgress, consent }) =>
        useDriverLocationTracker({
          routeId: 'route-10',
          isRouteInProgress: inProgress,
          consentStatus: consent,
          minIntervalMs: 0,
        }),
      {
        initialProps: { inProgress: true, consent: 'DENIED' },
      }
    );

    expect(watchPosition).not.toHaveBeenCalled();
    expect(MockWebSocket.instances).toHaveLength(0);

    // 2. Autoriza consentimento -> aciona watchPosition e abre WS
    rerender({ inProgress: true, consent: 'GRANTED' });
    expect(watchPosition).toHaveBeenCalledTimes(1);
    expect(MockWebSocket.instances).toHaveLength(1);

    // Enquanto WS ainda está CONNECTING, ping usa fallback REST
    await act(async () => {
      successCallback?.({
        coords: {
          latitude: -15.86,
          longitude: -48.03,
          accuracy: 12,
          altitude: null,
          altitudeAccuracy: null,
          heading: 90,
          speed: 8,
          toJSON: () => ({}),
        },
        timestamp: Date.now(),
        toJSON: () => ({}),
      } as GeolocationPosition);
    });

    expect(driverRoutesService.postLocation).toHaveBeenCalledWith(
      'route-10',
      expect.objectContaining({ lat: -15.86, lng: -48.03 })
    );

    // Quando WS abre, próximo ping vai via WebSocket
    act(() => {
      MockWebSocket.instances[0].triggerOpen();
      successCallback?.({
        coords: {
          latitude: -15.85,
          longitude: -48.01,
          accuracy: 10,
          altitude: null,
          altitudeAccuracy: null,
          heading: 100,
          speed: 10,
          toJSON: () => ({}),
        },
        timestamp: Date.now(),
        toJSON: () => ({}),
      } as GeolocationPosition);
    });

    expect(MockWebSocket.instances[0].sentMessages.length).toBe(1);
    expect(JSON.parse(MockWebSocket.instances[0].sentMessages[0])).toMatchObject({
      type: 'location.ping',
      routeId: 'route-10',
      lat: -15.85,
      lng: -48.01,
    });

    // 3. Ao revogar consentimento ou encerrar rota -> clearWatch + ws.close() imediatos
    rerender({ inProgress: false, consent: 'GRANTED' });
    expect(clearWatch).toHaveBeenCalledWith(42);
    expect(MockWebSocket.instances[0].readyState).toBe(MockWebSocket.CLOSED);
  });

  it('DEC-021 / TRD §5.3: trackingWsClient respeita limite máximo de 2 reconexões curtas sem loop infinito', () => {
    vi.useFakeTimers();
    const states: string[] = [];

    const client = createTrackingWsClient({
      onStateChange: (s) => states.push(s),
      maxReconnectAttempts: 2,
      reconnectDelaysMs: [100, 200],
    });

    expect(MockWebSocket.instances).toHaveLength(1);
    MockWebSocket.instances[0].triggerErrorAndClose(1006);

    vi.advanceTimersByTime(100);
    expect(MockWebSocket.instances).toHaveLength(2);
    MockWebSocket.instances[1].triggerErrorAndClose(1006);

    vi.advanceTimersByTime(200);
    expect(MockWebSocket.instances).toHaveLength(3);
    MockWebSocket.instances[2].triggerErrorAndClose(1006);

    // Após esgotar 2 reconexões, para totalmente mesmo avançando o tempo
    vi.advanceTimersByTime(10_000);
    expect(MockWebSocket.instances).toHaveLength(3);
    expect(client.getState()).toBe('disconnected');

    client.close();
    vi.useRealTimers();
  });

  it('RF-019: LiveRouteMonitorModal recebe driver.location via WS e exibe alerta de inatividade/feed', async () => {
    vi.mocked(routeService.getRouteLive).mockResolvedValue({
      route: {
        id: 'route-live-1',
        title: 'Rota Sabin Ao Vivo',
        routeDate: '2026-12-02',
        status: 'IN_PROGRESS',
        originAddress: 'Av. Recanto das Emas',
        originLat: -15.904,
        originLng: -48.0738,
        returnToBase: false,
        notes: null,
        startedAt: '2026-12-02T08:00:00.000Z',
        completedAt: null,
        driver: {
          id: 'drv-1',
          name: 'Carlos Henrique',
          vehicleInfo: 'Fiorino',
          active: true,
        },
      },
      tracking: {
        consentStatus: 'GRANTED',
        consentUpdatedAt: '2026-12-02T08:00:00.000Z',
        lastLocation: {
          lat: -15.861,
          lng: -48.034,
          accuracyMeters: 15,
          heading: null,
          speedMps: null,
          recordedAt: '2026-12-02T08:10:00.000Z',
        },
        signalState: 'STALE',
        inactiveMinutes: 6,
        isInactiveAlert: true,
        inactivityThresholdMinutes: 5,
        recentTrail: [
          {
            lat: -15.861,
            lng: -48.034,
            accuracyMeters: 15,
            heading: null,
            speedMps: null,
            recordedAt: '2026-12-02T08:10:00.000Z',
          },
        ],
      },
      progress: { total: 4, completed: 1, pending: 3, failed: 0, completionRate: 25 },
      stops: [],
      feed: [
        {
          id: 'ev-1',
          kind: 'INACTIVITY_ALERT',
          severity: 'warning',
          title: 'Inatividade detectada (6 min sem atualização)',
          detail: 'Sem ping GPS nem atualização de parada.',
          timestamp: '2026-12-02T08:16:00.000Z',
        },
      ],
    });

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <LiveRouteMonitorModal routeId="route-live-1" onClose={() => {}} />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Rota Sabin Ao Vivo')).toBeInTheDocument();
    });

    expect(screen.getByText(/ALERTA DE INATIVIDADE/i)).toBeInTheDocument();
    expect(await screen.findByTestId('mock-live-map')).toHaveTextContent('GPS:-15.8610,-48.0340');

    // Simula frame WS em tempo real atualizando posição do motorista
    act(() => {
      MockWebSocket.instances[0].triggerOpen();
      MockWebSocket.instances[0].triggerMessage({
        type: 'driver.location',
        routeId: 'route-live-1',
        driverId: 'drv-1',
        lat: -15.8333,
        lng: -47.9555,
        accuracyMeters: 8,
        heading: 45,
        speedMps: 12,
        recordedAt: '2026-12-02T08:17:00.000Z',
      });
    });

    await waitFor(() => {
      expect(screen.getByTestId('mock-live-map')).toHaveTextContent('GPS:-15.8333,-47.9555|TRAIL:2');
      expect(screen.getByText('GPS ONLINE')).toBeInTheDocument();
    });
  });

  it('RF-013 / RN-017: tela do motorista permite iniciar rota sem compartilhar GPS (DENIED) e ativar depois', async () => {
    vi.mocked(authService.me).mockResolvedValue({
      user: {
        id: 'drv-1',
        name: 'Carlos',
        email: 'carlos@piloto.local',
        role: 'DRIVER',
        tenantId: 't-1',
        tenantName: 'Messias Entregas',
      },
      tenant: null,
    });

    const publishedRoute = {
      route: {
        id: 'route-pub-1',
        title: 'Turno Tarde',
        routeDate: '2026-12-02',
        status: 'PUBLISHED',
        originAddress: 'Av. Recanto das Emas',
        originLat: -15.9,
        originLng: -48.07,
        returnToBase: false,
        notes: null,
        trackingConsentStatus: 'NOT_ASKED',
        estimatedDistanceMeters: 5000,
        estimatedDurationSeconds: 900,
        publishedAt: '2026-12-02T12:00:00.000Z',
        startedAt: null,
        completedAt: null,
        counts: { total: 1, completed: 0, pending: 1, failed: 0 },
      },
      stops: [],
      allStopsResolved: false,
    };

    vi.mocked(driverRoutesService.getRoute).mockResolvedValue(publishedRoute);
    vi.mocked(driverRoutesService.startRoute).mockResolvedValue({
      ...publishedRoute,
      route: {
        ...publishedRoute.route,
        status: 'IN_PROGRESS',
        startedAt: '2026-12-02T13:00:00.000Z',
        trackingConsentStatus: 'DENIED',
      },
    });

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/app/rotas/route-pub-1']}>
          <Routes>
            <Route path="/app/rotas/:id" element={<DriverRoutePage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/Compartilhar minha localização GPS/i)).toBeInTheDocument();
    });

    // Desmarca consentimento explicitamente antes de iniciar
    const checkbox = screen.getByRole('checkbox');
    fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole('button', { name: /INICIAR ROTA/i }));

    await waitFor(() => {
      expect(driverRoutesService.startRoute).toHaveBeenCalledWith('route-pub-1', {
        trackingConsent: 'DENIED',
      });
    });

    expect(await screen.findByText('LOCALIZAÇÃO GPS DESATIVADA')).toBeInTheDocument();
  });
});
