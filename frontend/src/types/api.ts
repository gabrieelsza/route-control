export type UserRole = 'SUPER_ADMIN' | 'MANAGER' | 'DRIVER';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: UserRole;
  vehicleInfo?: string | null;
  tenantId: string | null;
  tenantName: string | null;
}

export interface TenantInfo {
  id: string;
  name: string;
  document: string | null;
  status: 'ACTIVE' | 'SUSPENDED' | string;
  defaultOriginAddress: string | null;
  defaultOriginLat: number | null;
  defaultOriginLng: number | null;
}

export interface SessionResponse {
  user: AuthUser;
  tenant: TenantInfo | null;
}

export interface LoginResponse {
  user: AuthUser;
}

export interface TenantManagerRef {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  active: boolean;
}

export interface TenantSummaryItem {
  id: string;
  name: string;
  document: string | null;
  status: 'ACTIVE' | 'SUSPENDED' | string;
  defaultOriginAddress: string | null;
  createdAt: string;
  updatedAt?: string;
  managers: TenantManagerRef[];
  counts: {
    users: number;
    deliveries: number;
    routes: number;
  };
}

export interface CreateTenantPayload {
  name: string;
  document?: string;
  defaultOriginAddress?: string;
  manager: {
    name: string;
    email: string;
    password: string;
    phone?: string;
  };
}

export interface UpdateTenantPayload {
  name?: string;
  document?: string | null;
  defaultOriginAddress?: string | null;
}

export interface CompanySummaryResponse extends TenantInfo {
  stats: {
    managersCount: number;
    driversCount: number;
    pendingDeliveriesCount: number;
    activeRoutesCount: number;
  };
}

export interface UpdateCompanyPayload {
  name?: string;
  document?: string | null;
  defaultOriginAddress?: string | null;
}

export interface ManagerUser {
  id: string;
  tenantId: string | null;
  name: string;
  email: string;
  phone: string | null;
  role: 'MANAGER';
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateManagerPayload {
  name: string;
  email: string;
  password: string;
  phone?: string;
}

export interface UpdateManagerPayload {
  name?: string;
  phone?: string | null;
  active?: boolean;
  password?: string;
}

export interface DriverUser {
  id: string;
  tenantId: string | null;
  name: string;
  email: string;
  phone: string | null;
  vehicleInfo: string | null;
  role: 'DRIVER';
  active: boolean;
  createdAt: string;
  updatedAt: string;
  counts?: {
    activeRoutes: number;
    totalRoutes: number;
  };
}

export interface CreateDriverPayload {
  name: string;
  email: string;
  password: string;
  phone?: string;
  vehicleInfo?: string;
}

export interface UpdateDriverPayload {
  name?: string;
  phone?: string | null;
  vehicleInfo?: string | null;
  password?: string;
}

export interface ActiveRouteWarning {
  id: string;
  title: string;
  routeDate: string;
  status: string;
}

export interface UpdateDriverStatusResponse {
  driver: DriverUser;
  activeRoutesWarning: ActiveRouteWarning[];
}

export interface DriverRouteSummary {
  id: string;
  title: string;
  routeDate: string;
  status: string;
  originAddress: string;
  returnToBase: boolean;
  estimatedDistanceMeters: number | null;
  estimatedDurationSeconds: number | null;
  publishedAt: string | null;
  startedAt: string | null;
  counts: {
    total: number;
    completed: number;
    failed: number;
    pending: number;
  };
}

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
    details?: Array<{ field: string; message: string }>;
  };
}
