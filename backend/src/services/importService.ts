import ExcelJS from 'exceljs';
import Papa from 'papaparse';
import { geocodingService } from '../providers/geocoding/geocodingService.js';
import { deliveryRepository } from '../repositories/deliveryRepository.js';
import type { ImportDeliveryRowInput } from '../schemas/deliverySchema.js';
import { AppError } from '../utils/errors.js';
import { normalizeAddress, normalizeText } from '../utils/normalizeAddress.js';
import { serializeDelivery } from './deliveryService.js';

export const MAX_IMPORT_ROWS = 200;

type CanonicalColumn =
  | 'addressText'
  | 'recipientName'
  | 'recipientPhone'
  | 'orderCode'
  | 'notes';

const COLUMN_ALIASES: Record<CanonicalColumn, string[]> = {
  addressText: [
    'endereco',
    'endereco completo',
    'endereco_completo',
    'end',
    'logradouro',
    'address',
    'addresstext',
  ],
  recipientName: [
    'destinatario',
    'nome',
    'nome destinatario',
    'nome_destinatario',
    'cliente',
    'recebedor',
    'recipient',
    'recipientname',
  ],
  recipientPhone: [
    'telefone',
    'celular',
    'whatsapp',
    'fone',
    'contato',
    'phone',
    'recipientphone',
  ],
  orderCode: [
    'pedido',
    'codigo',
    'codigo pedido',
    'codigo_pedido',
    'id pedido',
    'id_pedido',
    'numero pedido',
    'nf',
    'order',
    'ordercode',
  ],
  notes: [
    'observacoes',
    'observacao',
    'obs',
    'notas',
    'instrucoes',
    'complemento',
    'notes',
  ],
};

interface ParsedRawRow {
  rowNumber: number;
  recipientName: string;
  addressText: string;
  recipientPhone: string | null;
  orderCode: string | null;
  notes: string | null;
}

export interface ValidatedImportRow {
  rowNumber: number;
  valid: boolean;
  errors: string[];
  data: {
    recipientName: string;
    addressText: string;
    recipientPhone: string | null;
    orderCode: string | null;
    notes: string | null;
  };
  geocode: {
    formattedAddress: string;
    lat: number;
    lng: number;
    provider: string;
    fromCache: boolean;
  } | null;
}

function mapHeaderToCanonical(rawHeader: string): CanonicalColumn | null {
  const cleaned = normalizeText(rawHeader).replace(/[_-]+/g, ' ').trim();
  for (const [canonical, aliases] of Object.entries(COLUMN_ALIASES) as Array<
    [CanonicalColumn, string[]]
  >) {
    if (aliases.some((alias) => alias.replace(/[_-]+/g, ' ') === cleaned)) {
      return canonical;
    }
  }
  return null;
}

function cellValueToString(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value).trim();
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') {
    const obj = value as { text?: string; result?: unknown; richText?: Array<{ text: string }> };
    if (typeof obj.text === 'string') return obj.text.trim();
    if (Array.isArray(obj.richText)) {
      return obj.richText.map((part) => part.text).join('').trim();
    }
    if (obj.result !== undefined) return cellValueToString(obj.result);
  }
  return String(value).trim();
}

