import { z } from 'zod';

export const FAILURE_REASONS = [
  'RECIPIENT_ABSENT',
  'ADDRESS_NOT_FOUND',
  'REFUSED',
  'ESTABLISHMENT_CLOSED',
  'OTHER',
] as const;

export type FailureReason = (typeof FAILURE_REASONS)[number];

export const FAILURE_REASON_LABELS: Record<FailureReason, string> = {
  RECIPIENT_ABSENT: 'Destinatário ausente',
  ADDRESS_NOT_FOUND: 'Endereço não encontrado',
  REFUSED: 'Recusa no recebimento',
  ESTABLISHMENT_CLOSED: 'Estabelecimento fechado',
  OTHER: 'Outro',
};

const optionalShortText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo de ${max} caracteres.`)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null));

/**
 * RF-014 / RN-014:
 * Confirmação de entrega concluída (campos de recebedor e observação opcionais).
 */
export const completeStopSchema = z.object({
  receiverName: optionalShortText(120),
  executionNotes: optionalShortText(500),
});

/**
 * RF-015 / RN-014:
 * Registro de ocorrência (motivo padronizado obrigatório; se OTHER, observação obrigatória).
 */
export const failStopSchema = z
  .object({
    failureReason: z.enum(FAILURE_REASONS, {
      errorMap: () => ({ message: 'Selecione um motivo padronizado de ocorrência.' }),
    }),
    executionNotes: optionalShortText(500),
  })
  .superRefine((data, ctx) => {
    if (
      data.failureReason === 'OTHER' &&
      (!data.executionNotes || data.executionNotes.trim().length < 3)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['executionNotes'],
        message: 'Para o motivo "Outro", informe uma observação com pelo menos 3 caracteres.',
      });
    }
  });

/**
 * RF-016 / RN-015:
 * Correção ou reversão de status de uma parada enquanto a rota estiver IN_PROGRESS.
 */
export const revertStopSchema = z
  .object({
    targetStatus: z.enum(['PENDING', 'COMPLETED', 'FAILED'], {
      errorMap: () => ({ message: 'Status de destino inválido para correção.' }),
    }),
    failureReason: z
      .enum(FAILURE_REASONS, {
        errorMap: () => ({ message: 'Motivo de ocorrência inválido.' }),
      })
      .optional()
      .nullable(),
    receiverName: optionalShortText(120),
    executionNotes: optionalShortText(500),
  })
  .superRefine((data, ctx) => {
    if (data.targetStatus === 'FAILED') {
      if (!data.failureReason) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['failureReason'],
          message: 'Selecione um motivo padronizado ao alterar a parada para Não Realizada.',
        });
      } else if (
        data.failureReason === 'OTHER' &&
        (!data.executionNotes || data.executionNotes.trim().length < 3)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['executionNotes'],
          message: 'Para o motivo "Outro", informe uma observação com pelo menos 3 caracteres.',
        });
      }
    }
  });

export const startRouteSchema = z
  .object({
    trackingConsent: z.enum(['GRANTED', 'DENIED']).optional(),
  })
  .optional()
  .default({});

export type StartRouteInput = z.infer<typeof startRouteSchema>;
export type CompleteStopInput = z.infer<typeof completeStopSchema>;
export type FailStopInput = z.infer<typeof failStopSchema>;
export type RevertStopInput = z.infer<typeof revertStopSchema>;
