import type {
  CreateDriverPayload,
  DriverUser,
  UpdateDriverPayload,
  UpdateDriverStatusResponse,
} from '../types/api';
import { apiRequest } from './apiClient';

export const driverManagementService = {
  listDrivers(params?: { active?: boolean; search?: string }) {
    const query = new URLSearchParams();
    if (params?.active !== undefined) {
      query.set('active', String(params.active));
    }
    if (params?.search && params.search.trim().length > 0) {
      query.set('search', params.search.trim());
    }
    const qs = query.toString();
    return apiRequest<{ items: DriverUser[] }>(`/drivers${qs ? `?${qs}` : ''}`);
  },

  createDriver(payload: CreateDriverPayload) {
    return apiRequest<{ driver: DriverUser }>('/drivers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateDriver(driverId: string, payload: UpdateDriverPayload) {
    return apiRequest<{ driver: DriverUser }>(`/drivers/${driverId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  updateDriverStatus(driverId: string, active: boolean) {
    return apiRequest<UpdateDriverStatusResponse>(`/drivers/${driverId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ active }),
    });
  },
};
