import { AppError } from './errors.js';

export type RouteStatus = 'DRAFT' | 'PUBLISHED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

const ALLOWED_TRANSITIONS: Record<RouteStatus, RouteStatus[]> = {
  DRAFT: ['PUBLISHED', 'CANCELLED'],
  PUBLISHED: ['DRAFT', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'],
  IN_PROGRESS: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
};

const STATUS_LABELS: Record<RouteStatus, string> = {
  DRAFT: 'Rascunho',
  PUBLISHED: 'Liberada',
  IN_PROGRESS: 'Em Andamento',
  COMPLETED: 'Concluída',
  CANCELLED: 'Cancelada',
};

/**
 * RN-009: Máquina de estados explícita do ciclo de vida da rota.
 */
export function canTransitionRouteStatus(from: string, to: RouteStatus): boolean {
  const allowed = ALLOWED_TRANSITIONS[from as RouteStatus];
  if (!allowed) {
    return false;
  }
  return allowed.includes(to);
}

export function assertRouteTransition(
  currentStatus: string,
  targetStatus: RouteStatus,
  customMessage?: string
): void {
  if (!canTransitionRouteStatus(currentStatus, targetStatus)) {
    const fromLabel = STATUS_LABELS[currentStatus as RouteStatus] ?? currentStatus;
    const toLabel = STATUS_LABELS[targetStatus] ?? targetStatus;
    throw new AppError(
      409,
      'INVALID_ROUTE_TRANSITION',
      customMessage ??
        `Não é permitido alterar o status da rota de "${fromLabel}" para "${toLabel}".`
    );
  }
}
