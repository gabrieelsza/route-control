import { randomUUID } from 'node:crypto';
import type { UserRole } from '../types/auth.js';

export type SseEventName =
  | 'route.published'
  | 'route.updated'
  | 'route.started'
  | 'stop.updated'
  | 'route.completed';

export interface SseEventPayloadMap {
  'route.published': {
    routeId: string;
    driverId: string;
    status: 'PUBLISHED';
    timestamp: string;
  };
  'route.updated': {
    routeId: string;
    driverId: string;
    previousDriverId?: string;
    changeType:
      | 'STOP_ADDED'
      | 'STOP_REMOVED'
      | 'STOPS_REORDERED'
      | 'DRIVER_CHANGED'
      | 'NOTES_UPDATED'
      | 'TRACKING_CONSENT_UPDATED'
      | 'UNPUBLISHED'
      | 'CANCELLED';
    timestamp: string;
  };
  'route.started': {
    routeId: string;
    driverId: string;
    startedAt: string;
    trackingConsentStatus?: string;
  };
  'stop.updated': {
    routeId: string;
    stopId: string;
    deliveryId: string;
    status: string;
    driverId: string;
    timestamp: string;
  };
  'route.completed': {
    routeId: string;
    driverId: string;
    completedAt: string;
  };
}

export interface SseClient {
  id: string;
  tenantId: string;
  userId: string;
  role: UserRole;
  send: (eventName: SseEventName, payload: unknown) => void;
  close: () => void;
}

class SseHub {
  private readonly clients = new Map<string, SseClient>();

  register(client: Omit<SseClient, 'id'>): SseClient {
    const entry: SseClient = {
      ...client,
      id: randomUUID(),
    };
    this.clients.set(entry.id, entry);
    return entry;
  }

  unregister(clientId: string): void {
    this.clients.delete(clientId);
  }

  /**
   * TRD §5.2 / RN-001:
   * Publica evento estritamente para clientes do mesmo tenantId.
   * - MANAGER recebe todos os eventos operacionais do seu tenant.
   * - DRIVER recebe exclusivamente eventos referentes às rotas atribuídas a ele.
   */
  publish<E extends SseEventName>(
    tenantId: string,
    eventName: E,
    payload: SseEventPayloadMap[E],
    targetDriverIds?: string[]
  ): number {
    const allowedDriverIds = new Set<string>(targetDriverIds ?? [payload.driverId]);
    let delivered = 0;

    for (const client of this.clients.values()) {
      if (client.tenantId !== tenantId) {
        continue;
      }

      if (client.role === 'DRIVER' && !allowedDriverIds.has(client.userId)) {
        continue;
      }

      try {
        client.send(eventName, payload);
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
        client.close();
      } catch {
        // ignore cleanup error
      }
    }
    this.clients.clear();
  }
}

export const sseHub = new SseHub();
