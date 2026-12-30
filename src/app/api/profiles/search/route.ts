export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  sanitizePublicDirectoryProviders,
  searchProvidersServer,
} from '@/lib/providers/directory-search-server';
import { requireAdmin } from '@/lib/security/adminGuard';

const booleanQuery = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((v) => v === true || v === 'true' || v === '1');

const ProfilesSearchQuerySchema = z.object({
  category: z.string().trim().max(80).nullable().optional(),
  province: z.string().trim().max(80).nullable().optional(),
  subcategory: z.string().trim().max(80).nullable().optional(),
  maxPrice: z.coerce.number().int().min(0).max(1_000_000).nullable().optional(),
  q: z.string().trim().max(160).optional().default(''),
  page: z.coerce.number().int().min(1).max(500).optional().default(1),
  limit: z.coerce.number().int().min(1).max(200).optional().default(24),
  aforoMin: z.coerce.number().int().min(1).max(20000).nullable().optional(),
  exclusividad: booleanQuery.optional(),
  alojamiento: booleanQuery.optional(),
  cocinaPropia: booleanQuery.optional(),
  sonidoPropio: booleanQuery.optional(),
  alergenos: booleanQuery.optional(),
  dron: booleanQuery.optional(),
  iluminacionDmx: booleanQuery.optional(),
});

export async function GET(request: Request): Promise<NextResponse> {
  const traceId = randomUUID();
  const { searchParams } = new URL(request.url);

  const rawMaxPrice = searchParams.get('maxPrice');
  const rawAforo = searchParams.get('aforoMin');
  const parsed = ProfilesSearchQuerySchema.safeParse({
    category:
      searchParams.get('category') ||
      searchParams.get('cat') ||
      searchParams.get('categoria') ||
      null,
    province:
      searchParams.get('province') ||
      searchParams.get('provincia') ||
      searchParams.get('prov') ||
      searchParams.get('location') ||
      null,
    subcategory:
      searchParams.get('subcategory') ||
      searchParams.get('subcat') ||
      searchParams.get('sub') ||
      null,
    maxPrice: rawMaxPrice && rawMaxPrice.trim().length > 0 ? rawMaxPrice : null,
    q: searchParams.get('q') || searchParams.get('search') || '',
    page: searchParams.get('page') ?? 1,
    limit: searchParams.get('limit') ?? 24,
    aforoMin: rawAforo && rawAforo.trim().length > 0 ? rawAforo : null,
    exclusividad: searchParams.get('exclusividad') ?? undefined,
    alojamiento: searchParams.get('alojamiento') ?? undefined,
    cocinaPropia: searchParams.get('cocinaPropia') ?? undefined,
    sonidoPropio: searchParams.get('sonidoPropio') ?? undefined,
    alergenos: searchParams.get('alergenos') ?? undefined,
    dron: searchParams.get('dron') ?? undefined,
    iluminacionDmx: searchParams.get('iluminacionDmx') ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        success: false,
        errorCode: 'INVALID_QUERY',
        error: parsed.error.issues[0]?.message ?? 'Parámetros de búsqueda inválidos.',
        traceId,
      },
      { status: 400 },
    );
  }

  const input = parsed.data;

  // Bloque S7 · Fail-closed: third-party listings are strictly internal (/admin/*).
  const adminAuth = await requireAdmin(request);
  if (!adminAuth.ok) {
    return NextResponse.json({
      ok: true,
      success: true,
      traceId,
      total: 0,
      page: input.page,
      limit: input.limit,
      totalPages: 0,
      providers: [],
      items: [],
      source: 'STATIC_EDGE_SYNCHRONIZED',
      publicDirectoryClosed: true,
    });
  }

  try {
    const result = await searchProvidersServer({
      category: input.category,
      province: input.province,
      subcategory: input.subcategory,
      maxPrice: input.maxPrice ?? null,
      q: input.q,
      page: input.page,
      limit: input.limit,
      aforoMin: input.aforoMin ?? null,
      exclusividad: input.exclusividad,
      alojamiento: input.alojamiento,
      cocinaPropia: input.cocinaPropia,
      sonidoPropio: input.sonidoPropio,
      alergenos: input.alergenos,
      dron: input.dron,
      iluminacionDmx: input.iluminacionDmx,
      requestUrl: request.url,
      allowInternalThirdParty: true,
    });

    const sanitizedProviders = sanitizePublicDirectoryProviders(result.providers);

    return NextResponse.json({
      ok: true,
      success: true,
      traceId,
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: result.totalPages,
      providers: sanitizedProviders,
      items: sanitizedProviders,
      source: result.source,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error en búsqueda de proveedores';
    console.error('[PROFILES-SEARCH]', traceId, message);
    return NextResponse.json(
      {
        ok: false,
        success: false,
        errorCode: 'SEARCH_UNAVAILABLE',
        error: 'No se pudo completar la búsqueda en el directorio.',
        traceId,
      },
      { status: 503 },
    );
  }
}
