import { z } from 'zod';

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

const optionalTrimmedString = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined));

const nullableTrimmedString = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo de ${max} caracteres.`)
    .nullable()
    .optional()
    .transform((v) => {
      if (v === undefined) return undefined;
      if (v === null || v === '') return null;
      return v;
    });

export const listRoutesQuerySchema = z.object({
  date: z
    .string()
    .trim()
    .regex(dateRegex, 'Data deve estar no formato YYYY-MM-DD.')
    .optional(),
  status: z
    .enum(['DRAFT', 'PUBLISHED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'])
    .optional(),
  driverId: z.string().trim().min(1).optional(),
  search: z.string().trim().max(120).optional(),
  standardOnly: z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .optional()
    .transform((v) => v === true || v === 'true' || v === '1'),
});

export const createRouteSchema = z.object({
  title: z
    .string()
    .trim()
    .max(120, 'Título da rota deve ter no máximo 120 caracteres.')
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined))
    .refine((v) => v === undefined || v.length >= 2, {
      message: 'Título da rota deve ter pelo menos 2 caracteres.',
    }),
  routeDate: z
    .string({ required_error: 'Data da rota é obrigatória.' })
    .trim()
    .regex(dateRegex, 'Data da rota deve estar no formato YYYY-MM-DD.'),
  driverId: z
    .string({ required_error: 'Selecione um motorista ativo para a rota.' })
    .trim()
    .min(1, 'Selecione um motorista ativo para a rota.'),
  deliveryIds: z
    .array(z.string().trim().min(1))
    .max(50, 'Uma rota pode conter no máximo 50 paradas no MVP.')
    .default([])
    .transform((ids) => Array.from(new Set(ids))),
  fixedDeliveryIds: z
    .array(z.string().trim().min(1))
    .max(50, 'Uma rota pode conter no máximo 50 paradas no MVP.')
    .default([])
    .transform((ids) => Array.from(new Set(ids))),
  sourceRouteId: optionalTrimmedString(80),
  sourceStopIds: z
    .array(z.string().trim().min(1))
    .max(50, 'Uma rota pode conter no máximo 50 paradas no MVP.')
    .optional()
    .transform((ids) => (ids === undefined ? undefined : Array.from(new Set(ids)))),
  originAddress: optionalTrimmedString(300),
  returnToBase: z.boolean().optional(),
  isStandard: z.boolean().optional().default(false),
  notes: nullableTrimmedString(1000),
});

export const updateRouteSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, 'Título da rota deve ter pelo menos 2 caracteres.')
      .max(120, 'Título da rota deve ter no máximo 120 caracteres.')
      .optional(),
    routeDate: z
      .string()
      .trim()
      .regex(dateRegex, 'Data da rota deve estar no formato YYYY-MM-DD.')
      .optional(),
    driverId: z.string().trim().min(1).optional(),
    originAddress: z
      .string()
      .trim()
      .min(5, 'Endereço de saída deve ter pelo menos 5 caracteres.')
      .max(300)
      .optional(),
    returnToBase: z.boolean().optional(),
    isStandard: z.boolean().optional(),
    notes: nullableTrimmedString(1000),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Informe ao menos um campo para atualizar.',
  });

export const updateRouteStandardSchema = z.object({
  isStandard: z.boolean({ required_error: 'Informe se a rota é padrão.' }),
});

export const updateRouteNotesSchema = z.object({
  notes: z
    .string()
    .trim()
    .max(1000, 'As observações gerais da rota devem ter no máximo 1000 caracteres.')
    .nullable()
    .transform((v) => (v === null || v === '' ? null : v)),
});

export const addRouteStopSchema = z
  .object({
    deliveryId: z.string().trim().min(1).optional(),
    fixedDeliveryId: z.string().trim().min(1).optional(),
  })
  .refine((data) => Boolean(data.deliveryId) !== Boolean(data.fixedDeliveryId), {
    message: 'Informe uma entrega avulsa ou uma entrega fixa para adicionar à rota.',
  });

export const reorderRouteStopsSchema = z.object({
  orderedStopIds: z
    .array(z.string().trim().min(1))
    .min(1, 'Informe a lista ordenada de paradas.'),
});

export const changeRouteDriverSchema = z.object({
  driverId: z
    .string({ required_error: 'Selecione um motorista ativo.' })
    .trim()
    .min(1, 'Selecione um motorista ativo.'),
});

export const closeRouteSchema = z
  .object({
    notes: optionalTrimmedString(300),
  })
  .optional()
  .default({});

export type ListRoutesQuery = z.infer<typeof listRoutesQuerySchema>;
export type CreateRouteInput = z.infer<typeof createRouteSchema>;
export type UpdateRouteInput = z.infer<typeof updateRouteSchema>;
export type UpdateRouteNotesInput = z.infer<typeof updateRouteNotesSchema>;
export type UpdateRouteStandardInput = z.infer<typeof updateRouteStandardSchema>;
export type AddRouteStopInput = z.infer<typeof addRouteStopSchema>;
export type ReorderRouteStopsInput = z.infer<typeof reorderRouteStopsSchema>;
export type ChangeRouteDriverInput = z.infer<typeof changeRouteDriverSchema>;
export type CloseRouteInput = z.infer<typeof closeRouteSchema>;
