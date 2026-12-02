import { z } from 'zod';

export const TRACKING_CONSENT_STATUSES = [
  'NOT_ASKED',
  'GRANTED',
  'DENIED',
  'REVOKED',
] as const;

export type TrackingConsentStatus = (typeof TRACKING_CONSENT_STATUSES)[number];

export type TrackingSignalState = 'ONLINE' | 'STALE' | 'NO_SIGNAL' | 'NO_CONSENT';

export const updateTrackingConsentSchema = z.object({
  status: z.enum(['GRANTED', 'DENIED', 'REVOKED'], {
    errorMap: () => ({
      message: 'Status de consentimento inválido. Utilize GRANTED, DENIED ou REVOKED.',
    }),
  }),
});

export const locationPingPayloadSchema = z.object({
  lat: z
    .number({ required_error: 'Latitude é obrigatória.' })
    .min(-90, 'Latitude inválida.')
    .max(90, 'Latitude inválida.'),
  lng: z
    .number({ required_error: 'Longitude é obrigatória.' })
    .min(-180, 'Longitude inválida.')
    .max(180, 'Longitude inválida.'),
  accuracyMeters: z.number().min(0).max(50000).nullable().optional(),
  heading: z.number().min(0).max(360).nullable().optional(),
  speedMps: z.number().min(0).max(120).nullable().optional(),
  recordedAt: z
    .string()
    .datetime({ message: 'Data/hora do ping inválida.' })
    .optional(),
});

export const wsClientMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('location.ping'),
    routeId: z.string().trim().min(1),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    accuracyMeters: z.number().min(0).max(50000).nullable().optional(),
    heading: z.number().min(0).max(360).nullable().optional(),
    speedMps: z.number().min(0).max(120).nullable().optional(),
    recordedAt: z.string().datetime().optional(),
  }),
  z.object({
    type: z.literal('tracking.subscribe'),
    routeId: z.string().trim().min(1),
  }),
  z.object({
    type: z.literal('tracking.unsubscribe'),
    routeId: z.string().trim().min(1),
  }),
]);

export type UpdateTrackingConsentInput = z.infer<typeof updateTrackingConsentSchema>;
export type LocationPingInput = z.infer<typeof locationPingPayloadSchema>;
export type WsClientMessage = z.infer<typeof wsClientMessageSchema>;
