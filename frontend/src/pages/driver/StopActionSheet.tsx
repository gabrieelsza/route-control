import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Check, RotateCcw, X } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { MonoLabel } from '../../components/ui/MonoLabel';
import { useModalIsolation } from '../../hooks/useModalIsolation';
import type {
  CompleteStopPayload,
  DriverRouteStop,
  FailStopPayload,
  FailureReasonCode,
  RevertStopPayload,
} from '../../types/api';

export type StopActionMode = 'complete' | 'fail' | 'revert';

export const FAILURE_REASON_OPTIONS: Array<{ code: FailureReasonCode; label: string }> = [
  { code: 'RECIPIENT_ABSENT', label: 'Destinatário ausente' },
  { code: 'ADDRESS_NOT_FOUND', label: 'Endereço não encontrado' },
  { code: 'REFUSED', label: 'Recusa no recebimento' },
  { code: 'ESTABLISHMENT_CLOSED', label: 'Estabelecimento fechado' },
  { code: 'OTHER', label: 'Outro' },
];

interface StopActionSheetProps {
  stop: DriverRouteStop | null;
  mode: StopActionMode | null;
  isSubmitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onConfirmComplete: (stopId: string, payload: CompleteStopPayload) => void;
  onConfirmFail: (stopId: string, payload: FailStopPayload) => void;
  onConfirmRevert: (stopId: string, payload: RevertStopPayload) => void;
}

