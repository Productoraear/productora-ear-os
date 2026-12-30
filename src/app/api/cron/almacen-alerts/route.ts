import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { describeCronAuthFailure, verifyCronSecret } from '@/lib/security/cronSecretGuard';
import {
  OPERATIONAL_ALERT_CADENCES,
  enqueueOperationalOutboxAlerts,
} from '@/lib/inventory/almacen-ops2-service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const CadenceQuerySchema = z.object({
  cadence: z.enum(OPERATIONAL_ALERT_CADENCES).default('all'),
  dryRun: z.enum(['0', '1', 'true', 'false']).optional(),
});

async function handleAlmacenAlerts(req: Request, traceId: string): Promise<NextResponse> {
  const url = new URL(req.url);
  const parsed = CadenceQuerySchema.safeParse({
    cadence: url.searchParams.get('cadence') ?? undefined,
    dryRun: url.searchParams.get('dryRun') ?? undefined,
  });
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, errorCode: 'INVALID_CADENCE_QUERY', issues: parsed.error.issues, traceId },
      { status: 400 },
    );
  }

  const dryRun = parsed.data.dryRun === '1' || parsed.data.dryRun === 'true';

  try {
    const result = await enqueueOperationalOutboxAlerts(
      'cron:almacen-alerts',
      parsed.data.cadence,
      dryRun,
    );
    return NextResponse.json({ ok: true, traceId, ...result }, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'ERROR_ENQUEUE_ALMACEN_ALERTS';
    return NextResponse.json(
      { ok: false, errorCode: 'OUTBOX_CRON_ERROR', message, traceId },
      { status: 500 },
    );
  }
}

export async function GET(req: Request): Promise<NextResponse> {
  const traceId = randomUUID();
  const verdict = verifyCronSecret(req);
  if (!verdict.ok) {
    return NextResponse.json(
      { ...describeCronAuthFailure(verdict), traceId },
      { status: verdict.status },
    );
  }
  return handleAlmacenAlerts(req, traceId);
}

export async function POST(req: Request): Promise<NextResponse> {
  const traceId = randomUUID();
  const verdict = verifyCronSecret(req);
  if (!verdict.ok) {
    return NextResponse.json(
      { ...describeCronAuthFailure(verdict), traceId },
      { status: verdict.status },
    );
  }
  return handleAlmacenAlerts(req, traceId);
}
