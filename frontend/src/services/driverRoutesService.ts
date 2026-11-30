import type { DriverRouteSummary } from '../types/api';
import { apiRequest } from './apiClient';

export const driverRoutesService = {
  listMyRoutes() {
    return apiRequest<{ items: DriverRouteSummary[] }>('/driver/routes');
  },
};
