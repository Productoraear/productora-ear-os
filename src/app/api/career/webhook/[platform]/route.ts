/**
 * W53_T13 · Webhook genérico firmado del Career OS.
 *
 * POST /api/career/webhook/:platform
 *
 * Contrato:
 *  - Header `x-career-signature`: HMAC-SHA256 hex del CUERPO CRUDO con
 *    `CAREER_WEBHOOK_SECRET` (verificación `timingSafeEqual`, SEC-3).
 *  - Body: `MetricPoint[]` validado con zod (misma regla que la entrada manual).
 *  - `:platform` DEBE existir en `platform-registry.ts` (SSOT): se rechaza 404
 *    cualquier id inventado. Cada punto debe pertenecer a esa plataforma.
 *  - Persistencia durable REAL vía Prisma `createMany` (una transacción).
 *    Tríptico honesto del arnés: mode:"REAL" / source:"live" / persisted:true
 *    describe la ESCRITURA en BD, no la procedencia del dato: cada
 *    `MetricSnapshot.source` queda en `manual` | `demo` (sin OAuth real,
 *    jamás `api`/`csv` — AF-2).
 *
 * Falla cerrada (SEC-1): sin secreto configurado → 503; firma inválida → 401;
 * JSON inválido → 400; plataforma desconocida → 404.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

import { NextResponse } from 'next/server';

import { ingestMetricPoints } from '@/lib/career/importers/manual';
import { getPlatform } from '@/lib/career/platform-registry';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SIGNATURE_HEADER = 'x-career-signature';
const SECRET_MIN_LENGTH = 16;

/** Comparación en tiempo constante: nunca revela cuántos bytes coinciden. */
function signatureMatches(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(
  req: Request,
  ctx: { params: Promise<{ platform: string }> },
): Promise<NextResponse> {
  const { platform } = await ctx.params;

  const platformDef = getPlatform(platform);
  if (platformDef === undefined) {
    return NextResponse.json({ ok: false, error: 'PLATFORM_UNKNOWN' }, { status: 404 });
  }

  const secret = process.env.CAREER_WEBHOOK_SECRET;
  if (typeof secret !== 'string' || secret.length < SECRET_MIN_LENGTH) {
    return NextResponse.json({ ok: false, error: 'WEBHOOK_NOT_CONFIGURED' }, { status: 503 });
  }

  // HMAC sobre el cuerpo crudo: leer como texto (nunca re-parsear antes de firmar).
  const rawBody = await req.text();
  if (rawBody.length === 0) {
    return NextResponse.json({ ok: false, error: 'BODY_EMPTY' }, { status: 400 });
  }

  const givenSignature = req.headers.get(SIGNATURE_HEADER) ?? '';
  const expectedSignature = createHmac('sha256', secret).update(rawBody).digest('hex');
  if (!signatureMatches(givenSignature, expectedSignature)) {
    return NextResponse.json({ ok: false, error: 'SIGNATURE_INVALID' }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody) as unknown;
  } catch {
    return NextResponse.json({ ok: false, error: 'BODY_INVALID_JSON' }, { status: 400 });
  }

  const result = await ingestMetricPoints(payload, { defaultSource: 'manual', platformId: platform });
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: 400 });
  }

  return NextResponse.json({
    ok: true,
    platform: platformDef.id,
    mode: 'REAL',
    source: 'live',
    persisted: true,
    count: result.count,
    provenanceHash: result.provenanceHash ?? null,
  });
}