export function StopActionSheet({
  stop,
  mode,
  isSubmitting,
  errorMessage,
  onClose,
  onConfirmComplete,
  onConfirmFail,
  onConfirmRevert,
}: StopActionSheetProps) {
  const [receiverName, setReceiverName] = useState('');
  const [executionNotes, setExecutionNotes] = useState('');
  const [failureReason, setFailureReason] = useState<FailureReasonCode | ''>('');
  const [revertTarget, setRevertTarget] = useState<'PENDING' | 'COMPLETED' | 'FAILED'>('PENDING');
  const [localError, setLocalError] = useState<string | null>(null);
  const [isScrolled, setIsScrolled] = useState(false);

  const portalHostRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const scrollBodyRef = useRef<HTMLDivElement>(null);
  const isOpen = Boolean(stop && mode);

  useModalIsolation(isOpen, dialogRef, portalHostRef);

  const handleScroll = useCallback(() => {
    const el = scrollBodyRef.current;
    if (!el) return;
    const nextScrolled = el.scrollTop > 4;
    setIsScrolled((prev) => (prev === nextScrolled ? prev : nextScrolled));
  }, []);

  useEffect(() => {
    if (!stop || !mode) {
      setIsScrolled(false);
      return;
    }
    setLocalError(null);
    setReceiverName(stop.receiverName ?? '');
    setExecutionNotes(stop.executionNotes ?? '');
    setFailureReason(
      (FAILURE_REASON_OPTIONS.some((o) => o.code === stop.failureReason)
        ? (stop.failureReason as FailureReasonCode)
        : '') || ''
    );
    if (mode === 'revert') {
      setRevertTarget('PENDING');
    }
  }, [stop, mode]);

  if (!stop || !mode) return null;

  const isRetryComplete = mode === 'complete' && stop.status === 'FAILED';
  const showReasonPicker = mode === 'fail' || (mode === 'revert' && revertTarget === 'FAILED');
  const notesRequired = showReasonPicker && failureReason === 'OTHER';

  const sheetTitle =
    mode === 'complete'
      ? isRetryComplete
        ? 'Confirmar nova tentativa'
        : 'Confirmar entrega'
      : mode === 'fail'
        ? 'Registrar ocorrência'
        : 'Corrigir status da entrega';

  const sheetTag = `PARADA #${String(stop.sequenceOrder).padStart(2, '0')}`;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!stop) return;
    setLocalError(null);

    if (mode === 'complete') {
      onConfirmComplete(stop.id, {
        receiverName: receiverName.trim() || null,
        executionNotes: executionNotes.trim() || null,
      });
      return;
    }

    if (mode === 'fail') {
      if (!failureReason) {
        setLocalError('Selecione um motivo padronizado para registrar a ocorrência.');
        return;
      }
      if (failureReason === 'OTHER' && executionNotes.trim().length < 3) {
        setLocalError('Para o motivo "Outro", informe uma observação com pelo menos 3 caracteres.');
        return;
      }
      onConfirmFail(stop.id, {
        failureReason,
        executionNotes: executionNotes.trim() || null,
      });
      return;
    }

    // mode === 'revert'
    if (revertTarget === 'FAILED') {
      if (!failureReason) {
        setLocalError('Selecione um motivo padronizado para alterar para Não Realizada.');
        return;
      }
      if (failureReason === 'OTHER' && executionNotes.trim().length < 3) {
        setLocalError('Para o motivo "Outro", informe uma observação com pelo menos 3 caracteres.');
        return;
      }
    }

    onConfirmRevert(stop.id, {
      targetStatus: revertTarget,
      failureReason: revertTarget === 'FAILED' ? (failureReason as FailureReasonCode) : null,
      receiverName: revertTarget === 'COMPLETED' ? receiverName.trim() || null : null,
      executionNotes: revertTarget === 'PENDING' ? executionNotes.trim() || null : executionNotes.trim() || null,
    });
  }

  const displayError = localError || errorMessage;

  const sheetContent = (
    <div
      ref={portalHostRef}
      data-modal-portal="true"
      data-theme="cream"
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-[3px] p-0 sm:p-4 overflow-hidden overscroll-none modal-backdrop-enter"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          e.preventDefault();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={sheetTitle}
        tabIndex={-1}
        className="w-full max-w-lg max-h-[92dvh] flex flex-col overflow-hidden bg-[var(--bg-surface)] text-[var(--fg-primary)] shadow-[var(--shadow-modal)] rounded-t-[12px] sm:rounded-[10px] focus:outline-none sheet-dialog-enter"
      >
        <div
          className={`shrink-0 flex items-start justify-between gap-3 px-5 pt-5 pb-3 border-b transition-colors duration-150 ${
            isScrolled ? 'border-[var(--border-rule)]' : 'border-transparent'
          }`}
        >
          <div className="min-w-0">
            <MonoLabel
              dotColor={mode === 'fail' ? 'red' : mode === 'complete' ? 'green' : 'amber'}
              className="text-[12px]"
            >
              {sheetTag}
            </MonoLabel>
            <h2 className="mt-1 text-xl font-bold uppercase leading-tight">{sheetTitle}</h2>
            <p className="mt-1 text-sm font-bold truncate">{stop.delivery.recipientName}</p>
            <p className="text-xs text-[var(--fg-muted)] break-words">
              {stop.delivery.addressText}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Fechar painel de ação"
            title="Fechar"
            className="h-[40px] px-3 rounded-[4px] bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] inline-flex items-center justify-center gap-1.5 font-mono-tech text-[11px] text-[var(--fg-primary)] hover:opacity-85 active:scale-[0.97] transition-[opacity,transform] duration-150 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
          >
            <X className="w-4 h-4" />
            <span>Fechar</span>
          </button>
        </div>

        <div
          ref={scrollBodyRef}
          onScroll={handleScroll}
          data-modal-scroll-body="true"
          className="flex-1 min-h-0 overflow-y-auto modal-scroll px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))]"
        >
        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'complete' && (
            <>
              <Button
                type="submit"
                variant="primary"
                className="w-full"
                disabled={isSubmitting}
              >
                <Check className="w-4 h-4" />
                {isSubmitting ? 'CONFIRMANDO...' : 'CONFIRMAR ENTREGA AGORA'}
              </Button>

              <p className="text-xs text-[var(--fg-muted)]">
                Data e hora serão gravadas automaticamente. Os campos abaixo são opcionais.
              </p>

              <div className="space-y-3 pt-1">
                <div>
                  <label
                    htmlFor="driver-receiver-name"
                    className="block font-mono-tech text-[12px] text-[var(--fg-primary)] mb-1.5"
                  >
                    QUEM RECEBEU (OPCIONAL)
                  </label>
                  <input
                    id="driver-receiver-name"
                    type="text"
                    value={receiverName}
                    onChange={(e) => setReceiverName(e.target.value)}
                    placeholder="Ex.: Maria (portaria)"
                    maxLength={120}
                    className="w-full h-[46px] px-3.5 rounded-[4px] bg-[var(--input-bg)] text-[var(--fg-primary)] border border-[var(--border-rule)] text-base focus:outline-none focus:border-[var(--fg-primary)]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="driver-complete-notes"
                    className="block font-mono-tech text-[12px] text-[var(--fg-primary)] mb-1.5"
                  >
                    OBSERVAÇÃO (OPCIONAL)
                  </label>
                  <textarea
                    id="driver-complete-notes"
                    rows={2}
                    value={executionNotes}
                    onChange={(e) => setExecutionNotes(e.target.value)}
                    placeholder="Ex.: Entregue na recepção sem avarias"
                    maxLength={500}
                    className="w-full px-3.5 py-2.5 rounded-[4px] bg-[var(--input-bg)] text-[var(--fg-primary)] border border-[var(--border-rule)] text-base focus:outline-none focus:border-[var(--fg-primary)]"
                  />
                </div>
              </div>
            </>
          )}

          {mode === 'revert' && (
            <div className="space-y-3">
              <p className="text-xs text-[var(--fg-muted)]">
                Selecione o novo status desta parada. Toda correção fica registrada com data e hora no histórico gerencial.
              </p>

              <div className="grid grid-cols-1 gap-2" role="radiogroup" aria-label="Novo status da parada">
                {(
                  [
                    {
                      value: 'PENDING' as const,
                      label: 'Voltar para Pendente',
                      desc: 'Desfaz a marcação atual e reabre a parada na rota',
                    },
                    {
                      value: 'COMPLETED' as const,
                      label: 'Alterar para Concluída',
                      desc: 'Marca a entrega como realizada com horário atual',
                    },
                    {
                      value: 'FAILED' as const,
                      label: 'Alterar para Não Realizada',
                      desc: 'Registra ocorrência com motivo padronizado',
                    },
                  ] as const
                )
                  .filter((opt) => opt.value !== stop.status)
                  .map((opt) => {
                    const selected = revertTarget === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => {
                          setRevertTarget(opt.value);
                          setLocalError(null);
                        }}
                        className={`w-full min-h-[50px] px-3.5 py-2.5 text-left rounded-[4px] border cursor-pointer transition-colors ${
                          selected
                            ? 'bg-[var(--fg-primary)] text-[var(--bg-canvas)] border-[var(--fg-primary)]'
                            : 'bg-[var(--bg-surface)] text-[var(--fg-primary)] border-[var(--border-rule)]'
                        }`}
                      >
                        <p className="font-mono-tech text-[12px]">{opt.label}</p>
                        <p
                          className={`text-xs mt-0.5 ${
                            selected ? 'opacity-80' : 'text-[var(--fg-muted)]'
                          }`}
                        >
                          {opt.desc}
                        </p>
                      </button>
                    );
                  })}
              </div>

              {revertTarget === 'COMPLETED' && (
                <div>
                  <label
                    htmlFor="revert-receiver-name"
                    className="block font-mono-tech text-[12px] text-[var(--fg-primary)] mb-1.5"
                  >
                    QUEM RECEBEU (OPCIONAL)
                  </label>
                  <input
                    id="revert-receiver-name"
                    type="text"
                    value={receiverName}
                    onChange={(e) => setReceiverName(e.target.value)}
                    placeholder="Nome de quem recebeu"
                    maxLength={120}
                    className="w-full h-[46px] px-3.5 rounded-[4px] bg-[var(--input-bg)] text-[var(--fg-primary)] border border-[var(--border-rule)] text-base focus:outline-none focus:border-[var(--fg-primary)]"
                  />
                </div>
              )}
            </div>
          )}

          {showReasonPicker && (
            <div className="space-y-2.5">
              <p className="font-mono-tech text-[12px] text-[var(--fg-primary)]">
                MOTIVO DA OCORRÊNCIA (OBRIGATÓRIO)
              </p>

              <div className="grid grid-cols-1 gap-2" role="radiogroup" aria-label="Motivo da ocorrência">
                {FAILURE_REASON_OPTIONS.map((option) => {
                  const selected = failureReason === option.code;
                  return (
                    <button
                      key={option.code}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => {
                        setFailureReason(option.code);
                        setLocalError(null);
                      }}
                      className={`w-full min-h-[50px] px-3.5 py-2.5 rounded-[4px] border text-left flex items-center justify-between gap-2 cursor-pointer ${
                        selected
                          ? 'bg-[var(--fg-primary)] text-[var(--bg-canvas)] border-[var(--fg-primary)]'
                          : 'bg-[var(--bg-surface)] text-[var(--fg-primary)] border-[var(--border-rule)]'
                      }`}
                    >
                      <span className="text-sm font-bold">{option.label}</span>
                      <span className="font-mono-tech text-[11px] inline-flex items-center gap-1">
                        {selected ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            SELECIONADO
                          </>
                        ) : (
                          'ESCOLHER'
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {(mode === 'fail' || mode === 'revert') && (
            <div>
              <label
                htmlFor="driver-execution-notes"
                className="block font-mono-tech text-[12px] text-[var(--fg-primary)] mb-1.5"
              >
                {notesRequired ? 'OBSERVAÇÃO (OBRIGATÓRIA PARA "OUTRO")' : 'OBSERVAÇÃO (OPCIONAL)'}
              </label>
              <textarea
                id="driver-execution-notes"
                rows={3}
                value={executionNotes}
                onChange={(e) => {
                  setExecutionNotes(e.target.value);
                  if (localError) setLocalError(null);
                }}
                placeholder={
                  notesRequired
                    ? 'Descreva o ocorrido (mínimo 3 caracteres)...'
                    : mode === 'revert'
                      ? 'Ex.: Marcada por engano na parada anterior'
                      : 'Detalhes adicionais sobre a tentativa...'
                }
                maxLength={500}
                className="w-full px-3.5 py-2.5 rounded-[4px] bg-[var(--input-bg)] text-[var(--fg-primary)] border border-[var(--border-rule)] text-base focus:outline-none focus:border-[var(--fg-primary)]"
              />
            </div>
          )}

          {displayError && (
            <div
              role="alert"
              className="p-3 rounded-[4px] border border-[#ff0000] bg-[var(--bg-surface)] text-sm text-[#ff0000] flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{displayError}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            {mode !== 'complete' && (
              <Button
                type="submit"
                variant="primary"
                className="w-full"
                disabled={isSubmitting}
              >
                {mode === 'fail' ? (
                  <>
                    <AlertTriangle className="w-4 h-4" />
                    {isSubmitting ? 'SALVANDO...' : 'REGISTRAR NÃO REALIZADA'}
                  </>
                ) : (
                  <>
                    <RotateCcw className="w-4 h-4" />
                    {isSubmitting ? 'SALVANDO...' : 'SALVAR CORREÇÃO'}
                  </>
                )}
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              className="w-full sm:w-auto"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancelar
            </Button>
          </div>
        </form>
        </div>
      </div>
    </div>
  );

  return createPortal(sheetContent, document.body);
}
