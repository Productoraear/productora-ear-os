/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · EXPORTADOR / DATA TAKEOUT RGPD (W53_T27)
 * ════════════════════════════════════════════════════════════════════════════
 * GET /api/career/export?format=csv|json&scope=all|catalog|metrics|fans|contracts
 * Devuelve el paquete de datos del artista como descarga (Content-Disposition).
 *
 *   1. SEGURIDAD (SEC-1/SEC-3): la identidad se resuelve en servidor con
 *      `CAREER_OWNER_ARTIST_ID`; sin ella → 401. Cero identidad del cliente.
 *   2. STREAMING: CSV se sirve chunk a chunk (ReadableStream) con límites de
 *      filas por sección (`SCOPE_LIMITS`) — memoria acotada, cada chunk es una
 *      línea completa.
 *   3. HONESTIDAD (AF-1/AF-5): fallo de BD → 503 con `probed/source/mode/
 *      checkedAt`; fichero con 0 filas es legítimo (solo cabeceras), jamás un
 *      JSON de error disfrazado de descarga.
 *   4. DATOS PERSONALES: el fichero es la única salida (INV-14); el nombre de
 *      descarga NO incluye el artistId (evita fuga en cabeceras/proxies).
 *   5. CERO `any`, selecciones quirúrgicas (INV-20), dinero en céntimos.
 * ════════════════════════════════════════════════════════════════════════════
 */
import { prisma } from '@/lib/prisma';
import { resolveOwnerArtistId } from '@/app/api/artist/career/metrics/route';
import {
  SCOPE_LIMITS,
  buildPackageJson,
  csvHeadersForScope,
  csvLine,
  csvRowForScope,
  csvSectionComment,
  exportFormatSchema,
  exportScopeSchema,
  type CatalogRow,
  type ContractRow,
  type ExportFormat,
  type ExportPackage,
  type ExportScope,
  type FanRow,
  type MetricRow,
} from '@/lib/career/export';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Convierte una fecha Date o null a ISO o null (nunca se inventa una fecha). */
function toIso(date: Date | null): string | null {
  return date === null ? null : date.toISOString();
}

interface LoadedSections {
  readonly catalog: readonly CatalogRow[];
  readonly metrics: readonly MetricRow[];
  readonly fans: readonly FanRow[];
  readonly contracts: readonly ContractRow[];
}

async function loadSections(artistId: string): Promise<LoadedSections> {
  const [releases, metrics, fans, contracts] = await Promise.all([
    prisma.release.findMany({
      where: { artistId },
      select: {
        title: true,
        type: true,
        upc: true,
        releaseDate: true,
        tracks: {
          select: { title: true, trackNumber: true, isrc: true, iswc: true, durationSec: true },
          orderBy: { trackNumber: 'asc' },
        },
      },
      orderBy: { releaseDate: 'desc' },
      take: SCOPE_LIMITS.catalog,
    }),
    prisma.metricSnapshot.findMany({
      where: { artistId },
      select: { platformId: true, metric: true, value: true, capturedAt: true, source: true },
      orderBy: { capturedAt: 'desc' },
      take: SCOPE_LIMITS.metrics,
    }),
    prisma.fanContact.findMany({
      where: { artistId },
      select: {
        displayName: true,
        email: true,
        phone: true,
        city: true,
        country: true,
        consent: true,
        consentAt: true,
        source: true,
        lastSeenAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: SCOPE_LIMITS.fans,
    }),
    prisma.contract.findMany({
      where: { artistId },
      select: {
        title: true,
        counterparty: true,
        status: true,
        amountCents: true,
        currency: true,
        signedAt: true,
        expiresAt: true,
        documentUrl: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: SCOPE_LIMITS.contracts,
    }),
  ]);

  const catalog: CatalogRow[] = [];
  for (const release of releases) {
    for (const track of release.tracks) {
      catalog.push({
        releaseTitle: release.title,
        releaseType: release.type,
        upc: release.upc,
        releaseDate: toIso(release.releaseDate),
        trackTitle: track.title,
        trackNumber: track.trackNumber,
        isrc: track.isrc,
        iswc: track.iswc,
        durationSec: track.durationSec,
      });
    }
  }

  const metricRows: MetricRow[] = metrics.map((row) => ({
    platformId: row.platformId,
    metric: row.metric,
    value: row.value,
    capturedAt: row.capturedAt.toISOString(),
    source: row.source,
  }));

  const fanRows: FanRow[] = fans.map((row) => ({
    displayName: row.displayName,
    email: row.email,
    phone: row.phone,
    city: row.city,
    country: row.country,
    consent: row.consent,
    consentAt: toIso(row.consentAt),
    source: row.source,
    lastSeenAt: toIso(row.lastSeenAt),
    createdAt: row.createdAt.toISOString(),
  }));

  const contractRows: ContractRow[] = contracts.map((row) => ({
    title: row.title,
    counterparty: row.counterparty,
    status: row.status,
    amountCents: row.amountCents,
    currency: row.currency,
    signedAt: toIso(row.signedAt),
    expiresAt: toIso(row.expiresAt),
    documentUrl: row.documentUrl,
    createdAt: row.createdAt.toISOString(),
  }));

  return {
    catalog,
    metrics: metricRows,
    fans: fanRows,
    contracts: contractRows,
  };
}

type SectionName = Exclude<ExportScope, 'all'>;

const SECTION_ORDER: readonly SectionName[] = ['catalog', 'metrics', 'fans', 'contracts'];

function sectionsForScope(
  scope: ExportScope,
  loaded: LoadedSections,
): readonly { readonly scope: SectionName; readonly rows: readonly unknown[] }[] {
  const names: SectionName[] = scope === 'all' ? [...SECTION_ORDER] : [scope];
  return names.map((name) => ({ scope: name, rows: loaded[name] as readonly unknown[] }));
}

/** Stream CSV: BOM + cabecera de metadatos + secciones línea a línea. */
function csvStream(
  sections: readonly { readonly scope: SectionName; readonly rows: readonly unknown[] }[],
  multiSection: boolean,
  generatedAt: string,
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(`\uFEFF# Career OS data takeout · ${generatedAt}\r\n`));
      for (const section of sections) {
        if (multiSection) {
          controller.enqueue(encoder.encode(csvSectionComment(section.scope)));
        }
        controller.enqueue(encoder.encode(csvLine(csvHeadersForScope(section.scope))));
        for (const row of section.rows) {
          controller.enqueue(encoder.encode(csvLine(csvRowForScope(section.scope, row))));
        }
      }
      controller.close();
    },
  });
}

