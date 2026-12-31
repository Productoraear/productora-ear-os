import { randomBytes } from 'node:crypto';
import { inflateRawSync } from 'node:zlib';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { assertTenantId } from '@/modules/rental-erp/tenant-context';

export const IMPORT_TARGET_FIELDS = [
  'modelo',
  'categoria',
  'cantidad',
  'tarifa_dia',
  'peso',
  'potencia',
  'coste',
  'sku',
  'qr',
  'serie',
] as const;

export type ImportTargetField = (typeof IMPORT_TARGET_FIELDS)[number];
export type ColumnMapping = Partial<Record<ImportTargetField, string>>;

export const ImportEquipmentRowSchema = z
  .object({
    modelo: z.string().trim().min(2).max(160),
    categoria: z.string().trim().min(2).max(60).default('SOUND_PA'),
    cantidad: z.number().int().min(1).max(100_000).default(1),
    tarifa_dia_cents: z.number().int().min(0).max(500_000_000).default(0),
    peso_kg: z.number().min(0).max(50_000).nullable().default(null),
    potencia_watts: z.number().int().min(0).max(1_000_000).nullable().default(null),
    coste_cents: z.number().int().min(0).max(500_000_000).nullable().default(null),
    sku: z.string().trim().max(80).nullable().default(null),
    qr: z.string().trim().max(120).nullable().default(null),
    serie: z.string().trim().max(100).nullable().default(null),
  })
  .strict();

export type ValidatedImportRow = z.infer<typeof ImportEquipmentRowSchema>;

export interface ParsedSpreadsheet {
  headers: string[];
  rows: Record<string, string>[];
  format: 'CSV' | 'TSV' | 'XLSX';
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function colLettersToIndex(ref: string): number {
  const letters = ref.replace(/[^A-Z]/gi, '').toUpperCase();
  let idx = 0;
  for (let i = 0; i < letters.length; i += 1) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, idx - 1);
}

/**
 * Lector ZIP minimalista en memoria (sin dependencias externas) para extraer
 * `xl/sharedStrings.xml` y `xl/worksheets/sheet1.xml` de archivos `.xlsx`.
 */
function readZipEntries(buffer: Buffer): Map<string, Buffer> {
  const entries = new Map<string, Buffer>();
  let offset = 0;
  while (offset + 30 <= buffer.length) {
    const sig = buffer.readUInt32LE(offset);
    if (sig !== 0x04034b50) break; // Local file header signature
    const method = buffer.readUInt16LE(offset + 8);
    const compSize = buffer.readUInt32LE(offset + 18);
    const nameLen = buffer.readUInt16LE(offset + 26);
    const extraLen = buffer.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const dataStart = nameStart + nameLen + extraLen;
    if (dataStart + compSize > buffer.length) break;
    const name = buffer.subarray(nameStart, nameStart + nameLen).toString('utf8');
    const compData = buffer.subarray(dataStart, dataStart + compSize);
    if (method === 0) {
      entries.set(name, Buffer.from(compData));
    } else if (method === 8) {
      entries.set(name, inflateRawSync(compData));
    }
    offset = dataStart + compSize;
  }
  return entries;
}

