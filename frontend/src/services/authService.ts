import type { LoginResponse, SessionResponse } from '../types/api';
import { apiRequest } from './apiClient';

export const authService = {
  login(email: string, password: string) {
    return apiRequest<LoginResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  logout() {
    return apiRequest<void>('/auth/logout', {
      method: 'POST',
    });
  },

  me() {
    return apiRequest<SessionResponse>('/auth/me');
  },
};
