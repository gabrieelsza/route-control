import type {
  CompleteStopPayload,
  DriverRouteDetailResponse,
  DriverRouteSummary,
  FailStopPayload,
  FinishDriverRouteResponse,
  RevertStopPayload,
} from '../types/api';
import { apiRequest } from './apiClient';

export const driverRoutesService = {
  listMyRoutes() {
    return apiRequest<{ items: DriverRouteSummary[] }>('/driver/routes');
  },

  getRoute(routeId: string) {
    return apiRequest<DriverRouteDetailResponse>(`/driver/routes/${routeId}`);
  },

  startRoute(routeId: string) {
    return apiRequest<DriverRouteDetailResponse>(`/driver/routes/${routeId}/start`, {
      method: 'POST',
    });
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
