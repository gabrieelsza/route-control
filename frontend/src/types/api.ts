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
  defaultProductNotes?: string | null;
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
  defaultProductNotes?: string | null;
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

export type FailureReasonCode =
  | 'RECIPIENT_ABSENT'
  | 'ADDRESS_NOT_FOUND'
  | 'REFUSED'
  | 'ESTABLISHMENT_CLOSED'
  | 'OTHER';

export type TrackingConsentStatus = 'NOT_ASKED' | 'GRANTED' | 'DENIED' | 'REVOKED';
export type TrackingSignalState = 'ONLINE' | 'STALE' | 'NO_SIGNAL' | 'NO_CONSENT';

export interface TrackingLocationPoint {
  lat: number;
  lng: number;
  accuracyMeters: number | null;
  heading: number | null;
  speedMps: number | null;
  recordedAt: string;
}

export interface RouteTrackingSummary {
  consentStatus: TrackingConsentStatus | string;
  consentUpdatedAt?: string | null;
  lastLocationAt: string | null;
  signalState: TrackingSignalState;
  inactiveMinutes: number | null;
  isInactiveAlert: boolean;
  inactivityThresholdMinutes?: number;
}

export interface StartRoutePayload {
  trackingConsent?: 'GRANTED' | 'DENIED';
}

export interface UpdateTrackingConsentPayload {
  status: 'GRANTED' | 'DENIED' | 'REVOKED';
}

export interface LocationPingPayload {
  lat: number;
  lng: number;
  accuracyMeters?: number | null;
  heading?: number | null;
  speedMps?: number | null;
  recordedAt?: string;
}

export interface LiveRouteFeedEvent {
  id: string;
  kind: 'INACTIVITY_ALERT' | 'STOP_COMPLETED' | 'STOP_FAILED' | 'STOP_UPDATED' | 'ROUTE_STARTED';
  severity: 'info' | 'success' | 'warning' | 'danger';
  title: string;
  detail: string | null;
  timestamp: string;
}

export interface LiveRouteResponse {
  route: {
    id: string;
    title: string;
    routeDate: string;
    status: RouteStatus;
    originAddress: string;
    originLat: number | null;
    originLng: number | null;
    returnToBase: boolean;
    notes?: string | null;
    startedAt: string | null;
    completedAt: string | null;
    driver: RouteDriverInfo;
  };
  tracking: {
    consentStatus: TrackingConsentStatus | string;
    consentUpdatedAt: string | null;
    lastLocation: TrackingLocationPoint | null;
    signalState: TrackingSignalState;
    inactiveMinutes: number | null;
    isInactiveAlert: boolean;
    inactivityThresholdMinutes: number;
    recentTrail: TrackingLocationPoint[];
  };
  progress: DashboardStopCounts;
  stops: RouteStopDetail[];
  feed: LiveRouteFeedEvent[];
}

export interface DashboardAlert {
  id: string;
  kind: 'INACTIVITY' | 'STOP_FAILED';
  severity: 'warning' | 'danger';
  routeId: string;
  routeTitle: string;
  driverName: string;
  title: string;
  detail: string | null;
  timestamp: string;
}

export interface DriverRouteSummary {
  id: string;
  title: string;
  routeDate: string;
  status: string;
  originAddress: string;
  originLat?: number | null;
  originLng?: number | null;
  returnToBase: boolean;
  notes?: string | null;
  trackingConsentStatus?: TrackingConsentStatus | string;
  trackingConsentUpdatedAt?: string | null;
  lastLocationAt?: string | null;
  estimatedDistanceMeters: number | null;
  estimatedDurationSeconds: number | null;
  publishedAt: string | null;
  startedAt: string | null;
  completedAt?: string | null;
  counts: {
    total: number;
    completed: number;
    failed: number;
    pending: number;
  };
}

export interface DriverStopDelivery {
  id: string;
  recipientName: string;
  recipientPhone: string | null;
  addressText: string;
  lat: number | null;
  lng: number | null;
  orderCode: string | null;
  isStandard?: boolean;
  productNotes?: string | null;
  notes: string | null;
  status: DeliveryStatus;
}

