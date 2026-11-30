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

export const listDriversQuerySchema = z.object({
  active: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
  search: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => (v === '' ? undefined : v)),
});

export const createDriverSchema = z.object({
  name: z
    .string({ required_error: 'Nome do motorista é obrigatório.' })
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
  vehicleInfo: optionalTrimmedString(120),
});

export const updateDriverSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Nome deve ter pelo menos 2 caracteres.')
      .max(120, 'Nome deve ter no máximo 120 caracteres.')
      .optional(),
    phone: nullableTrimmedString(30),
    vehicleInfo: nullableTrimmedString(120),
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
      data.vehicleInfo !== undefined ||
      data.password !== undefined,
    { message: 'Informe ao menos um campo para atualização.' }
  );

export const updateDriverStatusSchema = z.object({
  active: z.boolean({ required_error: 'Campo active (boolean) é obrigatório.' }),
});

export type ListDriversQuery = z.infer<typeof listDriversQuerySchema>;
export type CreateDriverInput = z.infer<typeof createDriverSchema>;
export type UpdateDriverInput = z.infer<typeof updateDriverSchema>;
export type UpdateDriverStatusInput = z.infer<typeof updateDriverStatusSchema>;
