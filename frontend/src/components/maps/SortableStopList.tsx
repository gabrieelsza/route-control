import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowUp, GripVertical, Lock, MapPinOff, Trash2 } from 'lucide-react';
import type { RouteStopDetail } from '../../types/api';
import { formatFailureReason, formatTimeBR } from '../../utils/formatters';
import { StatusBadge } from '../ui/StatusBadge';

interface SortableStopListProps {
  stops: RouteStopDetail[];
  canReorder: boolean;
  canRemove: boolean;
  isBusy: boolean;
  onReorder: (orderedStopIds: string[]) => void;
  onRemoveStop?: (stopId: string) => void;
}

interface SortableStopRowProps {
  stop: RouteStopDetail;
  index: number;
  total: number;
  canReorder: boolean;
  canRemove: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  isBusy: boolean;
  onMove: (fromIndex: number, toIndex: number) => void;
  onRemove?: (stopId: string) => void;
}

function SortableStopRow({
  stop,
  index,
  canReorder,
  canRemove,
  canMoveUp,
  canMoveDown,
  isBusy,
  onMove,
  onRemove,
}: SortableStopRowProps) {
  const isLocked = stop.status === 'COMPLETED';
  const draggable = canReorder && !isLocked && !isBusy;

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: stop.id,
    disabled: !draggable,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 20 : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-testid={`route-stop-row-${stop.id}`}
      className={`py-3.5 px-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
        isDragging
          ? 'bg-[var(--bg-surface)] border border-[var(--fg-primary)] rounded-[4px]'
          : 'hover:bg-[var(--border-faint)]'
      }`}
    >
      <div className="flex items-start gap-3 min-w-0 flex-1">
        {/* Alça de arraste ou cadeado para paradas concluídas (RN-008 / RN-011) */}
        <div className="pt-0.5 shrink-0">
          {isLocked ? (
            <span
              title="Parada concluída — posição travada"
              className="w-[28px] h-[28px] rounded-[4px] border border-[#2f7d4c]/50 inline-flex items-center justify-center text-[#2f7d4c]"
            >
              <Lock className="w-3.5 h-3.5" />
            </span>
          ) : canReorder ? (
            <button
              type="button"
              disabled={isBusy}
              aria-label={`Arrastar parada ${stop.sequenceOrder} (${stop.delivery.recipientName})`}
              className="w-[28px] h-[28px] rounded-[4px] border border-[var(--border-rule)] inline-flex items-center justify-center text-[var(--fg-muted)] hover:text-[var(--fg-primary)] cursor-grab active:cursor-grabbing disabled:opacity-40"
              {...attributes}
              {...listeners}
            >
              <GripVertical className="w-3.5 h-3.5" />
            </button>
          ) : null}
        </div>

        {/* Número da sequência */}
        <div className="w-[34px] h-[34px] rounded-[4px] border border-[var(--border-rule)] bg-[var(--bg-surface)] shrink-0 flex items-center justify-center font-mono-tech text-xs font-bold text-[var(--fg-primary)]">
          {String(stop.sequenceOrder).padStart(2, '0')}
        </div>

        {/* Dados da entrega */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-[var(--fg-primary)] truncate">
              {stop.delivery.recipientName}
            </p>
            {stop.delivery.orderCode && (
              <span className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded-[4px] border border-[var(--border-rule)] text-[var(--fg-muted)]">
                {stop.delivery.orderCode}
              </span>
            )}
            {isLocked && (
              <span className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded-[4px] border border-[#2f7d4c]/60 text-[#2f7d4c]">
                [ TRAVADA ]
              </span>
            )}
            {!isLocked && stop.status !== 'PENDING' && <StatusBadge status={stop.status} />}
            {!stop.delivery.geocoded && (
              <span className="font-mono-tech text-[10px] inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[4px] border border-[#c98a1a]/60 text-[#c98a1a]">
                <MapPinOff className="w-3 h-3" />
                SEM COORDENADAS
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-[var(--fg-muted)]">{stop.delivery.addressText}</p>
          {(stop.delivery.recipientPhone || stop.delivery.notes) && (
            <p className="mt-1 text-[11px] text-[var(--fg-muted)]">
              {[stop.delivery.recipientPhone, stop.delivery.notes].filter(Boolean).join(' · ')}
            </p>
          )}
          {stop.status === 'COMPLETED' && (
            <p className="mt-1.5 font-mono-tech text-[11px] text-[#2f7d4c]">
              {[
                stop.completedByDriverName ? `CONCLUÍDA POR ${stop.completedByDriverName}` : 'CONCLUÍDA',
                stop.executedAt ? `ÀS ${formatTimeBR(stop.executedAt)}` : null,
                stop.receiverName ? `RECEBEDOR: ${stop.receiverName}` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}
          {stop.status === 'FAILED' && (
            <p className="mt-1.5 font-mono-tech text-[11px] text-[#ff0000]">
              {[
                `OCORRÊNCIA: ${formatFailureReason(stop.failureReason)}`,
                stop.executedAt ? `ÀS ${formatTimeBR(stop.executedAt)}` : null,
                stop.executionNotes ? stop.executionNotes : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}
        </div>
      </div>

      {/* Controles explícitos ↑ / ↓ (TRD §3.3 / ADR-004) e remoção em rascunho */}
      <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
        {canReorder && !isLocked && (
          <>
            <button
              type="button"
              disabled={!canMoveUp || isBusy}
              onClick={() => onMove(index, index - 1)}
              aria-label={`Mover parada ${stop.sequenceOrder} para cima`}
              title="Subir na sequência"
              className="w-[34px] h-[34px] rounded-[4px] border border-[var(--border-rule)] inline-flex items-center justify-center text-[var(--fg-primary)] hover:bg-[var(--border-faint)] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!canMoveDown || isBusy}
              onClick={() => onMove(index, index + 1)}
              aria-label={`Mover parada ${stop.sequenceOrder} para baixo`}
              title="Descer na sequência"
              className="w-[34px] h-[34px] rounded-[4px] border border-[var(--border-rule)] inline-flex items-center justify-center text-[var(--fg-primary)] hover:bg-[var(--border-faint)] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
          </>
        )}

        {canRemove && !isLocked && onRemove && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onRemove(stop.id)}
            aria-label={`Remover parada ${stop.sequenceOrder} da rota`}
            title="Remover da rota (devolve entrega para Pendente)"
            className="w-[34px] h-[34px] rounded-[4px] border border-[#ff0000]/40 inline-flex items-center justify-center text-[#ff0000] hover:bg-[#ff0000]/10 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}

export function SortableStopList({
  stops,
  canReorder,
  canRemove,
  isBusy,
  onReorder,
  onRemoveStop,
}: SortableStopListProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  function commitMove(oldIndex: number, newIndex: number) {
    if (oldIndex === newIndex || newIndex < 0 || newIndex >= stops.length) {
      return;
    }
    const moving = stops[oldIndex];
    const target = stops[newIndex];
    // RN-008 / RN-011: não permite mover parada COMPLETED nem deslocar uma COMPLETED
    if (!moving || !target || moving.status === 'COMPLETED' || target.status === 'COMPLETED') {
      return;
    }

    const nextStops = arrayMove(stops, oldIndex, newIndex);
    // Segurança extra: garante que nenhuma parada COMPLETED mudou de índice
    for (let i = 0; i < stops.length; i++) {
      if (stops[i].status === 'COMPLETED' && nextStops[i].id !== stops[i].id) {
        return;
      }
    }

    onReorder(nextStops.map((s) => s.id));
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) {
      return;
    }
    const oldIndex = stops.findIndex((s) => s.id === active.id);
    const newIndex = stops.findIndex((s) => s.id === over.id);
    if (oldIndex === -1 || newIndex === -1) {
      return;
    }
    commitMove(oldIndex, newIndex);
  }

  if (stops.length === 0) {
    return (
      <div className="ruled-top ruled-bottom py-10 text-center">
        <p className="font-mono-tech text-xs text-[var(--fg-muted)]">
          NENHUMA PARADA VINCULADA A ESTA ROTA.
        </p>
        <p className="mt-1.5 text-sm text-[var(--fg-muted)]">
          Adicione entregas disponíveis para calcular a sequência otimizada e liberar ao motorista.
        </p>
      </div>
    );
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={stops.map((s) => s.id)} strategy={verticalListSortingStrategy}>
        <div className="divide-y divide-[var(--border-rule)] ruled-top ruled-bottom">
          {stops.map((stop, idx) => {
            const prevStop = idx > 0 ? stops[idx - 1] : null;
            const nextStop = idx < stops.length - 1 ? stops[idx + 1] : null;
            const canMoveUp = Boolean(prevStop && prevStop.status !== 'COMPLETED');
            const canMoveDown = Boolean(nextStop && nextStop.status !== 'COMPLETED');

            return (
              <SortableStopRow
                key={stop.id}
                stop={stop}
                index={idx}
                total={stops.length}
                canReorder={canReorder}
                canRemove={canRemove}
                canMoveUp={canMoveUp}
                canMoveDown={canMoveDown}
                isBusy={isBusy}
                onMove={commitMove}
                onRemove={onRemoveStop}
              />
            );
          })}
        </div>
      </SortableContext>
    </DndContext>
  );
}
