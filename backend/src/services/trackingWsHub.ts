import { randomUUID } from 'node:crypto';
import type { TrackingConsentStatus, TrackingSignalState } from '../schemas/trackingSchema.js';
import type { UserRole } from '../types/auth.js';

export interface DriverLocationWsFrame {
  type: 'driver.location';
  routeId: string;
  driverId: string;
  lat: number;
  lng: number;
  accuracyMeters: number | null;
  heading: number | null;
  speedMps: number | null;
  recordedAt: string;
}

export interface DriverTrackingStatusWsFrame {
  type: 'driver.tracking_status';
  routeId: string;
  driverId: string;
  consentStatus: TrackingConsentStatus | string;
  signalState: TrackingSignalState;
  timestamp: string;
}

export interface TrackingWsClient {
  id: string;
  tenantId: string;
  userId: string;
  role: UserRole;
  subscribedRouteIds: Set<string>;
  sendJson: (frame: unknown) => void;
  close: (code?: number, reason?: string) => void;
}

class TrackingWsHub {
  private readonly clients = new Map<string, TrackingWsClient>();

  register(client: Omit<TrackingWsClient, 'id' | 'subscribedRouteIds'>): TrackingWsClient {
    const entry: TrackingWsClient = {
      ...client,
      id: randomUUID(),
      subscribedRouteIds: new Set<string>(),
    };
    this.clients.set(entry.id, entry);
    return entry;
  }

  unregister(clientId: string): void {
    this.clients.delete(clientId);
  }

  subscribeRoute(clientId: string, routeId: string): void {
    const client = this.clients.get(clientId);
    if (client && client.role === 'MANAGER') {
      client.subscribedRouteIds.add(routeId);
    }
  }

  unsubscribeRoute(clientId: string, routeId: string): void {
    const client = this.clients.get(clientId);
    if (client) {
      client.subscribedRouteIds.delete(routeId);
    }
  }

  /**
   * TRD §5.3 / RN-001:
   * Envia frame `driver.location` exclusivamente para sessões MANAGER do mesmo tenantId
   * que estejam inscritas no routeId. Nunca entrega para DRIVER ou outro tenant.
   */
  broadcastLocation(
    tenantId: string,
    routeId: string,
    payload: Omit<DriverLocationWsFrame, 'type' | 'routeId'>
  ): number {
    const frame: DriverLocationWsFrame = {
      type: 'driver.location',
      routeId,
      ...payload,
    };
    return this.broadcastToSubscribedManagers(tenantId, routeId, frame);
  }

  /**
   * TRD §5.3 / RN-001 / RN-017:
   * Envia frame `driver.tracking_status` exclusivamente para sessões MANAGER do mesmo tenantId
   * inscritas no routeId.
   */
  broadcastTrackingStatus(
    tenantId: string,
    routeId: string,
    payload: Omit<DriverTrackingStatusWsFrame, 'type' | 'routeId'>
  ): number {
    const frame: DriverTrackingStatusWsFrame = {
      type: 'driver.tracking_status',
      routeId,
      ...payload,
    };
    return this.broadcastToSubscribedManagers(tenantId, routeId, frame);
  }

  /**
   * RN-016 / RN-017:
   * Ao encerrar uma rota, remove inscrições ativas dessa rota e encerra conexões de envio
   * obsoletas de forma limpa.
   */
  clearRouteSubscriptions(tenantId: string, routeId: string): void {
    for (const client of this.clients.values()) {
      if (client.tenantId === tenantId) {
        client.subscribedRouteIds.delete(routeId);
      }
    }
  }

  private broadcastToSubscribedManagers(
    tenantId: string,
    routeId: string,
    frame: unknown
  ): number {
    let delivered = 0;
    for (const client of this.clients.values()) {
      if (client.tenantId !== tenantId) continue;
      if (client.role !== 'MANAGER') continue;
      if (!client.subscribedRouteIds.has(routeId)) continue;

      try {
        client.sendJson(frame);
        delivered += 1;
      } catch {
        this.clients.delete(client.id);
      }
    }
    return delivered;
  }

  getConnectionCount(tenantId?: string): number {
    if (!tenantId) return this.clients.size;
    let count = 0;
    for (const client of this.clients.values()) {
      if (client.tenantId === tenantId) count += 1;
    }
    return count;
  }

  clearAll(): void {
    for (const client of this.clients.values()) {
      try {
        client.close(1001, 'Server shutting down');
      } catch {
        // ignore cleanup errors
      }
    }
    this.clients.clear();
  }
}

export const trackingWsHub = new TrackingWsHub();