function parseXlsxBuffer(buffer: Buffer): ParsedSpreadsheet {
  const entries = readZipEntries(buffer);
  const sharedStringsXml = entries.get('xl/sharedStrings.xml')?.toString('utf8') ?? '';
  const sharedStrings: string[] = [];
  for (const siMatch of sharedStringsXml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) {
    const texts = [...siMatch[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((m) => decodeXmlEntities(m[1]));
    sharedStrings.push(texts.join(''));
  }

  let sheetXml = entries.get('xl/worksheets/sheet1.xml')?.toString('utf8') ?? '';
  if (!sheetXml) {
    for (const [k, v] of entries.entries()) {
      if (k.startsWith('xl/worksheets/sheet') && k.endsWith('.xml')) {
        sheetXml = v.toString('utf8');
        break;
      }
    }
  }
  if (!sheetXml) {
    throw new Error('XLSX_SHEET_NOT_FOUND');
  }

  const matrix: string[][] = [];
  for (const rowMatch of sheetXml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const rowCells: string[] = [];
    for (const cellMatch of rowMatch[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
      const attrs = cellMatch[1];
      const inner = cellMatch[2];
      const refMatch = /r="([A-Z]+\d+)"/i.exec(attrs);
      const typeMatch = /t="([^"]+)"/.exec(attrs);
      const colIdx = refMatch ? colLettersToIndex(refMatch[1]) : rowCells.length;
      const cellType = typeMatch?.[1] ?? '';

      let value = '';
      if (cellType === 's') {
        const vMatch = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(inner);
        const sIdx = vMatch ? Number(vMatch[1]) : -1;
        value = sharedStrings[sIdx] ?? '';
      } else if (cellType === 'inlineStr') {
        const tMatch = /<t\b[^>]*>([\s\S]*?)<\/t>/.exec(inner);
        value = tMatch ? decodeXmlEntities(tMatch[1]) : '';
      } else {
        const vMatch = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(inner);
        value = vMatch ? decodeXmlEntities(vMatch[1]) : '';
      }

      while (rowCells.length <= colIdx) rowCells.push('');
      rowCells[colIdx] = value.trim();
    }
    if (rowCells.some((c) => c.length > 0)) {
      matrix.push(rowCells);
    }
  }

  if (matrix.length === 0) {
    return { headers: [], rows: [], format: 'XLSX' };
  }
  const headers = matrix[0].map((h, i) => h || `col_${i + 1}`);
  const rows = matrix.slice(1).map((r) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      obj[h] = r[i] ?? '';
    });
    return obj;
  });
  return { headers, rows, format: 'XLSX' };
}

function parseDelimitedLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseDelimitedText(text: string): ParsedSpreadsheet {
  const clean = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = clean.split('\n').filter((l) => l.trim().length > 0);
  if (lines.length === 0) {
    return { headers: [], rows: [], format: 'CSV' };
  }
  const first = lines[0];
  const tabs = (first.match(/\t/g) ?? []).length;
  const semis = (first.match(/;/g) ?? []).length;
  const commas = (first.match(/,/g) ?? []).length;
  const delimiter = tabs > semis && tabs > commas ? '\t' : semis >= commas && semis > 0 ? ';' : ',';
  const format = delimiter === '\t' ? 'TSV' : 'CSV';

  const headers = parseDelimitedLine(first, delimiter).map((h, i) => h || `col_${i + 1}`);
  const rows = lines.slice(1).map((line) => {
    const vals = parseDelimitedLine(line, delimiter);
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      obj[h] = vals[i] ?? '';
    });
    return obj;
  });
  return { headers, rows, format };
}

export function parseSpreadsheetBuffer(buffer: Buffer, fileName = ''): ParsedSpreadsheet {
  const isZip = buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
  if (isZip || fileName.toLowerCase().endsWith('.xlsx')) {
    return parseXlsxBuffer(buffer);
  }
  return parseDelimitedText(buffer.toString('utf8'));
}

function normalizeHeaderKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_');
}

export function autoDetectColumnMapping(headers: readonly string[]): ColumnMapping {
  const mapping: ColumnMapping = {};
  const patterns: Record<ImportTargetField, RegExp> = {
    modelo: /^(modelo|model|model_name|nombre|name|articulo|equipo)$/,
    categoria: /^(categoria|category|tipo|familia)$/,
    cantidad: /^(cantidad|qty|quantity|stock|unidades|total)$/,
    tarifa_dia: /^(tarifa_dia|precio_dia|daily_rate|tarifa|precio|price|alquiler)$/,
    peso: /^(peso|weight|weight_kg|kg)$/,
    potencia: /^(potencia|power|watts|w|power_watts)$/,
    coste: /^(coste|costo|cost|cost_eur|precio_compra)$/,
    sku: /^(sku|codigo|code|ref|referencia)$/,
    qr: /^(qr|qr_code|codigo_qr)$/,
    serie: /^(serie|serial|serial_number|n_serie|sn)$/,
  };

  for (const h of headers) {
    const norm = normalizeHeaderKey(h);
    for (const field of IMPORT_TARGET_FIELDS) {
      if (!mapping[field] && patterns[field].test(norm)) {
        mapping[field] = h;
      }
    }
  }
  return mapping;
}

