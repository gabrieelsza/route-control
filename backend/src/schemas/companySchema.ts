import { z } from 'zod';

const optionalTrimmedString = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo de ${max} caracteres.`)
    .optional()
    .transform((v) => (v === '' ? undefined : v));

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

export const updateCompanySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Nome da empresa deve ter pelo menos 2 caracteres.')
      .max(120, 'Nome da empresa deve ter no máximo 120 caracteres.')
      .optional(),
    document: nullableTrimmedString(40),
    defaultOriginAddress: nullableTrimmedString(250),
    defaultOriginLat: z.number().min(-90).max(90).nullable().optional(),
    defaultOriginLng: z.number().min(-180).max(180).nullable().optional(),
    defaultProductNotes: nullableTrimmedString(500),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.document !== undefined ||
      data.defaultOriginAddress !== undefined ||
      data.defaultOriginLat !== undefined ||
      data.defaultOriginLng !== undefined ||
      data.defaultProductNotes !== undefined,
    { message: 'Informe ao menos um campo para atualização.' }
  );

export const createManagerSchema = z.object({
  name: z
    .string({ required_error: 'Nome do gestor é obrigatório.' })
    .trim()
    .min(2, 'Nome deve ter pelo menos 2 caracteres.')
    .max(120, 'Nome deve ter no máximo 120 caracteres.'),
  email: z
    .string({ required_error: 'E-mail é obrigatório.' })
    .trim()
    .email('Informe um e-mail válido.')
    .transform((v) => v.toLowerCase()),
  password: z
    .string({ required_error: 'Senha é obrigatória.' })
    .min(6, 'A senha deve ter no mínimo 6 caracteres.')
    .max(128, 'A senha deve ter no máximo 128 caracteres.'),
  phone: optionalTrimmedString(30),
});

export const updateManagerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Nome deve ter pelo menos 2 caracteres.')
      .max(120, 'Nome deve ter no máximo 120 caracteres.')
      .optional(),
    phone: nullableTrimmedString(30),
    active: z.boolean().optional(),
    password: z
      .string()
      .min(6, 'A nova senha deve ter no mínimo 6 caracteres.')
      .max(128, 'A senha deve ter no máximo 128 caracteres.')
      .optional()
      .or(z.literal('').transform(() => undefined)),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.phone !== undefined ||
      data.active !== undefined ||
      data.password !== undefined,
    { message: 'Informe ao menos um campo para atualização.' }
  );

export type UpdateCompanyInput = z.infer<typeof updateCompanySchema>;
export type CreateManagerInput = z.infer<typeof createManagerSchema>;
export type UpdateManagerInput = z.infer<typeof updateManagerSchema>;
