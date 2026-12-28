/**
 * BLOQUE 2 · Backfill idempotente de `ProviderFicha.primaryImageUrl`
 *
 * - Lee EXCLUSIVAMENTE cachés locales validados:
 *   1. D:\tmp\bloque2_washed_vendors.json (prioridad 1 · HTML disco)
 *   2. D:\tmp\bloque2_zip_washed.json     (prioridad 2 · ZIP real-photo)
 * - Prohibido inyectar URLs stock/placeholder (Unsplash, Pexels, etc.).
 * - Protege al 100 % registros `verified: true`, `OWNER_PORTAL`, `VERIFICADO_ADMIN`
 *   y perfiles `providerProfile` reclamados/verificados.
 * - Solo actualiza filas con `primaryImageUrl IS NULL`.
 * - Cero PII en logs ni en el reporte `.antigravity/reports/bloque2_backfill_images_report.json`.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const DISK_CACHE_PATH = 'D:/tmp/bloque2_washed_vendors.json';
const ZIP_CACHE_PATH = 'D:/tmp/bloque2_zip_washed.json';
const REPORT_PATH = path.resolve(
  process.cwd(),
  '.antigravity/reports/bloque2_backfill_images_report.json',
);

const STOCK_OR_INVALID_HOST_RE = /unsplash\.com|pexels\.com|placeholder|no-image|default-avatar/i;

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function isRealVendorImageUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 1024) return false;
  if (!(trimmed.startsWith('https://') || trimmed.startsWith('http://'))) return false;
  return !STOCK_OR_INVALID_HOST_RE.test(trimmed);
}

function loadEnvLocalDatabaseUrl(): void {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) {
    throw new Error('.env.local not found');
  }
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  let directUrl = '';
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const rawVal = trimmed.slice(eq + 1).trim();
    const val = rawVal.replace(/^["']|["']$/g, '');
    if (key === 'DIRECT_URL' && val) {
      directUrl = val;
    }
    if (key === 'POSTGRES_URL_NON_POOLING' && val && !directUrl) {
      directUrl = val;
    }
  }
  if (!directUrl) {
    throw new Error('DIRECT_URL (or POSTGRES_URL_NON_POOLING) missing in .env.local');
  }
  process.env.POSTGRES_URL_NON_POOLING = directUrl;
  process.env.POSTGRES_PRISMA_URL = directUrl;
  process.env.DATABASE_URL = directUrl;
}

interface WashedCacheRecord {
  externalSourceId?: string | number;
  primaryImage?: string | null;
}

interface CacheLoadStats {
  diskLoaded: number;
  zipLoaded: number;
  stockRejected: number;
  invalidRejected: number;
  uniqueKeys: number;
  uniqueVendorIds: number;
}

function buildImageMaps(): {
  byKey: Map<string, string>;
  byVendorId: Map<string, string>;
  stats: CacheLoadStats;
} {
  const byKey = new Map<string, string>();
  const byVendorId = new Map<string, string>();
  const stats: CacheLoadStats = {
    diskLoaded: 0,
    zipLoaded: 0,
    stockRejected: 0,
    invalidRejected: 0,
    uniqueKeys: 0,
    uniqueVendorIds: 0,
  };

  const sources: { path: string; label: 'disk' | 'zip' }[] = [
    { path: DISK_CACHE_PATH, label: 'disk' },
    { path: ZIP_CACHE_PATH, label: 'zip' },
  ];

  for (const src of sources) {
    if (!fs.existsSync(src.path)) {
      console.warn(`[WARN] Cache file missing, skipping: ${src.path}`);
      continue;
    }
    const raw = JSON.parse(fs.readFileSync(src.path, 'utf8')) as unknown;
    const records: WashedCacheRecord[] = Array.isArray(raw) ? raw : [];

    for (const rec of records) {
      const extId =
        rec.externalSourceId !== undefined && rec.externalSourceId !== null
          ? String(rec.externalSourceId).trim()
          : '';
      if (!extId) continue;

      const candidate = rec.primaryImage;
      if (typeof candidate !== 'string' || !candidate.trim()) {
        stats.invalidRejected += 1;
        continue;
      }
      const trimmed = candidate.trim();
      if (STOCK_OR_INVALID_HOST_RE.test(trimmed)) {
        stats.stockRejected += 1;
        continue;
      }
      if (!isRealVendorImageUrl(trimmed)) {
        stats.invalidRejected += 1;
        continue;
      }

      const key = `cosecha:${sha256Hex(extId).slice(0, 24)}`;
      if (!byKey.has(key)) byKey.set(key, trimmed);
      if (!byVendorId.has(extId)) byVendorId.set(extId, trimmed);
      if (src.label === 'disk') stats.diskLoaded += 1;
      else stats.zipLoaded += 1;
    }
  }

  stats.uniqueKeys = byKey.size;
  stats.uniqueVendorIds = byVendorId.size;
  return { byKey, byVendorId, stats };
}

function hasProtectedSource(sources: readonly string[]): boolean {
  return sources.some((s) => /OWNER_PORTAL|VERIFICADO_ADMIN/i.test(s));
}

async function main(): Promise<void> {
  loadEnvLocalDatabaseUrl();
  const prisma = new PrismaClient();
  const startedAt = new Date().toISOString();

  try {
    const { byKey, byVendorId, stats: cacheStats } = buildImageMaps();

    const protectedProfiles = await prisma.providerProfile.findMany({
      where: {
        OR: [
          { isVerified: true },
          { claimStatus: { in: ['CLAIMED_PENDING_VERIFICATION', 'VERIFIED_ACTIVE'] } },
        ],
      },
      select: { slug: true },
    });
    const protectedSlugs = new Set<string>(
      protectedProfiles
        .map((p) => (p.slug ? p.slug.trim().toLowerCase() : ''))
        .filter(Boolean),
    );

    const candidates = await prisma.providerFicha.findMany({
      where: {
        primaryImageUrl: null,
        verified: false,
      },
      select: {
        key: true,
        vendorId: true,
        slug: true,
        sources: true,
        completeness: true,
        matchMode: true,
      },
    });

    let protectedSkipped = 0;
    let noCacheMatch = 0;
    const toUpdate: { key: string; url: string }[] = [];

    for (const row of candidates) {
      const slugNorm = row.slug ? row.slug.trim().toLowerCase() : '';
      if (hasProtectedSource(row.sources) || (slugNorm && protectedSlugs.has(slugNorm))) {
        protectedSkipped += 1;
        continue;
      }
      const url =
        byKey.get(row.key) ?? (row.vendorId ? byVendorId.get(row.vendorId.trim()) : undefined);
      if (!url || !isRealVendorImageUrl(url)) {
        noCacheMatch += 1;
        continue;
      }
      toUpdate.push({ key: row.key, url });
    }

    const CHUNK_SIZE = 50;
    let updatedCount = 0;
    for (let i = 0; i < toUpdate.length; i += CHUNK_SIZE) {
      const chunk = toUpdate.slice(i, i + CHUNK_SIZE);
      const results = await Promise.all(
        chunk.map((item) =>
          prisma.providerFicha.updateMany({
            where: {
              key: item.key,
              primaryImageUrl: null,
              verified: false,
            },
            data: { primaryImageUrl: item.url },
          }),
        ),
      );
      for (const r of results) {
        updatedCount += r.count;
      }
    }

    const [
      totalRows,
      protectedVerifiedCount,
      withPhotoTotal,
      tierAIndexableCount,
      tierBWithPhotoCount,
      cosechaTierATotal,
      cosechaTierAWithPhoto,
    ] = await Promise.all([
      prisma.providerFicha.count(),
      prisma.providerFicha.count({ where: { verified: true } }),
      prisma.providerFicha.count({ where: { primaryImageUrl: { not: null } } }),
      prisma.providerFicha.count({
        where: {
          primaryImageUrl: { not: null },
          completeness: { gte: 70 },
          slug: { not: null },
        },
      }),
      prisma.providerFicha.count({
        where: {
          primaryImageUrl: { not: null },
          completeness: { lt: 70 },
        },
      }),
      prisma.providerFicha.count({ where: { matchMode: 'EXTERNAL_SOURCE_ID_TIER_A' } }),
      prisma.providerFicha.count({
        where: {
          matchMode: 'EXTERNAL_SOURCE_ID_TIER_A',
          primaryImageUrl: { not: null },
        },
      }),
    ]);

    const report = {
      startedAt,
      finishedAt: new Date().toISOString(),
      cacheStats,
      candidatesScanned: candidates.length,
      protectedSkipped,
      noCacheMatch,
      updatedCount,
      dbCounts: {
        totalRows,
        protectedVerifiedCount,
        withPhotoTotal,
        tierAIndexableCount,
        tierBWithPhotoCount,
        cosechaTierATotal,
        cosechaTierAWithPhoto,
      },
      policy: {
        stockUrlsAllowed: false,
        overwritesExistingPrimaryImageUrl: false,
        overwritesProtectedRows: false,
        zeroPii: true,
      },
    };

    fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
    fs.writeFileSync(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('[FATAL] bloque2_backfill_images failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