export interface DriverRouteStop {
  id: string;
  routeId: string;
  deliveryId: string;
  sequenceOrder: number;
  status: RouteStopStatus;
  completedByDriverId: string | null;
  completedByDriverName: string | null;
  executedAt: string | null;
  receiverName: string | null;
  failureReason: FailureReasonCode | string | null;
  executionNotes: string | null;
  delivery: DriverStopDelivery;
}

export interface DriverRouteDetailResponse {
  route: DriverRouteSummary;
  stops: DriverRouteStop[];
  allStopsResolved: boolean;
}

export interface FinishDriverRouteResponse extends DriverRouteDetailResponse {
  summary: {
    total: number;
    completed: number;
    failed: number;
  };
}

export interface CompleteStopPayload {
  receiverName?: string | null;
  executionNotes?: string | null;
}

export interface FailStopPayload {
  failureReason: FailureReasonCode;
  executionNotes?: string | null;
}

export interface RevertStopPayload {
  targetStatus: 'PENDING' | 'COMPLETED' | 'FAILED';
  failureReason?: FailureReasonCode | null;
  receiverName?: string | null;
  executionNotes?: string | null;
}

export type DeliveryStatus = 'PENDING' | 'IN_ROUTE' | 'COMPLETED' | 'FAILED' | 'CANCELLED';

export interface DeliveryRouteRef {
  id: string;
  title: string;
  routeDate: string;
  status: string;
  driverName: string;
}

export interface DeliveryLastAttempt {
  stopId: string;
  status: string;
  failureReason: string | null;
  executionNotes: string | null;
  receiverName: string | null;
  executedAt: string | null;
  routeId: string;
  routeTitle: string;
  routeDate: string;
  driverName: string | null;
}