/** JSON estructurado (RGPD Art. 20): paquete completo en un único chunk. */
function packageForScope(
  scope: ExportScope,
  loaded: LoadedSections,
  artistId: string,
  generatedAt: string,
): ExportPackage {
  const base = {
    generatedAt,
    artistId,
    schema: 'career_os_data_takeout_v1' as const,
  };
  switch (scope) {
    case 'all':
      return {
        ...base,
        catalog: loaded.catalog,
        metrics: loaded.metrics,
        fans: loaded.fans,
        contracts: loaded.contracts,
      };
    case 'catalog':
      return { ...base, catalog: loaded.catalog, metrics: [], fans: [], contracts: [] };
    case 'metrics':
      return { ...base, catalog: [], metrics: loaded.metrics, fans: [], contracts: [] };
    case 'fans':
      return { ...base, catalog: [], metrics: [], fans: loaded.fans, contracts: [] };
    case 'contracts':
      return { ...base, catalog: [], metrics: [], fans: [], contracts: loaded.contracts };
  }
}

function jsonBody(
  scope: ExportScope,
  loaded: LoadedSections,
  artistId: string,
  generatedAt: string,
): string {
  return buildPackageJson(packageForScope(scope, loaded, artistId, generatedAt));
}

function jsonError(code: string, checkedAt: string, status: number): Response {
  return new Response(
    JSON.stringify({
      ok: false,
      probed: false,
      source: 'unavailable',
      mode: 'SIMULADO',
      checkedAt,
      code,
    }),
    {
      status,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    },
  );
}

export async function GET(req: Request): Promise<Response> {
  const artistId = resolveOwnerArtistId();
  const checkedAt = new Date().toISOString();
  if (artistId === null) {
    return jsonError('ARTIST_NOT_CONFIGURED', checkedAt, 401);
  }

  const url = new URL(req.url);
  const formatRaw = url.searchParams.get('format') ?? 'csv';
  const scopeRaw = url.searchParams.get('scope') ?? 'all';
  const formatParsed = exportFormatSchema.safeParse(formatRaw);
  const scopeParsed = exportScopeSchema.safeParse(scopeRaw);
  if (!formatParsed.success || !scopeParsed.success) {
    return jsonError('PARAMS_INVALID', checkedAt, 400);
  }
  const format = formatParsed.data as ExportFormat;
  const scope = scopeParsed.data as ExportScope;

  let loaded: LoadedSections;
  try {
    loaded = await loadSections(artistId);
  } catch {
    return jsonError('DB_UNAVAILABLE', checkedAt, 503);
  }

  const generatedAt = new Date().toISOString();
  const stamp = generatedAt.replace(/[:.]/g, '-');
  const sections = sectionsForScope(scope, loaded);
  const multiSection = scope === 'all';

  if (format === 'json') {
    const body = jsonBody(scope, loaded, artistId, generatedAt);
    return new Response(body, {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="career_export_${scope}_${stamp}.json"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  const stream = csvStream(sections, multiSection, generatedAt);
  return new Response(stream, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="career_export_${scope}_${stamp}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}

