import type {
  CompanySummaryResponse,
  CreateManagerPayload,
  ManagerUser,
  TenantInfo,
  UpdateCompanyPayload,
  UpdateManagerPayload,
} from '../types/api';
import { apiRequest } from './apiClient';

export const companyService = {
  getCompanySummary() {
    return apiRequest<CompanySummaryResponse>('/company');
  },

  updateCompany(payload: UpdateCompanyPayload) {
    return apiRequest<TenantInfo>('/company', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  listManagers() {
    return apiRequest<{ items: ManagerUser[] }>('/company/managers');
  },

  createManager(payload: CreateManagerPayload) {
    return apiRequest<{ manager: ManagerUser }>('/company/managers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateManager(managerId: string, payload: UpdateManagerPayload) {
    return apiRequest<{ manager: ManagerUser }>(`/company/managers/${managerId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
};