function extractRowsFromMatrix(matrix: string[][]): ParsedRawRow[] {
  const nonEmptyRows = matrix
    .map((cells, idx) => ({
      originalRowNumber: idx + 1,
      cells: cells.map((cell) => cell.trim()),
    }))
    .filter((row) => row.cells.some((c) => c.length > 0));

  if (nonEmptyRows.length === 0) {
    throw new AppError(
      400,
      'EMPTY_SPREADSHEET',
      'A planilha está vazia. Utilize o modelo CSV/XLSX com cabeçalho e ao menos uma entrega.'
    );
  }

  const headerRow = nonEmptyRows[0];
  const columnMap = new Map<number, CanonicalColumn>();
  headerRow.cells.forEach((cell, idx) => {
    const canonical = mapHeaderToCanonical(cell);
    if (canonical && !Array.from(columnMap.values()).includes(canonical)) {
      columnMap.set(idx, canonical);
    }
  });

  const mappedColumns = new Set(columnMap.values());
  if (!mappedColumns.has('addressText') && !mappedColumns.has('recipientName')) {
    throw new AppError(
      400,
      'INVALID_SPREADSHEET_HEADERS',
      'Cabeçalhos não reconhecidos. A planilha deve conter ao menos as colunas "endereco" e "destinatario" (baixe o modelo padrão).'
    );
  }

  const dataRows = nonEmptyRows.slice(1);
  if (dataRows.length === 0) {
    throw new AppError(
      400,
      'EMPTY_SPREADSHEET',
      'A planilha possui apenas cabeçalho, sem linhas de entregas para importar.'
    );
  }

  if (dataRows.length > MAX_IMPORT_ROWS) {
    throw new AppError(
      400,
      'IMPORT_ROW_LIMIT_EXCEEDED',
      `A planilha possui ${dataRows.length} linhas. O limite atual por importação é de ${MAX_IMPORT_ROWS} entregas.`
    );
  }

  return dataRows.map((row) => {
    const record: Record<CanonicalColumn, string> = {
      addressText: '',
      recipientName: '',
      recipientPhone: '',
      orderCode: '',
      notes: '',
    };

    columnMap.forEach((canonical, colIdx) => {
      record[canonical] = (row.cells[colIdx] ?? '').trim();
    });

    return {
      rowNumber: row.originalRowNumber,
      recipientName: record.recipientName,
      addressText: record.addressText,
      recipientPhone: record.recipientPhone || null,
      orderCode: record.orderCode || null,
      notes: record.notes || null,
    };
  });
}

async function parseSpreadsheet(buffer: Buffer, fileName: string): Promise<ParsedRawRow[]> {
  const lower = fileName.toLowerCase();

  if (lower.endsWith('.xlsx')) {
    const workbook = new ExcelJS.Workbook();
    try {
      await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    } catch {
      throw new AppError(
        400,
        'INVALID_XLSX_FILE',
        'Não foi possível ler o arquivo .xlsx. Verifique se a planilha não está corrompida.'
      );
    }

    const worksheet = workbook.worksheets[0];
    if (!worksheet) {
      throw new AppError(400, 'EMPTY_SPREADSHEET', 'Nenhuma aba encontrada na planilha .xlsx.');
    }

    const matrix: string[][] = [];
    const maxCol = Math.max(worksheet.columnCount, 1);

    for (let r = 1; r <= worksheet.rowCount; r++) {
      const row = worksheet.getRow(r);
      const cells: string[] = [];
      for (let c = 1; c <= maxCol; c++) {
        cells.push(cellValueToString(row.getCell(c).value));
      }
      matrix.push(cells);
    }

    return extractRowsFromMatrix(matrix);
  }

  if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
    const text = buffer.toString('utf8').replace(/^\uFEFF/, '');
    const parsed = Papa.parse<string[]>(text, {
      header: false,
      skipEmptyLines: false,
    });

    if (parsed.errors.length > 0 && parsed.data.length === 0) {
      throw new AppError(
        400,
        'INVALID_CSV_FILE',
        'Não foi possível interpretar o arquivo CSV. Verifique a codificação UTF-8 e os separadores.'
      );
    }

    const matrix = parsed.data.map((row) =>
      Array.isArray(row) ? row.map((cell) => String(cell ?? '')) : []
    );

    return extractRowsFromMatrix(matrix);
  }

  throw new AppError(
    400,
    'UNSUPPORTED_FILE_TYPE',
    'Formato não suportado. Envie uma planilha .csv ou .xlsx.'
  );
}

