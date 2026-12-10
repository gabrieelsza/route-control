import type {
  CreateDeliveryPayload,
  CreateFixedDeliveryPayload,
  DeleteDeliveryResponse,
  DeleteFixedDeliveryResponse,
  DeliveriesListResponse,
  DeliveryMutationResponse,
  DeliveryStatus,
  FixedDeliveriesListResponse,
  FixedDeliveryMutationResponse,
  ImportConfirmResponse,
  ImportConfirmRowPayload,
  ImportValidateResponse,
  UpdateDeliveryPayload,
  UpdateFixedDeliveryPayload,
} from '../types/api';
import { apiRequest, getApiBaseUrl } from './apiClient';

export interface ListDeliveriesParams {
  status?: DeliveryStatus;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  availableOnly?: boolean;
}

export interface ListFixedDeliveriesParams {
  search?: string;
  region?: string;
  activeOnly?: boolean;
}

export const deliveryService = {
  listDeliveries(params?: ListDeliveriesParams) {
    const searchParams = new URLSearchParams();
    if (params?.status) searchParams.set('status', params.status);
    if (params?.search?.trim()) searchParams.set('search', params.search.trim());
    if (params?.dateFrom) searchParams.set('dateFrom', params.dateFrom);
    if (params?.dateTo) searchParams.set('dateTo', params.dateTo);
    if (params?.availableOnly) searchParams.set('availableOnly', 'true');
    const qs = searchParams.toString();
    return apiRequest<DeliveriesListResponse>(`/deliveries${qs ? `?${qs}` : ''}`);
  },

  createDelivery(payload: CreateDeliveryPayload) {
    return apiRequest<DeliveryMutationResponse>('/deliveries', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateDelivery(id: string, payload: UpdateDeliveryPayload) {
    return apiRequest<DeliveryMutationResponse>(`/deliveries/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteDelivery(id: string) {
    return apiRequest<DeleteDeliveryResponse>(`/deliveries/${id}`, {
      method: 'DELETE',
    });
  },

  reopenDelivery(id: string) {
    return apiRequest<DeliveryMutationResponse>(`/deliveries/${id}/reopen`, {
      method: 'POST',
    });
  },

  listFixedDeliveries(params?: ListFixedDeliveriesParams) {
    const searchParams = new URLSearchParams();
    if (params?.search?.trim()) searchParams.set('search', params.search.trim());
    if (params?.region?.trim()) searchParams.set('region', params.region.trim());
    if (params?.activeOnly) searchParams.set('activeOnly', 'true');
    const qs = searchParams.toString();
    return apiRequest<FixedDeliveriesListResponse>(`/fixed-deliveries${qs ? `?${qs}` : ''}`);
  },

  createFixedDelivery(payload: CreateFixedDeliveryPayload) {
    return apiRequest<FixedDeliveryMutationResponse>('/fixed-deliveries', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateFixedDelivery(id: string, payload: UpdateFixedDeliveryPayload) {
    return apiRequest<FixedDeliveryMutationResponse>(`/fixed-deliveries/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteFixedDelivery(id: string) {
    return apiRequest<DeleteFixedDeliveryResponse>(`/fixed-deliveries/${id}`, {
      method: 'DELETE',
    });
  },

  validateImport(file: File) {
    const formData = new FormData();
    formData.append('file', file);
    return apiRequest<ImportValidateResponse>('/deliveries/import/validate', {
      method: 'POST',
      body: formData,
      timeoutMs: 60_000,
    });
  },

  confirmImport(rows: ImportConfirmRowPayload[]) {
    return apiRequest<ImportConfirmResponse>('/deliveries/import/confirm', {
      method: 'POST',
      body: JSON.stringify({ rows }),
      timeoutMs: 30_000,
    });
  },

  async downloadTemplate() {
    const response = await fetch(`${getApiBaseUrl()}/deliveries/import/template`, {
      method: 'GET',
      credentials: 'include',
    });

    if (!response.ok) {
      throw new Error('Não foi possível baixar o arquivo modelo.');
    }

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'modelo-entregas.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
};
