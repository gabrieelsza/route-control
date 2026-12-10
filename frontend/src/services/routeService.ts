import type {
  ChangeRouteDriverResponse,
  CloseRoutePayload,
  CloseRouteResponse,
  CreateRoutePayload,
  LiveRouteResponse,
  OptimizeRouteResponse,
  RouteDetailResponse,
  RoutesListResponse,
  RouteStatus,
  UpdateRoutePayload,
} from '../types/api';
import { apiRequest } from './apiClient';

export interface ListRoutesParams {
  date?: string;
  status?: RouteStatus;
  driverId?: string;
  search?: string;
  standardOnly?: boolean;
}

export const routeService = {
  listRoutes(params?: ListRoutesParams) {
    const searchParams = new URLSearchParams();
    if (params?.date) searchParams.set('date', params.date);
    if (params?.status) searchParams.set('status', params.status);
    if (params?.driverId) searchParams.set('driverId', params.driverId);
    if (params?.search?.trim()) searchParams.set('search', params.search.trim());
    if (params?.standardOnly) searchParams.set('standardOnly', 'true');
    const qs = searchParams.toString();
    return apiRequest<RoutesListResponse>(`/routes${qs ? `?${qs}` : ''}`);
  },

  getRoute(id: string) {
    return apiRequest<RouteDetailResponse>(`/routes/${id}`);
  },

  getRouteLive(id: string) {
    return apiRequest<LiveRouteResponse>(`/routes/${id}/live`);
  },

  createRoute(payload: CreateRoutePayload) {
    return apiRequest<RouteDetailResponse>('/routes', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateRoute(id: string, payload: UpdateRoutePayload) {
    return apiRequest<RouteDetailResponse>(`/routes/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  updateRouteNotes(id: string, notes: string | null) {
    return apiRequest<RouteDetailResponse>(`/routes/${id}/notes`, {
      method: 'PATCH',
      body: JSON.stringify({ notes }),
    });
  },

  updateRouteStandard(id: string, isStandard: boolean) {
    return apiRequest<RouteDetailResponse>(`/routes/${id}/standard`, {
      method: 'PATCH',
      body: JSON.stringify({ isStandard }),
    });
  },

  addStop(routeId: string, deliveryId: string) {
    return apiRequest<RouteDetailResponse>(`/routes/${routeId}/stops`, {
      method: 'POST',
      body: JSON.stringify({ deliveryId }),
    });
  },

  addFixedStop(routeId: string, fixedDeliveryId: string) {
    return apiRequest<RouteDetailResponse>(`/routes/${routeId}/stops`, {
      method: 'POST',
      body: JSON.stringify({ fixedDeliveryId }),
    });
  },

  removeStop(routeId: string, stopId: string) {
    return apiRequest<RouteDetailResponse>(`/routes/${routeId}/stops/${stopId}`, {
      method: 'DELETE',
    });
  },

  optimizeRoute(routeId: string) {
    return apiRequest<OptimizeRouteResponse>(`/routes/${routeId}/optimize`, {
      method: 'POST',
      timeoutMs: 20_000,
    });
  },

  reorderStops(routeId: string, orderedStopIds: string[]) {
    return apiRequest<RouteDetailResponse>(`/routes/${routeId}/stops/reorder`, {
      method: 'PATCH',
      body: JSON.stringify({ orderedStopIds }),
    });
  },

  publishRoute(routeId: string) {
    return apiRequest<RouteDetailResponse>(`/routes/${routeId}/publish`, {
      method: 'POST',
    });
  },

  unpublishRoute(routeId: string) {
    return apiRequest<RouteDetailResponse>(`/routes/${routeId}/unpublish`, {
      method: 'POST',
    });
  },

  cancelRoute(routeId: string) {
    return apiRequest<RouteDetailResponse>(`/routes/${routeId}/cancel`, {
      method: 'POST',
    });
  },

  changeDriver(routeId: string, driverId: string) {
    return apiRequest<ChangeRouteDriverResponse>(`/routes/${routeId}/driver`, {
      method: 'PATCH',
      body: JSON.stringify({ driverId }),
    });
  },

  closeRoute(routeId: string, payload?: CloseRoutePayload) {
    return apiRequest<CloseRouteResponse>(`/routes/${routeId}/close`, {
      method: 'POST',
      ...(payload && payload.notes?.trim()
        ? { body: JSON.stringify({ notes: payload.notes.trim() }) }
        : {}),
    });
  },
};