async function validateSingleRow(row: ParsedRawRow): Promise<ValidatedImportRow> {
  const errors: string[] = [];

  if (!row.recipientName || row.recipientName.trim().length < 2) {
    errors.push('Nome do destinatário obrigatório (mínimo 2 caracteres).');
  }

  if (!row.addressText || row.addressText.trim().length < 5) {
    errors.push('Endereço completo obrigatório (mínimo 5 caracteres).');
  }

  let geocodeResult: ValidatedImportRow['geocode'] = null;

  if (errors.length === 0) {
    const geo = await geocodingService.geocode(row.addressText);
    if (!geo) {
      errors.push('Endereço não localizado na geocodificação. Verifique rua, número, cidade ou CEP.');
    } else {
      geocodeResult = {
        formattedAddress: geo.formattedAddress,
        lat: geo.lat,
        lng: geo.lng,
        provider: geo.provider,
        fromCache: Boolean(geo.fromCache),
      };
    }
  }

  return {
    rowNumber: row.rowNumber,
    valid: errors.length === 0,
    errors,
    data: {
      recipientName: row.recipientName.trim(),
      addressText: row.addressText.trim(),
      recipientPhone: row.recipientPhone ? row.recipientPhone.trim() : null,
      orderCode: row.orderCode ? row.orderCode.trim() : null,
      notes: row.notes ? row.notes.trim() : null,
    },
    geocode: geocodeResult,
  };
}

export const importService = {
  getTemplateCsv(): string {
    const lines = [
      'endereco,destinatario,telefone,pedido,observacoes',
      '"Rua Augusta, 1500 - Consolação, São Paulo - SP","Padaria Central","(11) 99999-1111","PED-2001","Entregar na porta lateral"',
      '"Av. Brigadeiro Faria Lima, 2100 - Pinheiros, São Paulo - SP","Clínica Horizonte","(11) 98888-2222","PED-2002","Recepção térreo"',
    ];
    return `\uFEFF${lines.join('\r\n')}\r\n`;
  },

  /**
   * RF-006 / RN-005 (Fase 1): pré-validação sem gravar nenhuma entrega no banco.
   */
  async validateUpload(buffer: Buffer, fileName: string) {
    const parsedRows = await parseSpreadsheet(buffer, fileName);

    const validatedRows: ValidatedImportRow[] = [];
    for (const row of parsedRows) {
      const validated = await validateSingleRow(row);
      validatedRows.push(validated);
    }

    const validCount = validatedRows.filter((r) => r.valid).length;
    const invalidCount = validatedRows.length - validCount;

    return {
      fileName,
      summary: {
        total: validatedRows.length,
        valid: validCount,
        invalid: invalidCount,
      },
      rows: validatedRows,
    };
  },

  /**
   * RF-006 / RN-005 (Fase 2): revalida e persiste apenas linhas válidas em transação atômica.
   * Nunca grava linhas inválidas.
   */
  async confirmImport(tenantId: string, rows: ImportDeliveryRowInput[]) {
    const validatedRows: ValidatedImportRow[] = [];

    for (let i = 0; i < rows.length; i++) {
      const input = rows[i];
      const validated = await validateSingleRow({
        rowNumber: input.rowNumber ?? i + 2,
        recipientName: input.recipientName,
        addressText: input.addressText,
        recipientPhone: input.recipientPhone ?? null,
        orderCode: input.orderCode ?? null,
        notes: input.notes ?? null,
      });
      validatedRows.push(validated);
    }

    const invalidRows = validatedRows.filter((r) => !r.valid);
    if (invalidRows.length > 0) {
      throw new AppError(
        422,
        'IMPORT_VALIDATION_FAILED',
        `${invalidRows.length} linha(s) possuem erros de validação ou endereço não localizado. Corrija ou remova essas linhas antes de confirmar.`,
        invalidRows.map((r) => ({
          rowNumber: r.rowNumber,
          errors: r.errors,
        }))
      );
    }

    const recordsToCreate = validatedRows.map((row) => ({
      recipientName: row.data.recipientName,
      recipientPhone: row.data.recipientPhone,
      addressText: row.data.addressText,
      addressNormalized: normalizeAddress(row.data.addressText),
      lat: row.geocode?.lat ?? null,
      lng: row.geocode?.lng ?? null,
      orderCode: row.data.orderCode,
      notes: row.data.notes,
    }));

    const created = await deliveryRepository.createManyInTransaction(tenantId, recordsToCreate);

    return {
      createdCount: created.length,
      items: created.map(serializeDelivery),
    };
  },
};
