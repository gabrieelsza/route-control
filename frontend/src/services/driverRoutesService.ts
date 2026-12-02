import type {
  CompleteStopPayload,
  DriverRouteDetailResponse,
  DriverRouteSummary,
  FailStopPayload,
  FinishDriverRouteResponse,
  LocationPingPayload,
  RevertStopPayload,
  StartRoutePayload,
  UpdateTrackingConsentPayload,
} from '../types/api';
import { apiRequest } from './apiClient';

export const driverRoutesService = {
  listMyRoutes() {
    return apiRequest<{ items: DriverRouteSummary[] }>('/driver/routes');
  },

  getRoute(routeId: string) {
    return apiRequest<DriverRouteDetailResponse>(`/driver/routes/${routeId}`);
  },

  startRoute(routeId: string, payload?: StartRoutePayload) {
    return apiRequest<DriverRouteDetailResponse>(`/driver/routes/${routeId}/start`, {
      method: 'POST',
      ...(payload ? { body: JSON.stringify(payload) } : {}),
    });
  },

  updateTrackingConsent(routeId: string, payload: UpdateTrackingConsentPayload) {
    return apiRequest<DriverRouteDetailResponse>(`/driver/routes/${routeId}/tracking-consent`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  postLocation(routeId: string, payload: LocationPingPayload) {
    return apiRequest<{ routeId: string; recordedAt: string }>(
      `/driver/routes/${routeId}/location`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  completeStop(routeId: string, stopId: string, payload: CompleteStopPayload = {}) {
    return apiRequest<DriverRouteDetailResponse>(
      `/driver/routes/${routeId}/stops/${stopId}/complete`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  failStop(routeId: string, stopId: string, payload: FailStopPayload) {
    return apiRequest<DriverRouteDetailResponse>(
      `/driver/routes/${routeId}/stops/${stopId}/fail`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  revertStop(routeId: string, stopId: string, payload: RevertStopPayload) {
    return apiRequest<DriverRouteDetailResponse>(
      `/driver/routes/${routeId}/stops/${stopId}/revert`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  finishRoute(routeId: string) {
    return apiRequest<FinishDriverRouteResponse>(`/driver/routes/${routeId}/finish`, {
      method: 'POST',
    });
  },
};
