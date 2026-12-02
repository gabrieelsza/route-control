import { useState, type ChangeEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Pencil,
  Upload,
  XCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { MonoLabel } from '../../components/ui/MonoLabel';
import { useAuth } from '../../hooks/useAuth';
import { ApiClientError } from '../../services/apiClient';
import { deliveryService } from '../../services/deliveryService';
import type { ImportConfirmRowPayload, ValidatedImportRow } from '../../types/api';
import { MANAGER_NAV_ITEMS } from './managerNav';

interface EditableRowState extends ValidatedImportRow {
  selectedForImport: boolean;
  isEditing: boolean;
  edited: boolean;
}

type PreviewFilter = 'ALL' | 'VALID' | 'INVALID';

export function DeliveryImportPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<EditableRowState[] | null>(null);
  const [previewFilter, setPreviewFilter] = useState<PreviewFilter>('ALL');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [importedCount, setImportedCount] = useState<number | null>(null);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);

  const validateMutation = useMutation({
    mutationFn: (file: File) => deliveryService.validateImport(file),
    onSuccess: (res) => {
      setErrorMessage(null);
      setImportedCount(null);
      setFileName(res.fileName);
      setPreviewFilter('ALL');
      setRows(
        res.rows.map((row) => ({
          ...row,
          selectedForImport: row.valid,
          isEditing: false,
          edited: false,
        }))
      );
    },
    onError: (err) => {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : 'Não foi possível validar a planilha enviada.'
      );
    },
  });

  const confirmMutation = useMutation({
    mutationFn: (payloadRows: ImportConfirmRowPayload[]) =>
      deliveryService.confirmImport(payloadRows),
    onSuccess: async (res) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['deliveries'] }),
        queryClient.invalidateQueries({ queryKey: ['company', 'summary'] }),
      ]);
      setErrorMessage(null);
      setImportedCount(res.createdCount);
      setRows(null);
      setSelectedFile(null);
    },
    onError: (err) => {
      if (err instanceof ApiClientError && err.details && rows) {
        const errorsByRow = new Map<number, string[]>();
        for (const item of err.details) {
          if (item.rowNumber && Array.isArray(item.errors)) {
            errorsByRow.set(item.rowNumber, item.errors);
          }
        }
        if (errorsByRow.size > 0) {
          setRows((prev) =>
            prev
              ? prev.map((r) => {
                  const rowErrors = errorsByRow.get(r.rowNumber);
                  if (!rowErrors) return r;
                  return {
                    ...r,
                    valid: false,
                    errors: rowErrors,
                    isEditing: true,
                  };
                })
              : prev
          );
        }
      }
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : 'Não foi possível confirmar a importação das entregas.'
      );
    },
  });

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    setSelectedFile(file);
    setErrorMessage(null);
    setImportedCount(null);
  }

  async function handleDownloadTemplate() {
    setDownloadingTemplate(true);
    setErrorMessage(null);
    try {
      await deliveryService.downloadTemplate();
    } catch {
      setErrorMessage('Não foi possível baixar o modelo CSV. Tente novamente.');
    } finally {
      setDownloadingTemplate(false);
    }
  }

  function handleValidate() {
    if (!selectedFile) {
      setErrorMessage('Selecione uma planilha .csv ou .xlsx antes de validar.');
      return;
    }
    setErrorMessage(null);
    validateMutation.mutate(selectedFile);
  }

  function updateRowField(
    rowNumber: number,
    field: Exclude<keyof ValidatedImportRow['data'], 'isStandard'>,
    value: string
  ) {
    setRows((prev) =>
      prev
        ? prev.map((row) => {
            if (row.rowNumber !== rowNumber) return row;
            const nextData = {
              ...row.data,
              [field]:
                field === 'recipientName' || field === 'addressText'
                  ? value
                  : value.trim() === ''
                    ? null
                    : value,
            };
            const basicValid =
              nextData.recipientName.trim().length >= 2 && nextData.addressText.trim().length >= 5;
            return {
              ...row,
              data: nextData,
              edited: true,
              selectedForImport: basicValid ? true : row.selectedForImport,
            };
          })
        : prev
    );
  }

  function toggleRowStandard(rowNumber: number, checked: boolean) {
    setRows((prev) =>
      prev
        ? prev.map((row) =>
            row.rowNumber === rowNumber
              ? {
                  ...row,
                  data: { ...row.data, isStandard: checked },
                  edited: true,
                }
              : row
          )
        : prev
    );
  }

  function toggleRowSelection(rowNumber: number) {
    setRows((prev) =>
      prev
        ? prev.map((row) =>
            row.rowNumber === rowNumber
              ? { ...row, selectedForImport: !row.selectedForImport }
              : row
          )
        : prev
    );
  }

  function toggleRowEditing(rowNumber: number) {
    setRows((prev) =>
      prev
        ? prev.map((row) =>
            row.rowNumber === rowNumber ? { ...row, isEditing: !row.isEditing } : row
          )
        : prev
    );
  }

  function handleConfirmSelected(onlyAlreadyValid: boolean) {
    if (!rows) return;
    const chosen = rows.filter((row) =>
      onlyAlreadyValid ? row.valid : row.selectedForImport
    );

    if (chosen.length === 0) {
      setErrorMessage('Nenhuma linha válida selecionada para importação.');
      return;
    }

    setErrorMessage(null);
    confirmMutation.mutate(
      chosen.map((row) => ({
        rowNumber: row.rowNumber,
        recipientName: row.data.recipientName,
        addressText: row.data.addressText,
        recipientPhone: row.data.recipientPhone,
        orderCode: row.data.orderCode,
        isStandard: Boolean(row.data.isStandard),
        productNotes: row.data.productNotes ?? null,
        notes: row.data.notes,
      }))
    );
  }

  const totalCount = rows?.length ?? 0;
  const validCount = rows?.filter((r) => r.valid).length ?? 0;
  const invalidCount = totalCount - validCount;
  const selectedCount = rows?.filter((r) => r.selectedForImport).length ?? 0;
  const hasEditedSelected = rows?.some((r) => r.selectedForImport && r.edited) ?? false;

  const visibleRows = rows
    ? rows.filter((r) => {
        if (previewFilter === 'VALID') return r.valid;
        if (previewFilter === 'INVALID') return !r.valid;
        return true;
      })
    : [];

  return (
    <AppShell
      contextLabel={user?.tenantName ?? 'EMPRESA'}
      sectionTag="IMPORTAÇÃO EM LOTE"
      title="IMPORTAR PLANILHA"
      subtitle="Envie um arquivo CSV ou XLSX. Todas as linhas passam por pré-validação de dados e geocodificação antes de qualquer gravação no sistema."
      navItems={MANAGER_NAV_ITEMS}
      actions={
        <Link
          to="/app/entregas"
          className="font-mono-tech inline-flex items-center justify-center gap-2 rounded-[4px] h-[50px] px-5 text-[11px] bg-[var(--bg-surface)] shadow-[var(--shadow-card)] border border-[var(--border-subtle)] text-[var(--fg-primary)] hover:bg-[var(--bg-surface-elevated)] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar para Entregas
        </Link>
      }
    >
      {importedCount !== null && (
        <div
          role="status"
          className="mb-8 p-6 surface-panel bg-[#2f7d4c]/12 space-y-3"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-[#2f7d4c]" />
            <MonoLabel dotColor="green">IMPORTAÇÃO CONCLUÍDA</MonoLabel>
          </div>
          <p className="text-lg font-bold">
            {importedCount} entrega(s) importada(s) e pronta(s) para roteirização.
          </p>
          <div className="pt-1 flex flex-wrap gap-3">
            <Link
              to="/app/entregas"
              className="font-mono-tech inline-flex items-center justify-center gap-2 rounded-[4px] h-[40px] px-4 text-[11px] bg-[var(--accent-fill)] text-[var(--accent-ink)] hover:opacity-90"
            >
              Ver Entregas Cadastradas
            </Link>
            <Button
              variant="outline"
              size="compact"
              onClick={() => setImportedCount(null)}
            >
              Importar Nova Planilha
            </Button>
          </div>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="mb-6 p-4 rounded-[8px] shadow-[var(--shadow-card)] bg-[#ff0000]/12 text-sm flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-[#ff3b30] shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="font-mono-tech text-[11px] text-[var(--fg-muted)] hover:text-[var(--fg-primary)] cursor-pointer shrink-0"
          >
            FECHAR
          </button>
        </div>
      )}

      {/* Etapa 1: Download de Modelo e Upload */}
      <section className="surface-panel p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <MonoLabel>ETAPA 01 / 02</MonoLabel>
            <h2 className="mt-1.5 text-xl font-bold uppercase">
              Selecionar Planilha (.CSV ou .XLSX)
            </h2>
          </div>
          <Button
            variant="outline"
            size="compact"
            onClick={handleDownloadTemplate}
            disabled={downloadingTemplate}
          >
            <Download className="w-3.5 h-3.5" />
            {downloadingTemplate ? 'Baixando...' : 'Baixar Modelo CSV'}
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-8 space-y-3">
            <label
              htmlFor="import-file-input"
              className="block p-5 rounded-[8px] border border-dashed border-[var(--border-rule)] hover:border-[var(--fg-primary)] transition-colors cursor-pointer bg-[var(--bg-surface-subtle)]"
            >
              <div className="flex items-center gap-3">
                <FileSpreadsheet className="w-6 h-6 text-[var(--fg-muted)] shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-bold truncate">
                    {selectedFile
                      ? selectedFile.name
                      : 'Clique para escolher uma planilha .csv ou .xlsx'}
                  </p>
                  <p className="text-xs text-[var(--fg-muted)] mt-0.5">
                    Colunas aceitas: endereco*, destinatario*, telefone, pedido, entrega_padrao,
                    observacoes_produto (opcional), observacoes • Até 200 linhas e 5 MB.
                  </p>
                </div>
              </div>
              <input
                id="import-file-input"
                type="file"
                accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
          </div>

          <div className="lg:col-span-4 flex lg:justify-end">
            <Button
              onClick={handleValidate}
              disabled={!selectedFile || validateMutation.isPending}
              className="w-full lg:w-auto"
            >
              <Upload className="w-4 h-4" />
              {validateMutation.isPending ? 'Validando Endereços...' : 'Pré-Validar Planilha'}
            </Button>
          </div>
        </div>
      </section>

      {/* Etapa 2: Pré-Validação e Confirmação (RN-005) */}
      {rows && (
        <section className="mt-8 space-y-5">
          <div className="grid grid-cols-3 gap-4">
            <div className="surface-card p-5">
              <MonoLabel>LINHAS LIDAS</MonoLabel>
              <p className="mt-2 text-2xl font-bold tabular-nums">{totalCount}</p>
            </div>
            <div className="surface-card p-5">
              <MonoLabel dotColor="green">VÁLIDAS</MonoLabel>
              <p className="mt-2 text-2xl font-bold tabular-nums">{validCount}</p>
            </div>
            <div className="surface-card p-5">
              <MonoLabel dotColor={invalidCount > 0 ? 'red' : 'none'}>COM ERRO</MonoLabel>
              <p className="mt-2 text-2xl font-bold tabular-nums">{invalidCount}</p>
            </div>
          </div>

          <div className="surface-panel p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <MonoLabel>{`ETAPA 02 / 02 • PRÉ-VALIDAÇÃO (${fileName ?? ''})`}</MonoLabel>
              <p className="mt-1 text-sm text-[var(--fg-muted)]">
                Nenhuma entrega foi gravada ainda. Corrija linhas com erro ou confirme apenas as
                linhas válidas.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {invalidCount > 0 && validCount > 0 && hasEditedSelected && (
                <Button
                  variant="outline"
                  size="compact"
                  disabled={confirmMutation.isPending}
                  onClick={() => handleConfirmSelected(true)}
                >
                  Importar Apenas {validCount} Válida(s)
                </Button>
              )}

              <Button
                size="compact"
                disabled={selectedCount === 0 || confirmMutation.isPending}
                onClick={() => handleConfirmSelected(false)}
              >
                {confirmMutation.isPending
                  ? 'Importando...'
                  : hasEditedSelected
                    ? `Validar e Importar ${selectedCount} Selecionada(s)`
                    : `Confirmar Importação (${selectedCount})`}
              </Button>
            </div>
          </div>

          {/* Filtros de visualização */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { key: 'ALL', label: `TODAS (${totalCount})` },
                { key: 'INVALID', label: `COM ERRO (${invalidCount})` },
                { key: 'VALID', label: `VÁLIDAS (${validCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setPreviewFilter(tab.key)}
                className={`font-mono-tech text-[11px] h-[34px] px-3 rounded-[4px] cursor-pointer transition-colors ${
                  previewFilter === tab.key
                    ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] font-semibold'
                    : 'bg-[var(--bg-surface)] text-[var(--fg-muted)] hover:text-[var(--fg-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Lista de Linhas Pré-Validadas em cards separados */}
          <div className="space-y-3">
            {visibleRows.map((row) => (
              <div key={row.rowNumber} className="surface-card p-4 space-y-3">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
                  <div className="lg:col-span-2 flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      aria-label={`Selecionar linha ${row.rowNumber}`}
                      checked={row.selectedForImport}
                      disabled={!row.valid && !row.edited}
                      onChange={() => toggleRowSelection(row.rowNumber)}
                      className="accent-[#f9f4eb] w-4 h-4 rounded-[4px] disabled:opacity-40"
                    />
                    <span className="font-mono-tech text-[11px] text-[var(--fg-muted)]">
                      LINHA {row.rowNumber}
                    </span>
                  </div>

                  <div className="lg:col-span-6 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {row.valid ? (
                        <span className="font-mono-tech inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-[4px] bg-[#2f7d4c]/14 text-[#4caf71]">
                          <CheckCircle2 className="w-3 h-3" />
                          VÁLIDA
                        </span>
                      ) : row.edited ? (
                        <span className="font-mono-tech inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-[4px] bg-[#c98a1a]/14 text-[#e0a236]">
                          EDITADA (REVALIDAR AO CONFIRMAR)
                        </span>
                      ) : (
                        <span className="font-mono-tech inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-[4px] bg-[#ff0000]/14 text-[#ff3b30]">
                          <XCircle className="w-3 h-3" />
                          BLOQUEADA
                        </span>
                      )}

                      <p className="font-bold text-sm truncate">
                        {row.data.recipientName || '(Sem destinatário)'}
                      </p>

                      {row.data.orderCode && (
                        <span className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded-[4px] bg-[var(--bg-surface-subtle)] text-[var(--fg-muted)]">
                          {row.data.orderCode}
                        </span>
                      )}

                      {row.data.isStandard && (
                        <span className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded-[4px] bg-[var(--bg-surface-subtle)] text-[var(--fg-primary)]">
                          ENTREGA PADRÃO
                        </span>
                      )}
                    </div>

                    <p className="mt-1.5 text-sm text-[var(--fg-primary)]">
                      {row.data.addressText || '(Sem endereço)'}
                    </p>

                    {row.data.productNotes && (
                      <p className="mt-1 text-xs text-[var(--fg-muted)]">
                        Produto: {row.data.productNotes}
                      </p>
                    )}

                    {row.errors.length > 0 && !row.edited && (
                      <ul className="mt-1.5 space-y-0.5 text-xs text-[#ff3b30]">
                        {row.errors.map((errText, idx) => (
                          <li key={idx}>• {errText}</li>
                        ))}
                      </ul>
                    )}

                    {row.geocode && row.valid && (
                      <p className="mt-1 font-mono-tech text-[10px] text-[var(--fg-muted)] tabular-nums">
                        COORDENADAS: {row.geocode.lat.toFixed(4)}, {row.geocode.lng.toFixed(4)}
                        {row.geocode.fromCache ? ' • CACHE' : ''}
                      </p>
                    )}
                  </div>

                  <div className="lg:col-span-4 flex items-center lg:justify-end gap-2">
                    <Button
                      variant="outline"
                      size="compact"
                      onClick={() => toggleRowEditing(row.rowNumber)}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      {row.isEditing ? 'Fechar Edição' : 'Corrigir Linha'}
                    </Button>
                  </div>
                </div>

                {row.isEditing && (
                  <div className="surface-inset p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-mono-tech text-[10px] text-[var(--fg-muted)] mb-1">
                        DESTINATÁRIO *
                      </label>
                      <input
                        type="text"
                        value={row.data.recipientName}
                        onChange={(e) =>
                          updateRowField(row.rowNumber, 'recipientName', e.target.value)
                        }
                        className="w-full h-[38px] px-3 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] text-sm text-[var(--fg-primary)]"
                      />
                    </div>
                    <div>
                      <label className="block font-mono-tech text-[10px] text-[var(--fg-muted)] mb-1">
                        ENDEREÇO COMPLETO *
                      </label>
                      <input
                        type="text"
                        value={row.data.addressText}
                        onChange={(e) =>
                          updateRowField(row.rowNumber, 'addressText', e.target.value)
                        }
                        className="w-full h-[38px] px-3 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] text-sm text-[var(--fg-primary)]"
                      />
                    </div>
                    <div>
                      <label className="block font-mono-tech text-[10px] text-[var(--fg-muted)] mb-1">
                        TELEFONE
                      </label>
                      <input
                        type="text"
                        value={row.data.recipientPhone ?? ''}
                        onChange={(e) =>
                          updateRowField(row.rowNumber, 'recipientPhone', e.target.value)
                        }
                        className="w-full h-[38px] px-3 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] text-sm text-[var(--fg-primary)]"
                      />
                    </div>
                    <div>
                      <label className="block font-mono-tech text-[10px] text-[var(--fg-muted)] mb-1">
                        PEDIDO / OBSERVAÇÕES
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          placeholder="Pedido"
                          value={row.data.orderCode ?? ''}
                          onChange={(e) =>
                            updateRowField(row.rowNumber, 'orderCode', e.target.value)
                          }
                          className="w-full h-[38px] px-3 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] text-sm text-[var(--fg-primary)]"
                        />
                        <input
                          type="text"
                          placeholder="Observações"
                          value={row.data.notes ?? ''}
                          onChange={(e) =>
                            updateRowField(row.rowNumber, 'notes', e.target.value)
                          }
                          className="w-full h-[38px] px-3 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] text-sm text-[var(--fg-primary)]"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="inline-flex items-center gap-2 text-xs text-[var(--fg-primary)] cursor-pointer select-none h-[38px]">
                        <input
                          type="checkbox"
                          checked={Boolean(row.data.isStandard)}
                          onChange={(e) => toggleRowStandard(row.rowNumber, e.target.checked)}
                          className="accent-[#f9f4eb] w-4 h-4 rounded-[4px]"
                        />
                        <span className="font-mono-tech text-[11px]">ENTREGA PADRÃO</span>
                      </label>
                    </div>
                    <div>
                      <label className="block font-mono-tech text-[10px] text-[var(--fg-muted)] mb-1">
                        OBSERVAÇÕES SOBRE O PRODUTO (OPCIONAL)
                      </label>
                      <input
                        type="text"
                        placeholder="Opcional — deixe vazio por privacidade"
                        value={row.data.productNotes ?? ''}
                        onChange={(e) =>
                          updateRowField(row.rowNumber, 'productNotes', e.target.value)
                        }
                        className="w-full h-[38px] px-3 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] text-sm text-[var(--fg-primary)]"
                      />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </AppShell>
  );
}
