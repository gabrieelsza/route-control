import { z } from 'zod';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const dashboardTodayQuerySchema = z.object({
  date: z
    .string()
    .trim()
    .regex(isoDateRegex, 'A data deve estar no formato YYYY-MM-DD.')
    .optional(),
});

export const historyRoutesQuerySchema = z.object({
  dateFrom: z
    .string()
    .trim()
    .regex(isoDateRegex, 'A data inicial deve estar no formato YYYY-MM-DD.')
    .optional(),
  dateTo: z
    .string()
    .trim()
    .regex(isoDateRegex, 'A data final deve estar no formato YYYY-MM-DD.')
    .optional(),
  driverId: z.string().trim().min(1).optional(),
});

export type DashboardTodayQuery = z.infer<typeof dashboardTodayQuerySchema>;
export type HistoryRoutesQuery = z.infer<typeof historyRoutesQuerySchema>;
