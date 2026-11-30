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

export const createTenantSchema = z.object({
  name: z
    .string({ required_error: 'Nome da empresa é obrigatório.' })
    .trim()
    .min(2, 'Nome da empresa deve ter pelo menos 2 caracteres.')
    .max(120, 'Nome da empresa deve ter no máximo 120 caracteres.'),
  document: optionalTrimmedString(40),
  defaultOriginAddress: optionalTrimmedString(250),
  manager: z.object({
    name: z
      .string({ required_error: 'Nome do gestor inicial é obrigatório.' })
      .trim()
      .min(2, 'Nome do gestor deve ter pelo menos 2 caracteres.')
      .max(120, 'Nome do gestor deve ter no máximo 120 caracteres.'),
    email: z
      .string({ required_error: 'E-mail do gestor inicial é obrigatório.' })
      .trim()
      .email('Informe um e-mail válido para o gestor inicial.')
      .transform((v) => v.toLowerCase()),
    password: z
      .string({ required_error: 'Senha do gestor inicial é obrigatória.' })
      .min(6, 'A senha do gestor deve ter no mínimo 6 caracteres.')
      .max(128, 'A senha deve ter no máximo 128 caracteres.'),
    phone: optionalTrimmedString(30),
  }),
});

export const updateTenantSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Nome da empresa deve ter pelo menos 2 caracteres.')
      .max(120, 'Nome da empresa deve ter no máximo 120 caracteres.')
      .optional(),
    document: nullableTrimmedString(40),
    defaultOriginAddress: nullableTrimmedString(250),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.document !== undefined ||
      data.defaultOriginAddress !== undefined,
    { message: 'Informe ao menos um campo para atualização.' }
  );

export const updateTenantStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'SUSPENDED'], {
    errorMap: () => ({ message: 'Status deve ser ACTIVE ou SUSPENDED.' }),
  }),
});

export type CreateTenantInput = z.infer<typeof createTenantSchema>;
export type UpdateTenantInput = z.infer<typeof updateTenantSchema>;
export type UpdateTenantStatusInput = z.infer<typeof updateTenantStatusSchema>;