export interface DeliveryItem {
  id: string;
  tenantId: string;
  recipientName: string;
  recipientPhone: string | null;
  addressText: string;
  lat: number | null;
  lng: number | null;
  geocoded: boolean;
  orderCode: string | null;
  isStandard?: boolean;
  productNotes?: string | null;
  notes: string | null;
  status: DeliveryStatus;
  currentRouteId: string | null;
  currentRoute: DeliveryRouteRef | null;
  attemptsCount: number;
  lastAttempt: DeliveryLastAttempt | null;
  canBeScheduled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DeliveriesCounts {
  all: number;
  PENDING: number;
  IN_ROUTE: number;
  COMPLETED: number;
  FAILED: number;
  CANCELLED: number;
}

export interface DeliveriesListResponse {
  items: DeliveryItem[];
  total: number;
  counts: DeliveriesCounts;
}

export interface CreateDeliveryPayload {
  recipientName: string;
  addressText: string;
  recipientPhone?: string;
  orderCode?: string;
  isStandard?: boolean;
  productNotes?: string | null;
  useDefaultProductNotes?: boolean;
  notes?: string;
}

export interface UpdateDeliveryPayload {
  recipientName?: string;
  addressText?: string;
  recipientPhone?: string | null;
  orderCode?: string | null;
  isStandard?: boolean;
  productNotes?: string | null;
  notes?: string | null;
}

export interface GeocodeFeedback {
  resolved: boolean;
  provider: string | null;
  fromCache: boolean;
  warning: string | null;
}

export interface DeliveryMutationResponse {
  delivery: DeliveryItem;
  geocode?: GeocodeFeedback;
}

export interface DeleteDeliveryResponse {
  action: 'DELETED' | 'CANCELLED';
  id?: string;
  delivery?: DeliveryItem;
}

export interface FixedDeliveryItem {
  id: string;
  tenantId: string;
  recipientName: string;
  region: string | null;
  recipientPhone: string | null;
  addressText: string;
  lat: number | null;
  lng: number | null;
  geocoded: boolean;
  orderCode: string | null;
  isStandard: boolean;
  productNotes: string | null;
  notes: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FixedDeliveryRegionCount {
  name: string;
  count: number;
}

export interface FixedDeliveriesListResponse {
  items: FixedDeliveryItem[];
  total: number;
  totalAll: number;
  activeCount: number;
  regions: FixedDeliveryRegionCount[];
}

export interface CreateFixedDeliveryPayload {
  recipientName: string;
  region?: string | null;
  addressText: string;
  recipientPhone?: string | null;
  orderCode?: string | null;
  isStandard?: boolean;
  productNotes?: string | null;
  notes?: string | null;
  active?: boolean;
}

export interface UpdateFixedDeliveryPayload {
  recipientName?: string;
  region?: string | null;
  addressText?: string;
  recipientPhone?: string | null;
  orderCode?: string | null;
  isStandard?: boolean;
  productNotes?: string | null;
  notes?: string | null;
  active?: boolean;
}

export interface FixedDeliveryMutationResponse {
  fixedDelivery: FixedDeliveryItem;
  geocode?: GeocodeFeedback;
}

export interface DeleteFixedDeliveryResponse {
  action: 'DELETED';
  id: string;
}

export interface ValidatedImportRow {
  rowNumber: number;
  valid: boolean;
  errors: string[];
  data: {
    recipientName: string;
    addressText: string;
    recipientPhone: string | null;
    orderCode: string | null;
    isStandard?: boolean;
    productNotes?: string | null;
    notes: string | null;
  };
  geocode: {
    formattedAddress: string;
    lat: number;
    lng: number;
    provider: string;
    fromCache: boolean;
  } | null;
}

export interface ImportValidateResponse {
  fileName: string;
  summary: {
    total: number;
    valid: number;
    invalid: number;
  };
  rows: ValidatedImportRow[];
}

export interface ImportConfirmRowPayload {
  rowNumber?: number;
  recipientName: string;
  addressText: string;
  recipientPhone?: string | null;
  orderCode?: string | null;
  isStandard?: boolean;
  productNotes?: string | null;
  useDefaultProductNotes?: boolean;
  notes?: string | null;
}

export interface ImportConfirmResponse {
  createdCount: number;
  items: DeliveryItem[];
}

export type RouteStatus = 'DRAFT' | 'PUBLISHED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export type RouteStopStatus = 'PENDING' | 'COMPLETED' | 'FAILED' | 'REMOVED';

export interface RouteDriverInfo {
  id: string;
  name: string;
  phone?: string | null;
  vehicleInfo: string | null;
  active: boolean;
}

export interface RouteStopCounts {
  total: number;
  completed: number;
  failed: number;
  pending: number;
}

export interface RouteSummaryItem {
  id: string;
  tenantId: string;
  driverId: string;
  driver: RouteDriverInfo;
  title: string;
  routeDate: string;
  status: RouteStatus;
  originAddress: string;
  originLat: number | null;
  originLng: number | null;
  returnToBase: boolean;
  isStandard?: boolean;
  notes?: string | null;
  trackingConsentStatus?: TrackingConsentStatus | string;
  tracking?: RouteTrackingSummary;
  estimatedDistanceMeters: number | null;
  estimatedDurationSeconds: number | null;
  baselineDistanceMeters: number | null;
  estimatedSavingsMeters: number | null;
  savingsPercent: number;
  publishedAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  counts: RouteStopCounts;
  createdAt: string;
  updatedAt: string;
}

export interface RouteStopDeliveryInfo {
  id: string;
  recipientName: string;
  recipientPhone: string | null;
  addressText: string;
  lat: number | null;
  lng: number | null;
  geocoded: boolean;
  orderCode: string | null;
  isStandard?: boolean;
  productNotes?: string | null;
  notes: string | null;
  status: DeliveryStatus;
}

export interface RouteStopDetail {
  id: string;
  routeId: string;
  deliveryId: string;
  sequenceOrder: number;
  status: RouteStopStatus;
  completedByDriverId: string | null;
  completedByDriverName: string | null;
  executedAt: string | null;
  receiverName: string | null;
  failureReason: string | null;
  executionNotes: string | null;
  delivery: RouteStopDeliveryInfo;
}

export interface RouteDetailResponse {
  route: RouteSummaryItem;
  stops: RouteStopDetail[];
}

export interface OptimizationMeta {
  provider: 'OSRM' | 'ORS' | 'GOOGLE' | 'LOCAL_2OPT';
  fallbackUsed: boolean;
  baselineDistanceMeters: number;
  estimatedDistanceMeters: number;
  estimatedSavingsMeters: number;
  savingsPercent: number;
  estimatedDurationSeconds: number;
  ungeocodedCount: number;
  warning: string | null;
}

export interface OptimizeRouteResponse extends RouteDetailResponse {
  optimizationMeta: OptimizationMeta;
}

export interface DriverChangeSummary {
  previousDriverId: string;
  previousDriverName: string;
  newDriverId: string;
  newDriverName: string;
  preservedCompletedStopsCount: number;
}

export interface ChangeRouteDriverResponse extends RouteDetailResponse {
  driverChange: DriverChangeSummary;
}

export interface RouteClosureSummary {
  returnedToPoolCount: number;
  completedCount: number;
  failedCount: number;
}

export interface CloseRouteResponse extends RouteDetailResponse {
  closureSummary: RouteClosureSummary;
}

export interface CloseRoutePayload {
  notes?: string;
}

export interface RoutesListResponse {
  items: RouteSummaryItem[];
}

export interface CreateRoutePayload {
  title?: string;
  routeDate: string;
  driverId: string;
  deliveryIds: string[];
  fixedDeliveryIds?: string[];
  sourceRouteId?: string;
  sourceStopIds?: string[];
  originAddress?: string;
  returnToBase?: boolean;
  isStandard?: boolean;
  notes?: string | null;
}

export interface UpdateRoutePayload {
  title?: string;
  routeDate?: string;
  driverId?: string;
  originAddress?: string;
  returnToBase?: boolean;
  isStandard?: boolean;
  notes?: string | null;
}

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
    details?: Array<{ field?: string; message?: string; rowNumber?: number; errors?: string[] }>;
  };
}

