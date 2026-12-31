import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { requireAdmin } from '@/lib/security/adminGuard';
import { CrossTenantError, resolveAdminTenantId } from '@/modules/rental-erp/tenant-context';
import {
  autoDetectColumnMapping,
  commitInventoryImport,
  parseSpreadsheetBuffer,
  type ColumnMapping,
} from '@/modules/rental-erp/importer-service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const tenantId = await resolveAdminTenantId(request);
    const contentType = request.headers.get('content-type') ?? '';

    let rows: Record<string, string>[] = [];
    let headers: string[] = [];
    let format: 'CSV' | 'TSV' | 'XLSX' = 'CSV';
    let mapping: ColumnMapping | undefined;
    let dryRun = true;

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const file = formData.get('file');
      if (!(file instanceof File)) {
        return NextResponse.json({ ok: false, errorCode: 'FILE_REQUIRED', message: 'Adjunta un archivo CSV, TSV o XLSX.' }, { status: 400 });
      }
      const buffer = Buffer.from(await file.arrayBuffer());
      const parsed = parseSpreadsheetBuffer(buffer, file.name);
      headers = parsed.headers;
      rows = parsed.rows;
      format = parsed.format;
      const mappingRaw = formData.get('mapping');
      if (typeof mappingRaw === 'string' && mappingRaw.trim()) {
        mapping = JSON.parse(mappingRaw) as ColumnMapping;
      }
      dryRun = formData.get('dryRun') !== 'false';
    } else {
      const body = (await request.json()) as {
        csvText?: string;
        fileName?: string;
        rows?: Record<string, string>[];
        headers?: string[];
        mapping?: ColumnMapping;
        dryRun?: boolean;
      };
      dryRun = body.dryRun !== false;
      mapping = body.mapping;

      if (typeof body.csvText === 'string' && body.csvText.trim()) {
        const parsed = parseSpreadsheetBuffer(Buffer.from(body.csvText, 'utf8'), body.fileName ?? 'paste.csv');
        headers = parsed.headers;
        rows = parsed.rows;
        format = parsed.format;
      } else if (Array.isArray(body.rows)) {
        rows = body.rows;
        headers = body.headers ?? Object.keys(rows[0] ?? {});
      } else {
        return NextResponse.json({ ok: false, errorCode: 'EMPTY_PAYLOAD', message: 'Sin filas para importar.' }, { status: 400 });
      }
    }

    const effectiveMapping: ColumnMapping = mapping && Object.keys(mapping).length > 0 ? mapping : autoDetectColumnMapping(headers);
    const result = await commitInventoryImport(rows, effectiveMapping, tenantId, { dryRun });

    return NextResponse.json({
      ok: true,
      format,
      headers,
      mapping: effectiveMapping,
      ...result,
    });
  } catch (err) {
    if (err instanceof CrossTenantError) {
      return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    }
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return NextResponse.json(
        { ok: false, errorCode: 'DUPLICATE_KEY', message: 'Alguno de los registros ya existe (serie, SKU o QR duplicado).' },
        { status: 409 },
      );
    }
    const message = err instanceof Error ? err.message : 'IMPORT_ERROR';
    return NextResponse.json({ ok: false, errorCode: 'IMPORT_ERROR', message }, { status: 500 });
  }
}
