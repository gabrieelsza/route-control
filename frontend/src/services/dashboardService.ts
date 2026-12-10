import type {
  DashboardLiveMapResponse,
  DashboardTodayResponse,
  HistoryRouteDetailResponse,
  HistoryRoutesResponse,
} from '../types/api';
import { apiRequest } from './apiClient';

export interface HistoryRoutesFilter {
  dateFrom?: string;
  dateTo?: string;
  driverId?: string;
}

export const dashboardService = {
  getToday(date?: string) {
    const params = new URLSearchParams();
    if (date) {
      params.set('date', date);
    }
    const qs = params.toString();
    return apiRequest<DashboardTodayResponse>(`/dashboard/today${qs ? `?${qs}` : ''}`);
  },

  getLiveMap(date?: string) {
    const params = new URLSearchParams();
    if (date) {
      params.set('date', date);
    }
    const qs = params.toString();
    return apiRequest<DashboardLiveMapResponse>(`/dashboard/live-map${qs ? `?${qs}` : ''}`);
  },

  listHistoryRoutes(filters: HistoryRoutesFilter = {}) {
    const params = new URLSearchParams();
    if (filters.dateFrom) params.set('dateFrom', filters.dateFrom);
    if (filters.dateTo) params.set('dateTo', filters.dateTo);
    if (filters.driverId) params.set('driverId', filters.driverId);
    const qs = params.toString();
    return apiRequest<HistoryRoutesResponse>(`/history/routes${qs ? `?${qs}` : ''}`);
  },

  getHistoryRouteDetail(routeId: string) {
    return apiRequest<HistoryRouteDetailResponse>(`/history/routes/${routeId}`);
  },
};
