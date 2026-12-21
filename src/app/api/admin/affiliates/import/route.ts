import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/security/adminGuard';
import { AFFILIATE_SCHEMA_VERSION } from '@/lib/affiliates/affiliate-pro-contracts';
import { CsvImportRowSchema } from '@/lib/affiliates/affiliate-pro-engine';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BatchImportSchema = z
  .object({
    schemaVersion: z.literal(AFFILIATE_SCHEMA_VERSION),
    rows: z.array(CsvImportRowSchema).min(1).max(500),
  })
  .strict();

export async function POST(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const traceId = randomUUID();
  const rawBody: unknown = await request.json().catch(() => null);
  const parsed = BatchImportSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'VALIDATION_ERROR',
        error: 'Lote CSV inválido o excede 500 filas.',
        traceId,
      },
      { status: 400 },
    );
  }

  // Deduplicación idempotente por clave lógica (kind + code + orderId/customerHash)
  const seen = new Set<string>();
  let accepted = 0;
  let deduplicated = 0;
  for (const row of parsed.data.rows) {
    const key = `${row.kind}:${row.code.toUpperCase()}:${row.orderId ?? row.customerHash ?? ''}`;
    if (seen.has(key)) {
      deduplicated++;
    } else {
      seen.add(key);
      accepted++;
    }
  }

  return NextResponse.json({
    ok: true,
    schemaVersion: AFFILIATE_SCHEMA_VERSION,
    traceId,
    accepted,
    deduplicated,
    totalReceived: parsed.data.rows.length,
  });
}
