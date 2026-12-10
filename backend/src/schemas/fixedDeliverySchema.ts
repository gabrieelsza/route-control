import { z } from 'zod';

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

export const createFixedDeliverySchema = z.object({
  recipientName: z
    .string({ required_error: 'Informe o nome da unidade / destinatário.' })
    .trim()
    .min(2, 'O nome da unidade deve ter pelo menos 2 caracteres.')
    .max(160, 'O nome da unidade deve ter no máximo 160 caracteres.'),
  region: optionalCleanString(100),
  addressText: z
    .string({ required_error: 'Informe o endereço da entrega fixa.' })
    .trim()
    .min(5, 'O endereço deve ter pelo menos 5 caracteres.')
    .max(300, 'O endereço deve ter no máximo 300 caracteres.'),
  recipientPhone: optionalCleanString(40),
  orderCode: optionalCleanString(80),
  isStandard: z.boolean().optional().default(true),
  productNotes: optionalCleanString(500),
  notes: optionalCleanString(500),
  active: z.boolean().optional().default(true),
});

export const updateFixedDeliverySchema = z.object({
  recipientName: z
    .string()
    .trim()
    .min(2, 'O nome da unidade deve ter pelo menos 2 caracteres.')
    .max(160)
    .optional(),
  region: optionalCleanString(100),
  addressText: z
    .string()
    .trim()
    .min(5, 'O endereço deve ter pelo menos 5 caracteres.')
    .max(300)
    .optional(),
  recipientPhone: optionalCleanString(40),
  orderCode: optionalCleanString(80),
  isStandard: z.boolean().optional(),
  productNotes: optionalCleanString(500),
  notes: optionalCleanString(500),
  active: z.boolean().optional(),
});

export const listFixedDeliveriesQuerySchema = z.object({
  search: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined)),
  region: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined)),
  activeOnly: z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .optional()
    .transform((val) => {
      if (val === undefined) return undefined;
      return val === true || val === 'true' || val === '1';
    }),
});

export type CreateFixedDeliveryInput = z.infer<typeof createFixedDeliverySchema>;
export type UpdateFixedDeliveryInput = z.infer<typeof updateFixedDeliverySchema>;
export type ListFixedDeliveriesQuery = z.infer<typeof listFixedDeliveriesQuerySchema>;