export interface DashboardStopItem {
  id: string;
  sequenceOrder: number;
  status: RouteStopStatus;
  executedAt: string | null;
  receiverName: string | null;
  failureReason: FailureReasonCode | string | null;
  executionNotes: string | null;
  completedByDriverId: string | null;
  completedByDriverName: string | null;
  delivery: {
    id: string;
    recipientName: string;
    recipientPhone: string | null;
    addressText: string;
    orderCode: string | null;
    isStandard?: boolean;
    productNotes?: string | null;
    notes: string | null;
    status: DeliveryStatus;
    canBeScheduled: boolean;
  };
}

export interface DashboardStopCounts {
  total: number;
  completed: number;
  failed: number;
  pending: number;
  completionRate: number;
}

export interface DashboardDriverRouteRef {
  id: string;
  title: string;
  status: RouteStatus;
  startedAt: string | null;
  completedAt: string | null;
  tracking?: RouteTrackingSummary;
  counts: DashboardStopCounts;
}

export interface DashboardDriverSummary {
  driverId: string;
  driverName: string;
  vehicleInfo: string | null;
  driverActive: boolean;
  routesCount: number;
  activeRoutesCount: number;
  total: number;
  completed: number;
  pending: number;
  failed: number;
  completionRate: number;
  routes: DashboardDriverRouteRef[];
}

export interface DashboardActiveRoute {
  id: string;
  title: string;
  routeDate: string;
  status: RouteStatus;
  originAddress: string;
  returnToBase: boolean;
  isStandard?: boolean;
  notes?: string | null;
  trackingConsentStatus?: TrackingConsentStatus | string;
  tracking?: RouteTrackingSummary;
  estimatedDistanceMeters: number | null;
  estimatedDurationSeconds: number | null;
  publishedAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  driver: RouteDriverInfo;
  counts: DashboardStopCounts;
  stops: DashboardStopItem[];
}

export interface DashboardTodayResponse {
  date: string;
  totals: {
    routesCount: number;
    publishedRoutesCount: number;
    inProgressRoutesCount: number;
    completedRoutesCount: number;
    draftRoutesCount: number;
    totalDeliveries: number;
    completed: number;
    pending: number;
    failed: number;
    completionRate: number;
  };
  byDriver: DashboardDriverSummary[];
  activeRoutes: DashboardActiveRoute[];
  alerts?: DashboardAlert[];
}

