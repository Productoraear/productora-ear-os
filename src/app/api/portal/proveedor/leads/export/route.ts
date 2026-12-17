import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  authorizePortalProveedorApi,
  buildLeadsCsv,
  loadProviderWorkspace,
} from '@/lib/portal/provider-workspace-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest): Promise<NextResponse> {
  const traceId = randomUUID();
  const auth = await authorizePortalProveedorApi(request);
  if (!auth.ok) {
    return NextResponse.json(
      { ok: false, errorCode: 'UNAUTHORIZED', error: 'Sesión de proveedor requerida.', traceId },
      { status: 401, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const slug = new URL(request.url).searchParams.get('slug')?.trim().toLowerCase() || 'eduardo-martinez';
  try {
    const workspace = await loadProviderWorkspace(slug);
    const csv = buildLeadsCsv(workspace.leads);
    const safeFileSlug = slug.replace(/[^a-z0-9-_]/g, '-') || 'proveedor';
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="leads-${safeFileSlug}.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: 'SERVICE_UNAVAILABLE', error: 'No se pudo exportar el CSV.', traceId },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
