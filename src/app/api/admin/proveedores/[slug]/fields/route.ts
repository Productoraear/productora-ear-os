import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/security/adminGuard';
import {
  buildProviderFieldSet,
  groupProviderFields,
  resolveProviderFieldCategory,
} from '@/lib/providers/provider-field-catalog';
import {
  loadProviderProfile,
  normalizeProviderSlug,
  saveProviderProfileValues,
} from '@/lib/providers/provider-profile-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SECURITY_HEADERS: Readonly<Record<string, string>> = Object.freeze({
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  Pragma: 'no-cache',
  Expires: '0',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin',
});

const PutBodySchema = z.object({
  category: z.string().trim().min(1).max(64).optional(),
  values: z.record(z.string(), z.string()),
});

function jsonWithHeaders(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { ...SECURITY_HEADERS },
  });
}

interface RouteContext {
  readonly params: Promise<{ readonly slug: string }>;
}

export async function GET(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const { slug: rawSlug } = await context.params;
  let slug: string;
  try {
    slug = normalizeProviderSlug(rawSlug);
  } catch {
    return jsonWithHeaders({ ok: false, error: 'Invalid provider slug' }, 400);
  }

  const categoryParam = request.nextUrl.searchParams.get('category') ?? 'finca';
  const category = resolveProviderFieldCategory(categoryParam);
  const fields = buildProviderFieldSet(category);
  const grouped = groupProviderFields(fields);
  const snapshot = await loadProviderProfile(slug, category);

  return jsonWithHeaders({
    ok: true,
    slug: snapshot.providerSlug,
    category: snapshot.category,
    filled: snapshot.filled,
    total: snapshot.total,
    groups: grouped.map((entry) => ({
      id: entry.group.id,
      label: entry.group.label,
      description: entry.group.description,
      publicSection: entry.group.publicSection,
      count: entry.fields.length,
    })),
    fields,
    values: snapshot.values,
  });
}

export async function PUT(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const { slug: rawSlug } = await context.params;
  let slug: string;
  try {
    slug = normalizeProviderSlug(rawSlug);
  } catch {
    return jsonWithHeaders({ ok: false, error: 'Invalid provider slug' }, 400);
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonWithHeaders({ ok: false, error: 'Invalid JSON body' }, 400);
  }

  const parsed = PutBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonWithHeaders(
      { ok: false, error: 'Validation failed', details: parsed.error.flatten() },
      400,
    );
  }

  const rawDepositPct = parsed.data.values['tar.anticipo_pct'];
  if (typeof rawDepositPct === 'string' && rawDepositPct.trim().length > 0) {
    const pctNum = Number(rawDepositPct.replace(',', '.').replace('%', '').trim());
    if (!Number.isFinite(pctNum) || pctNum < 20 || pctNum > 100) {
      return jsonWithHeaders(
        {
          ok: false,
          errorCode: 'INVALID_DEPOSIT_PCT',
          error: 'El porcentaje de señal debe estar entre 20 % y 100 %.',
        },
        400,
      );
    }
  }

  const category = resolveProviderFieldCategory(parsed.data.category ?? 'finca');
  const result = await saveProviderProfileValues({
    providerSlug: slug,
    category,
    values: parsed.data.values,
    updatedBy: auth.email || auth.uid || 'admin',
  });

  return jsonWithHeaders({
    ok: true,
    written: result.written,
    filled: result.filled,
    total: result.total,
    rejected: result.rejected,
  });
}