function parseLocaleNumber(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[€\s]/g, '').replace(/\.(?=\d{3}(?:\D|$))/g, '').replace(',', '.');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export function validateImportRows(
  rows: readonly Record<string, string>[],
  mapping: ColumnMapping,
): {
  validRows: ValidatedImportRow[];
  errors: Array<{ rowIndex: number; message: string }>;
} {
  const validRows: ValidatedImportRow[] = [];
  const errors: Array<{ rowIndex: number; message: string }> = [];

  rows.forEach((row, idx) => {
    const get = (field: ImportTargetField): string => {
      const col = mapping[field];
      return col ? (row[col] ?? '').trim() : '';
    };

    const rawModelo = get('modelo');
    const rawCat = get('categoria') || 'SOUND_PA';
    const rawQty = parseLocaleNumber(get('cantidad'));
    const rawDaily = parseLocaleNumber(get('tarifa_dia'));
    const rawWeight = parseLocaleNumber(get('peso'));
    const rawPower = parseLocaleNumber(get('potencia'));
    const rawCost = parseLocaleNumber(get('coste'));

    const candidate = {
      modelo: rawModelo,
      categoria: rawCat.toUpperCase(),
      cantidad: rawQty !== null ? Math.round(rawQty) : 1,
      tarifa_dia_cents: rawDaily !== null ? Math.round(rawDaily * 100) : 0,
      peso_kg: rawWeight !== null ? rawWeight : null,
      potencia_watts: rawPower !== null ? Math.round(rawPower) : null,
      coste_cents: rawCost !== null ? Math.round(rawCost * 100) : null,
      sku: get('sku') || null,
      qr: get('qr') || null,
      serie: get('serie') || null,
    };

    const parsed = ImportEquipmentRowSchema.safeParse(candidate);
    if (!parsed.success) {
      errors.push({
        rowIndex: idx + 1,
        message: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(' · '),
      });
    } else {
      validRows.push(parsed.data);
    }
  });

  return { validRows, errors };
}

export async function commitInventoryImport(
  rows: readonly Record<string, string>[],
  mapping: ColumnMapping,
  tenantId: string,
  options: { dryRun: boolean },
) {
  const tid = assertTenantId(tenantId);
  const { validRows, errors } = validateImportRows(rows, mapping);

  if (options.dryRun) {
    return {
      dryRun: true,
      tenantId: tid,
      totalRows: rows.length,
      validCount: validRows.length,
      errorCount: errors.length,
      errors,
      preview: validRows.slice(0, 25),
      insertedCount: 0,
    };
  }

  if (errors.length > 0) {
    return {
      dryRun: false,
      tenantId: tid,
      totalRows: rows.length,
      validCount: validRows.length,
      errorCount: errors.length,
      errors,
      preview: validRows.slice(0, 25),
      insertedCount: 0,
      aborted: true,
    };
  }

  const inserted = await prisma.$transaction(
    async (tx) => {
      const createdIds: string[] = [];
      for (const row of validRows) {
        const suffix = randomBytes(4).toString('hex').toUpperCase();
        const serialNumber = row.serie || `IMP-${suffix}`;
        const sku = row.sku || `SKU-${suffix}`;
        const qrCode = row.qr || `EAR-QR-${suffix}`;
        const created = await tx.equipmentInventory.create({
          data: {
            tenantId: tid,
            modelName: row.modelo,
            category: row.categoria,
            serialNumber,
            sku,
            qrCode,
            isSerialized: row.cantidad === 1,
            quantityTotal: row.cantidad,
            dailyRateCents: row.tarifa_dia_cents,
            weightKg: row.peso_kg,
            powerWatts: row.potencia_watts,
            costCents: row.coste_cents,
            condition: 'OK',
          },
          select: { id: true },
        });
        createdIds.push(created.id);
      }
      return createdIds;
    },
    { isolationLevel: 'Serializable' },
  );

  return {
    dryRun: false,
    tenantId: tid,
    totalRows: rows.length,
    validCount: validRows.length,
    errorCount: 0,
    errors: [],
    preview: validRows.slice(0, 25),
    insertedCount: inserted.length,
    createdIds: inserted,
  };
}
