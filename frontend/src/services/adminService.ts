import type {
  CreateTenantPayload,
  TenantSummaryItem,
  UpdateTenantPayload,
} from '../types/api';
import { apiRequest } from './apiClient';

export const adminService = {
  listTenants() {
    return apiRequest<{ items: TenantSummaryItem[] }>('/admin/tenants');
  },

  createTenant(payload: CreateTenantPayload) {
    return apiRequest<{ tenant: TenantSummaryItem; manager: { id: string; name: string; email: string } }>(
      '/admin/tenants',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  updateTenant(tenantId: string, payload: UpdateTenantPayload) {
    return apiRequest<{ tenant: TenantSummaryItem }>(`/admin/tenants/${tenantId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  updateTenantStatus(tenantId: string, status: 'ACTIVE' | 'SUSPENDED') {
    return apiRequest<{ tenant: TenantSummaryItem }>(`/admin/tenants/${tenantId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },
};