export interface HistoryDriverOption {
  id: string;
  name: string;
  vehicleInfo: string | null;
  active: boolean;
}

export interface HistoryRouteListItem {
  id: string;
  title: string;
  routeDate: string;
  status: RouteStatus;
  originAddress: string;
  returnToBase: boolean;
  isStandard?: boolean;
  notes?: string | null;
  trackingConsentStatus?: TrackingConsentStatus | string;
  tracking?: RouteTrackingSummary;
  estimatedDistanceMeters: number | null;
  estimatedDurationSeconds: number | null;
  startedAt: string | null;
  completedAt: string | null;
  driver: RouteDriverInfo;
  counts: DashboardStopCounts;
  reschedulableFailedCount: number;
}

export interface HistoryRoutesResponse {
  items: HistoryRouteListItem[];
  drivers: HistoryDriverOption[];
}

export interface HistoryStatusLogItem {
  id: string;
  deliveryId: string;
  recipientName: string;
  orderCode: string | null;
  changedByUserId: string;
  changedByName: string;
  changedByRole: UserRole | string;
  previousStatus: string;
  newStatus: string;
  reason: string | null;
  notes: string | null;
  createdAt: string;
}

export interface HistoryRouteDetailResponse {
  route: {
    id: string;
    title: string;
    routeDate: string;
    status: RouteStatus;
    originAddress: string;
    returnToBase: boolean;
    isStandard?: boolean;
    notes?: string | null;
    estimatedDistanceMeters: number | null;
    estimatedDurationSeconds: number | null;
    publishedAt: string | null;
    startedAt: string | null;
    completedAt: string | null;
    driver: RouteDriverInfo;
    counts: DashboardStopCounts;
  };
  stops: DashboardStopItem[];
  logs: HistoryStatusLogItem[];
}

export type LiveMapDeliveryStatus = 'COMPLETED' | 'PENDING' | 'ISSUE';

export interface LiveMapDeliveryDescription {
  orderCode: string | null;
  productNotes: string | null;
  notes: string | null;
  addressText: string;
  recipientPhone: string | null;
  isStandard: boolean;
  failureReason: FailureReasonCode | string | null;
  executionNotes: string | null;
  receiverName: string | null;
  executedAt: string | null;
}

export interface LiveMapDeliveryRouteInfo {
  id: string;
  title: string;
  status: RouteStatus | string;
  driverName: string;
  vehicleInfo: string | null;
  sequenceOrder: number;
  totalStops: number;
  estimatedDistanceKm: number | null;
  estimatedDurationSeconds: number | null;
}

export interface LiveMapDeliveryItem {
  id: string;
  mapNumber: number;
  deliveryId: string;
  recipientName: string;
  mapStatus: LiveMapDeliveryStatus;
  rawStatus: string;
  lat: number | null;
  lng: number | null;
  distanceKm: number | null;
  legDistanceKm: number | null;
  description: LiveMapDeliveryDescription;
  route: LiveMapDeliveryRouteInfo | null;
}

export interface LiveMapRouteSummary {
  id: string;
  title: string;
  status: RouteStatus | string;
  driverName: string;
  vehicleInfo: string | null;
  totalStops: number;
  estimatedDistanceKm: number | null;
  originLat: number | null;
  originLng: number | null;
  lastLocation: {
    lat: number;
    lng: number;
    recordedAt: string | null;
  } | null;
  pathCoordinates: Array<{ lat: number; lng: number }>;
}

export interface DashboardLiveMapResponse {
  date: string;
  base: {
    address: string | null;
    lat: number | null;
    lng: number | null;
  } | null;
  summary: {
    total: number;
    completed: number;
    pending: number;
    issues: number;
    geocodedCount: number;
    ungeocodedCount: number;
    routesCount: number;
  };
  routes: LiveMapRouteSummary[];
  deliveries: LiveMapDeliveryItem[];
}
