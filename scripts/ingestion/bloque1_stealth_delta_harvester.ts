#!/usr/bin/env tsx
/**
 * ════════════════════════════════════════════════════════════════════════════
 * OPERACIÓN COSECHA TOTAL · BLOQUE 1 — COSECHADOR DELTA SIGILOSO (n8n-READY)
 * ════════════════════════════════════════════════════════════════════════════
 * - Extracción listing-first (`data-vendor-info` + URL foto en tarjeta), >10×
 *   menos peticiones HTTP que abrir fichas individuales.
 * - Cola priorizada sobre los huecos reales a `0` (provincia × categoría core)
 *   calculados en directo contra PostgreSQL (`ProviderFicha`).
 * - Cursor persistente Zero-PII: `.antigravity/reports/estado_cosecha_bloque1.json`.
 * - Concurrencia estricta = 1, rotación de User-Agent/viewport, pausas
 *   estocásticas humanizadas (3,5–8,5 s/página · 12–25 s/lote).
 * - Circuit Breaker inmediato ante HTTP 403/429/503 o firma Cloudflare/CAPTCHA:
 *   jamás intenta resolver ni evadir un challenge; guarda cursor y sale con Exit 2.
 * - Listo para lotes diarios desde n8n: emite JSON limpio en stdout.
 *
 * Uso:
 *   Dry-run (0 HTTP):
 *     node ./node_modules/tsx/dist/cli.mjs scripts/ingestion/bloque1_stealth_delta_harvester.ts --dry-run --batch-size=10
 *   Lote real (requiere aprobación CEO):
 *     node ./node_modules/tsx/dist/cli.mjs scripts/ingestion/bloque1_stealth_delta_harvester.ts --apply --batch-size=5 --max-pages=2
 * ════════════════════════════════════════════════════════════════════════════
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';

const CURSOR_PATH = path.join(
  process.cwd(),
  '.antigravity',
  'reports',
  'estado_cosecha_bloque1.json',
);
const BATCH_OUTPUT_CACHE = 'D:\\tmp\\bloque1_last_batch_washed.json';

const SPAIN_PROVINCES: readonly string[] = [
  'Álava', 'Albacete', 'Alicante', 'Almería', 'Asturias', 'Ávila', 'Badajoz',
  'Baleares', 'Barcelona', 'Burgos', 'Cáceres', 'Cádiz', 'Cantabria', 'Castellón',
  'Ceuta', 'Ciudad Real', 'Córdoba', 'Cuenca', 'Girona', 'Granada', 'Guadalajara',
  'Gipuzkoa', 'Huelva', 'Huesca', 'Jaén', 'A Coruña', 'La Rioja', 'Las Palmas',
  'León', 'Lleida', 'Lugo', 'Madrid', 'Málaga', 'Melilla', 'Murcia', 'Navarra',
  'Ourense', 'Palencia', 'Pontevedra', 'Salamanca', 'Segovia', 'Sevilla', 'Soria',
  'Tarragona', 'Santa Cruz de Tenerife', 'Teruel', 'Toledo', 'Valencia',
  'Valladolid', 'Bizkaia', 'Zamora', 'Zaragoza',
];

const CORE_CATEGORIES: readonly { readonly label: string; readonly slug: string; readonly aliases: readonly string[] }[] = [
  { label: 'Fincas', slug: 'fincas', aliases: ['finca', 'fincas'] },
  { label: 'Banquetes', slug: 'banquetes', aliases: ['banquete', 'banquetes', 'restaurante'] },
  { label: 'Fotógrafos', slug: 'fotografos', aliases: ['foto', 'fotografos', 'fotografia'] },
  { label: 'Música', slug: 'musica', aliases: ['musica', 'dj', 'orquesta'] },
  { label: 'Organización Bodas', slug: 'organizacion-bodas', aliases: ['organizacion', 'wedding', 'planner'] },
  { label: 'Animación', slug: 'animacion', aliases: ['animacion', 'espectaculo'] },
  { label: 'Floristerías', slug: 'floristerias', aliases: ['flor', 'floristeria', 'floristerias'] },
  { label: 'Coches de boda', slug: 'coches-de-boda', aliases: ['coche', 'coches', 'transporte', 'autobus'] },
  { label: 'Vídeo', slug: 'video', aliases: ['video', 'vídeo', 'film'] },
  { label: 'Detalles de bodas', slug: 'detalles-de-bodas', aliases: ['detalle', 'detalles', 'invitacion'] },
];

const USER_AGENTS: readonly string[] = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
];

const VIEWPORTS: readonly string[] = ['1440x900', '1366x768', '1536x864', '1280x800'];

const SOURCE_PROVINCE_SLUG_OVERRIDES: Readonly<Record<string, string>> = Object.freeze({
  gipuzkoa: 'guipuzcoa',
  bizkaia: 'vizcaya',
  ourense: 'orense',
  baleares: 'islas-baleares',
});

function buildSourceListingUrl(sourceBaseUrl: string, task: QueueTask, page: number): string {
  const sourceProvSlug = SOURCE_PROVINCE_SLUG_OVERRIDES[task.provinceSlug] ?? task.provinceSlug;
  let routePath: string;
  if (task.categorySlug === 'banquetes') {
    routePath = `/bodas/banquetes/${sourceProvSlug}`;
  } else if (task.categorySlug === 'fincas') {
    routePath = `/bodas/banquetes/fincas/${sourceProvSlug}`;
  } else {
    routePath = `/bodas/proveedores/${task.categorySlug}/${sourceProvSlug}`;
  }
  return page === 1 ? `${sourceBaseUrl}${routePath}` : `${sourceBaseUrl}${routePath}?NumPage=${page}`;
}

const CHALLENGE_PATTERNS: readonly RegExp[] = [
  /cf-browser-verification/i,
  /challenge-platform/i,
  /captcha-delivery/i,
  /hcaptcha/i,
  /recaptcha/i,
  /turnstile/i,
  /verify you are human/i,
  /just a moment\.\.\./i,
];

interface QueueTask {
  readonly key: string;
  readonly province: string;
  readonly provinceSlug: string;
  readonly category: string;
  readonly categorySlug: string;
  readonly currentCount: number;
  readonly priority: 'GAP_ZERO' | 'UNDER_100';
}

interface BatchRunLog {
  readonly ranAt: string;
  readonly mode: 'DRY_RUN' | 'APPLY';
  readonly tasksProcessed: number;
  readonly httpRequests: number;
  readonly vendorsExtracted: number;
  readonly circuitBreakerTripped: boolean;
  readonly lastHttpStatus: number | null;
}

interface HarvestCursorState {
  schemaVersion: 1;
  updatedAt: string;
  queueTotal: number;
  cursorIndex: number;
  completedKeys: string[];
  circuitBreakerTripped: boolean;
  lastHttpStatus: number | null;
  pausedAt: string | null;
  pausedReason: string | null;
  batchRuns: BatchRunLog[];
}

interface ExtractedCardRecord {
  externalSourceId: string;
  sourceKind: 'CARD';
  name: string;
  category: string;
  province: string;
  municipality: string;
  postalCode: string;
  streetAddress: string;
  lat: null;
  lng: null;
  priceEur: number | null;
  rating: number | null;
  reviewsCount: number;
  faqsCount: number;
  attributesCount: number;
  validPhotoCount: number;
  primaryImage: string;
  htmlSha256: string;
  tier: 'A' | 'B' | 'C';
  score: number;
}

function slugifyEs(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normKey(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function scrubBrandNoise(raw: string): string {
  return raw
    .replace(/https?:\/\/[^\s"'<>)]+/gi, (url) => (/(?:bodas\.net|zankyou|weddingwire)/i.test(url) ? '' : url))
    .replace(/\b(?:www\.)?(?:bodas\.net|zankyou(?:\.es)?|weddingwire(?:\.com)?)\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function decodeHtmlEntities(text: string): string {
  if (!text.includes('&')) return text;
  return text
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ');
}

function randomInt(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function loadEnvLocal(): void {
  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (!m) continue;
    const key = m[1];
    const val = m[2].trim().replace(/^["']|["']$/g, '');
    if (key === 'DIRECT_URL' || key === 'POSTGRES_URL_NON_POOLING' || !process.env[key]) {
      process.env[key] = val;
    }
  }
}

function loadCursor(): HarvestCursorState {
  if (fs.existsSync(CURSOR_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(CURSOR_PATH, 'utf8')) as Partial<HarvestCursorState>;
      if (parsed && parsed.schemaVersion === 1 && Array.isArray(parsed.completedKeys)) {
        return {
          schemaVersion: 1,
          updatedAt: parsed.updatedAt ?? new Date().toISOString(),
          queueTotal: typeof parsed.queueTotal === 'number' ? parsed.queueTotal : 0,
          cursorIndex: typeof parsed.cursorIndex === 'number' ? parsed.cursorIndex : 0,
          completedKeys: parsed.completedKeys,
          circuitBreakerTripped: Boolean(parsed.circuitBreakerTripped),
          lastHttpStatus: typeof parsed.lastHttpStatus === 'number' ? parsed.lastHttpStatus : null,
          pausedAt: parsed.pausedAt ?? null,
          pausedReason: parsed.pausedReason ?? null,
          batchRuns: Array.isArray(parsed.batchRuns) ? parsed.batchRuns.slice(-50) : [],
        };
      }
    } catch {
      // Rebuild fresh cursor if malformed
    }
  }
  return {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    queueTotal: 0,
    cursorIndex: 0,
    completedKeys: [],
    circuitBreakerTripped: false,
    lastHttpStatus: null,
    pausedAt: null,
    pausedReason: null,
    batchRuns: [],
  };
}

function saveCursor(state: HarvestCursorState): void {
  state.updatedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(CURSOR_PATH), { recursive: true });
  fs.writeFileSync(CURSOR_PATH, JSON.stringify(state, null, 2), 'utf8');
}

function matchCoreCategoryLabel(rawCat: string): string | null {
  const k = normKey(rawCat);
  if (!k) return null;
  for (const c of CORE_CATEGORIES) {
    if (c.aliases.some((alias) => k.includes(alias))) return c.label;
  }
  return null;
}

async function buildPrioritizedQueueFromDb(): Promise<QueueTask[]> {
  loadEnvLocal();
  const dbUrl = process.env.DIRECT_URL || process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_PRISMA_URL;
  const provCatCounts = new Map<string, number>();

  if (dbUrl) {
    const prisma = new PrismaClient({ datasources: { db: { url: dbUrl } } });
    try {
      const rows = await prisma.providerFicha.findMany({
        select: { province: true, category: true },
      });
      for (const r of rows) {
        const provNorm = normKey(r.province ?? '');
        const coreLabel = matchCoreCategoryLabel(r.category ?? '');
        if (!provNorm || !coreLabel) continue;
        const mapKey = `${provNorm}|${normKey(coreLabel)}`;
        provCatCounts.set(mapKey, (provCatCounts.get(mapKey) ?? 0) + 1);
      }
    } finally {
      await prisma.$disconnect();
    }
  }

  const gapZeroTasks: QueueTask[] = [];
  const under100Tasks: QueueTask[] = [];

  for (const province of SPAIN_PROVINCES) {
    const pNorm = normKey(province);
    const pSlug = slugifyEs(province);
    for (const cat of CORE_CATEGORIES) {
      const count = provCatCounts.get(`${pNorm}|${normKey(cat.label)}`) ?? 0;
      const key = `${pSlug}:${cat.slug}`;
      if (count === 0) {
        gapZeroTasks.push({
          key,
          province,
          provinceSlug: pSlug,
          category: cat.label,
          categorySlug: cat.slug,
          currentCount: 0,
          priority: 'GAP_ZERO',
        });
      } else if (count < 100) {
        under100Tasks.push({
          key,
          province,
          provinceSlug: pSlug,
          category: cat.label,
          categorySlug: cat.slug,
          currentCount: count,
          priority: 'UNDER_100',
        });
      }
    }
  }

  under100Tasks.sort((a, b) => a.currentCount - b.currentCount);
  return [...gapZeroTasks, ...under100Tasks];
}

function detectChallenge(html: string): string | null {
  for (const re of CHALLENGE_PATTERNS) {
    if (re.test(html)) return re.source;
  }
  return null;
}

function parseListingCardsFromHtml(html: string, task: QueueTask): ExtractedCardRecord[] {
  const results: ExtractedCardRecord[] = [];
  const needle = 'data-vendor-info=';
  let pos = 0;

  while (pos < html.length && results.length < 120) {
    const idx = html.indexOf(needle, pos);
    if (idx < 0) break;
    const q = html[idx + needle.length];
    if (q !== '"' && q !== "'") {
      pos = idx + needle.length;
      continue;
    }
    const start = idx + needle.length + 1;
    const end = html.indexOf(q, start);
    if (end < 0 || end - start > 8000) {
      pos = start;
      continue;
    }
    pos = end + 1;

    try {
      const parsed = JSON.parse(decodeHtmlEntities(html.slice(start, end))) as Record<string, unknown>;
      const rawId = parsed.id ?? parsed.vendorId ?? parsed.id_empresa;
      const vid = String(rawId ?? '').replace(/\D+/g, '');
      const beforeCard = html.slice(Math.max(0, idx - 600), idx);
      const ecNameMatch = /data-ec-name=["']([^"']+)["']/i.exec(beforeCard);
      const name = scrubBrandNoise(
        decodeHtmlEntities(String(parsed.name ?? parsed.businessName ?? ecNameMatch?.[1] ?? '')),
      );
      if (!vid || name.length < 2) continue;

      const nearby = html.slice(Math.max(0, idx - 600), Math.min(html.length, end + 2800));
      const allImgs = [
        ...nearby.matchAll(/https:\/\/cdn\d*\.bodas\.net\/vendor\/\d+\/[^\s"'<>)]+\.(?:webp|jpg|jpeg|png)/gi),
      ].map((m) => m[0]);
      const preferredImg =
        allImgs.find((u) => /\/960\//.test(u)) ||
        allImgs.find((u) => /\/640\//.test(u)) ||
        allImgs[0] ||
        '';
      const rawImg =
        (typeof parsed.image === 'string' && parsed.image.startsWith('http') ? parsed.image : '') ||
        (typeof parsed.photo === 'string' && parsed.photo.startsWith('http') ? parsed.photo : '') ||
        preferredImg;

      const addrObj =
        parsed.address && typeof parsed.address === 'object'
          ? (parsed.address as Record<string, unknown>)
          : null;
      const postalCode = scrubBrandNoise(decodeHtmlEntities(String(addrObj?.postal_code ?? ''))).slice(0, 20);
      const streetAddress = scrubBrandNoise(decodeHtmlEntities(String(addrObj?.addr1 ?? ''))).slice(0, 200);

      const rawPrice = Number(parsed.price);
      const priceEur = Number.isFinite(rawPrice) && rawPrice > 0 && rawPrice < 500000 ? rawPrice : null;
      const rawRating = Number(parsed.rating);
      const rating = Number.isFinite(rawRating) && rawRating >= 0 && rawRating <= 5 ? rawRating : null;
      const rawReviews = Number(parsed.reviews);
      const reviewsCount = Number.isFinite(rawReviews) && rawReviews > 0 ? Math.round(rawReviews) : 0;
      const hasImg = Boolean(rawImg);

      // Conservative pre-tier score aligned with listing-quality-tier.ts
      const score = (hasImg ? 10 : 0) + (priceEur !== null ? 25 : 0) + 15 + (rating !== null ? 10 : 0);
      const tier: 'A' | 'B' | 'C' = score >= 70 && hasImg ? 'A' : score >= 40 ? 'B' : 'C';

      results.push({
        externalSourceId: vid,
        sourceKind: 'CARD',
        name: name.slice(0, 200),
        category: task.category,
        province: task.province,
        municipality: scrubBrandNoise(decodeHtmlEntities(String(parsed.city ?? parsed.location ?? ''))).slice(0, 120),
        postalCode,
        streetAddress,
        lat: null,
        lng: null,
        priceEur,
        rating,
        reviewsCount,
        faqsCount: 0,
        attributesCount: 3 + (priceEur !== null ? 2 : 0) + (rating !== null ? 1 : 0),
        validPhotoCount: hasImg ? 1 : 0,
        primaryImage: rawImg,
        htmlSha256: crypto.createHash('sha256').update(`b1:${task.key}:${vid}:${name}`).digest('hex'),
        tier,
        score,
      });
    } catch {
      // Ignore malformed card JSON
    }
  }
  return results;
}

function getNumericArg(flag: string, fallback: number): number {
  const hit = process.argv.find((a) => a.startsWith(`--${flag}=`));
  if (!hit) return fallback;
  const n = Number.parseInt(hit.slice(flag.length + 3), 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

async function run(): Promise<void> {
  loadEnvLocal();
  const apply = process.argv.includes('--apply');
  const resetBreaker = process.argv.includes('--reset-breaker');
  const batchSize = Math.min(25, getNumericArg('batch-size', 5));
  const maxPages = Math.min(10, getNumericArg('max-pages', 2));
  const sourceBaseUrl = (process.env.BLOQUE1_SOURCE_BASE_URL || '').trim().replace(/\/+$/, '');

  const queue = await buildPrioritizedQueueFromDb();
  const gapZeroTotal = queue.filter((t) => t.priority === 'GAP_ZERO').length;
  const cursor = loadCursor();

  if (resetBreaker) {
    cursor.circuitBreakerTripped = false;
    cursor.pausedReason = null;
    cursor.pausedAt = null;
  }

  const completedSet = new Set(cursor.completedKeys);
  const pending = queue.filter((t) => !completedSet.has(t.key));
  const selectedBatch = pending.slice(0, batchSize);
  cursor.queueTotal = queue.length;

  if (!apply) {
    const previewRun: BatchRunLog = {
      ranAt: new Date().toISOString(),
      mode: 'DRY_RUN',
      tasksProcessed: selectedBatch.length,
      httpRequests: 0,
      vendorsExtracted: 0,
      circuitBreakerTripped: cursor.circuitBreakerTripped,
      lastHttpStatus: cursor.lastHttpStatus,
    };
    cursor.batchRuns = [...cursor.batchRuns, previewRun].slice(-50);
    saveCursor(cursor);

    console.log(
      JSON.stringify(
        {
          mode: 'DRY_RUN',
          httpRequestsMade: 0,
          piiIncluded: false,
          sourceConfigured: Boolean(sourceBaseUrl),
          queueTotal: queue.length,
          gapZeroRemaining: gapZeroTotal,
          under100Remaining: queue.length - gapZeroTotal,
          completedSoFar: cursor.completedKeys.length,
          circuitBreakerTripped: cursor.circuitBreakerTripped,
          cursorFile: CURSOR_PATH,
          nextBatchSize: selectedBatch.length,
          maxPagesPerTask: maxPages,
          maxEstimatedHttpRequests: selectedBatch.length * maxPages,
          firstBatchPlan: selectedBatch,
          pipelineCommandOnApply: `node ./node_modules/tsx/dist/cli.mjs scripts/ingestion/bloque2_wash_and_upsert.ts --apply --use-cache --input-cache=${BATCH_OUTPUT_CACHE}`,
        },
        null,
        2,
      ),
    );
    return;
  }

  if (cursor.circuitBreakerTripped) {
    console.log(
      JSON.stringify({
        status: 'CIRCUIT_BREAKER_PAUSED',
        pausedAt: cursor.pausedAt,
        pausedReason: cursor.pausedReason,
        lastHttpStatus: cursor.lastHttpStatus,
      }),
    );
    process.exit(2);
  }

  if (!sourceBaseUrl) {
    console.error('[BLOQUE1] Missing BLOQUE1_SOURCE_BASE_URL env var (fail-closed, 0 HTTP sent).');
    process.exit(1);
  }

  const extractedById = new Map<string, ExtractedCardRecord>();
  let httpRequests = 0;
  let tasksProcessed = 0;
  let lastHttpStatus: number | null = null;
  let breakerTripped = false;
  let breakerReason: string | null = null;

  for (const task of selectedBatch) {
    const ua = USER_AGENTS[randomInt(0, USER_AGENTS.length - 1)];
    const vp = VIEWPORTS[randomInt(0, VIEWPORTS.length - 1)];

    for (let page = 1; page <= maxPages; page += 1) {
      const targetUrl = buildSourceListingUrl(sourceBaseUrl, task, page);

      httpRequests += 1;
      const res = await fetch(targetUrl, {
        headers: {
          'User-Agent': ua,
          Accept: 'text/html,application/xhtml+xml',
          'Accept-Language': 'es-ES,es;q=0.9',
          'X-Viewport-Hint': vp,
        },
      });
      lastHttpStatus = res.status;

      if (res.status === 403 || res.status === 429 || res.status === 503) {
        breakerTripped = true;
        breakerReason = `HTTP_${res.status}`;
        break;
      }
      if (!res.ok) {
        breakerTripped = true;
        breakerReason = `HTTP_${res.status}`;
        break;
      }

      const html = await res.text();
      const challenge = detectChallenge(html);
      if (challenge) {
        breakerTripped = true;
        breakerReason = `CHALLENGE_DETECTED:${challenge}`;
        break;
      }

      const cards = parseListingCardsFromHtml(html, task);
      for (const c of cards) {
        if (!extractedById.has(c.externalSourceId)) {
          extractedById.set(c.externalSourceId, c);
        }
      }

      if (cards.length === 0) break;
      if (page < maxPages) {
        await sleep(randomInt(3500, 8500));
      }
    }

    if (breakerTripped) break;

    tasksProcessed += 1;
    completedSet.add(task.key);
    cursor.completedKeys = [...completedSet];
    cursor.cursorIndex = cursor.completedKeys.length;
    saveCursor(cursor);

    if (tasksProcessed < selectedBatch.length) {
      await sleep(randomInt(12000, 25000));
    }
  }

  cursor.lastHttpStatus = lastHttpStatus;
  if (breakerTripped) {
    cursor.circuitBreakerTripped = true;
    cursor.pausedAt = new Date().toISOString();
    cursor.pausedReason = breakerReason;
  }

  const batchRecords = [...extractedById.values()];
  cursor.batchRuns = [
    ...cursor.batchRuns,
    {
      ranAt: new Date().toISOString(),
      mode: 'APPLY',
      tasksProcessed,
      httpRequests,
      vendorsExtracted: batchRecords.length,
      circuitBreakerTripped: breakerTripped,
      lastHttpStatus,
    },
  ].slice(-50);
  saveCursor(cursor);

  let upsertExitCode: number | null = null;
  if (batchRecords.length > 0) {
    fs.mkdirSync(path.dirname(BATCH_OUTPUT_CACHE), { recursive: true });
    fs.writeFileSync(BATCH_OUTPUT_CACHE, JSON.stringify(batchRecords), 'utf8');
    const child = spawnSync(
      process.execPath,
      [
        './node_modules/tsx/dist/cli.mjs',
        'scripts/ingestion/bloque2_wash_and_upsert.ts',
        '--apply',
        '--use-cache',
        `--input-cache=${BATCH_OUTPUT_CACHE}`,
      ],
      { stdio: 'inherit' },
    );
    upsertExitCode = child.status ?? 1;
  }

  console.log(
    JSON.stringify(
      {
        status: breakerTripped ? 'CIRCUIT_BREAKER_PAUSED' : 'BATCH_OK',
        tasksProcessed,
        httpRequests,
        vendorsExtracted: batchRecords.length,
        lastHttpStatus,
        breakerReason,
        upsertExitCode,
        cursorFile: CURSOR_PATH,
      },
      null,
      2,
    ),
  );

  if (breakerTripped) process.exit(2);
}

run().catch((err) => {
  console.error('[BLOQUE1_FATAL]', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
