import { z } from 'zod';

export const DELIVERY_STATUSES = [
  'PENDING',
  'IN_ROUTE',
  'COMPLETED',
  'FAILED',
  'CANCELLED',
] as const;

export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

const optionalCleanString = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((val) => {
      if (val === undefined) return undefined;
      if (val === null || val === '') return null;
      return val;
    });

export const createDeliverySchema = z.object({
  recipientName: z
    .string({ required_error: 'Informe o nome do destinatário.' })
    .trim()
    .min(2, 'O nome do destinatário deve ter pelo menos 2 caracteres.')
    .max(160, 'O nome do destinatário deve ter no máximo 160 caracteres.'),
  addressText: z
    .string({ required_error: 'Informe o endereço completo da entrega.' })
    .trim()
    .min(5, 'O endereço completo deve ter pelo menos 5 caracteres.')
    .max(300, 'O endereço deve ter no máximo 300 caracteres.'),
  recipientPhone: optionalCleanString(40),
  orderCode: optionalCleanString(80),
  isStandard: z.boolean().optional().default(false),
  productNotes: optionalCleanString(500),
  useDefaultProductNotes: z.boolean().optional().default(false),
  notes: optionalCleanString(500),
});

export const updateDeliverySchema = z.object({
  recipientName: z
    .string()
    .trim()
    .min(2, 'O nome do destinatário deve ter pelo menos 2 caracteres.')
    .max(160)
    .optional(),
  addressText: z
    .string()
    .trim()
    .min(5, 'O endereço completo deve ter pelo menos 5 caracteres.')
    .max(300)
    .optional(),
  recipientPhone: optionalCleanString(40),
  orderCode: optionalCleanString(80),
  isStandard: z.boolean().optional(),
  productNotes: optionalCleanString(500),
  notes: optionalCleanString(500),
});

const dateParamRegex = /^\d{4}-\d{2}-\d{2}$/;

export const listDeliveriesQuerySchema = z.object({
  status: z.enum(DELIVERY_STATUSES).optional(),
  search: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined)),
  dateFrom: z
    .string()
    .trim()
    .regex(dateParamRegex, 'Data inicial deve estar no formato AAAA-MM-DD.')
    .optional()
    .or(z.literal('').transform(() => undefined)),
  dateTo: z
    .string()
    .trim()
    .regex(dateParamRegex, 'Data final deve estar no formato AAAA-MM-DD.')
    .optional()
    .or(z.literal('').transform(() => undefined)),
  availableOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((val) => (val === undefined ? undefined : val === 'true')),
});

export const importDeliveryRowSchema = z.object({
  rowNumber: z.number().int().positive().optional(),
  recipientName: z
    .string({ required_error: 'Nome do destinatário obrigatório.' })
    .trim()
    .min(2, 'Nome do destinatário deve ter ao menos 2 caracteres.')
    .max(160),
  addressText: z
    .string({ required_error: 'Endereço completo obrigatório.' })
    .trim()
    .min(5, 'Endereço completo deve ter ao menos 5 caracteres.')
    .max(300),
  recipientPhone: optionalCleanString(40),
  orderCode: optionalCleanString(80),
  isStandard: z.boolean().optional().default(false),
  productNotes: optionalCleanString(500),
  useDefaultProductNotes: z.boolean().optional().default(false),
  notes: optionalCleanString(500),
});

export const confirmImportSchema = z.object({
  rows: z
    .array(importDeliveryRowSchema)
    .min(1, 'Informe ao menos uma entrega válida para confirmar a importação.')
    .max(200, 'O limite por importação é de 200 entregas.'),
});

export type CreateDeliveryInput = z.infer<typeof createDeliverySchema>;
export type UpdateDeliveryInput = z.infer<typeof updateDeliverySchema>;
export type ListDeliveriesQuery = z.infer<typeof listDeliveriesQuerySchema>;
export type ImportDeliveryRowInput = z.infer<typeof importDeliveryRowSchema>;
export type ConfirmImportInput = z.infer<typeof confirmImportSchema>;
