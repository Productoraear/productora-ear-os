import crypto from 'node:crypto';
import fs from 'node:fs';
import { PrismaClient } from '@prisma/client';

/**
 * Ingesta segura e idempotente de proveedores higienizados (1.771 registros).
 *
 * Modos:
 *   - `--dry-run` (por defecto): lee BD y reporta INSERT / UPDATE parcial / SKIP / PROTECTED_SKIP sin escribir.
 *   - `--apply`: ejecuta transacciones idempotentes sobre `ProviderFicha` y `VendorShadowProfile`.
 *   - `--file=<ruta>`: ruta opcional al JSON (por defecto `D:\\ear_proveedores_oro_higienizado_1771.json` o `/app/ear_proveedores_oro_higienizado_1771.json`).
 *
 * Invariantes:
 *   1. Contact-Gate intacto: `verified: false`, `status: 'GHOST_UNCLAIMED'`.
 *   2. Precedencia estricta: jamás sobrescribe registros `verified: true` ni con origen `OWNER_PORTAL` / `PORTAL_PROVEEDOR` / `VERIFICADO_ADMIN`.
 *   3. Exclusión absoluta de `Edwin Agudelo` y `Productora EAR`.
 *   4. Cero duplicados en ejecuciones repetidas (claves deterministas por SHA-256).
 */

interface CleanProviderInput {
  name: string;
  category?: string | null;
  province?: string | null;
  phone?: string | null;
  instagram?: string | null;
  web?: string | null;
  rating?: number | null;
  reviews?: number | null;
  img?: string | null;
}

const EXCLUDED_NAME_RE = /edwin\s*agudelo|productora\s*ear/i;
const PROTECTED_SOURCE_RE = /OWNER_PORTAL|PORTAL_PROVEEDOR|VERIFICADO_ADMIN/i;
const EDWIN_IMG_RE = /\/7\/8\/9\/0\/3\/|78903|edwin-agudelo/i;
const CENTRALITA_DIGITS = '693693048';
const SOURCE_TAG = 'ORO_HIGIENIZADO_1771';

function normKey(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function toSlug(s: string): string {
  return normKey(s).replace(/\s+/g, '-').slice(0, 80);
}

function sha256(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

function computeCompleteness(r: CleanProviderInput): number {
  let score = 20; // nombre + categoría + provincia base
  if (r.phone) score += 30;
  if (r.instagram) score += 15;
  if (r.web) score += 15;
  if (r.img) score += 15;
  if (typeof r.rating === 'number' && typeof r.reviews === 'number') score += 5;
  return Math.min(score, 100);
}

function sanitizePhoneForBackend(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  const local = digits.startsWith('34') && digits.length === 11 ? digits.slice(2) : digits;
  if (local.length !== 9) return null;
  if (local.startsWith('703') || local === CENTRALITA_DIGITS) return null;
  return `+34 ${local}`;
}

function resolveInputPath(argv: string[]): string {
  const fileArg = argv.find((a) => a.startsWith('--file='));
  if (fileArg) return fileArg.slice('--file='.length);
  const candidates = [
    'D:\\ear_proveedores_oro_higienizado_1771.json',
    '/app/ear_proveedores_oro_higienizado_1771.json',
    './ear_proveedores_oro_higienizado_1771.json',
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return candidates[0];
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const applyMode = argv.includes('--apply');
  const inputPath = resolveInputPath(argv);

  if (!fs.existsSync(inputPath)) {
    throw new Error(`No existe el archivo de entrada: ${inputPath}`);
  }

  const raw = JSON.parse(fs.readFileSync(inputPath, 'utf8')) as unknown;
  if (!Array.isArray(raw)) {
    throw new Error('El JSON de entrada debe ser un array de proveedores.');
  }

  const prisma = new PrismaClient();
  try {
    const existingFichas = await prisma.providerFicha.findMany({
      select: { key: true, name: true, phone: true, verified: true, sources: true },
    });
    const fichaByNorm = new Map<
      string,
      { key: string; phone: string | null; verified: boolean; sources: string[] }
    >();
    for (const f of existingFichas) {
      fichaByNorm.set(normKey(f.name), {
        key: f.key,
        phone: f.phone,
        verified: f.verified,
        sources: f.sources ?? [],
      });
    }

    let insertCount = 0;
    let updatePartialCount = 0;
    let skipCount = 0;
    let protectedSkipCount = 0;
    let excludedCount = 0;
    let shadowUpserted = 0;

    const seenKeys = new Set<string>();

    for (const item of raw as CleanProviderInput[]) {
      const name = typeof item.name === 'string' ? item.name.trim() : '';
      if (!name || EXCLUDED_NAME_RE.test(name)) {
        excludedCount += 1;
        continue;
      }
      const keyNorm = normKey(name);
      if (!keyNorm || seenKeys.has(keyNorm)) {
        skipCount += 1;
        continue;
      }
      seenKeys.add(keyNorm);

      const category = (typeof item.category === 'string' && item.category.trim()) || 'servicios';
      const province = (typeof item.province === 'string' && item.province.trim()) || 'España';
      const phone = sanitizePhoneForBackend(item.phone);
      const instagram = typeof item.instagram === 'string' && item.instagram.trim() ? item.instagram.trim() : null;
      const web = typeof item.web === 'string' && item.web.trim() ? item.web.trim() : null;
      const rawImg = typeof item.img === 'string' && item.img.trim() ? item.img.trim() : null;
      const img = rawImg && !EDWIN_IMG_RE.test(rawImg) ? rawImg : null;
      const rating = typeof item.rating === 'number' && Number.isFinite(item.rating) ? item.rating : null;
      const reviews = typeof item.reviews === 'number' && Number.isFinite(item.reviews) ? Math.round(item.reviews) : null;

      if (!phone && !instagram && !web) {
        skipCount += 1;
        continue;
      }

      const existing = fichaByNorm.get(keyNorm);
      const shaHash = sha256(`oro1771:${keyNorm}`);
      const fichaKey = `oro:${shaHash.slice(0, 24)}`;
      const slug = `${toSlug(name)}-${shaHash.slice(0, 6)}`;
      const provenanceHash = sha256(
        JSON.stringify({ name, category, province, phone, instagram, web, source: SOURCE_TAG }),
      );

      if (existing) {
        const isProtected =
          existing.verified || existing.sources.some((s) => PROTECTED_SOURCE_RE.test(s));
        if (isProtected) {
          protectedSkipCount += 1;
          continue;
        }
        const canEnrichPhone = !existing.phone && Boolean(phone);
        if (!canEnrichPhone) {
          skipCount += 1;
          continue;
        }
        updatePartialCount += 1;
        if (applyMode) {
          const nextSources = existing.sources.includes(SOURCE_TAG)
            ? existing.sources
            : [...existing.sources, SOURCE_TAG];
          await prisma.providerFicha.update({
            where: { key: existing.key },
            data: {
              phone,
              sources: nextSources,
              provenanceHash,
              verified: false,
            },
          });
        }
        continue;
      }

      insertCount += 1;
      if (applyMode) {
        await prisma.$transaction([
          prisma.providerFicha.upsert({
            where: { key: fichaKey },
            create: {
              key: fichaKey,
              slug,
              name,
              category,
              province,
              phone,
              rating,
              verified: false,
              completeness: computeCompleteness({ name, category, province, phone, instagram, web, rating, reviews, img }),
              provenanceHash,
              sources: [SOURCE_TAG],
              matchMode: 'EXACT_NORM_NAME',
            },
            update: {
              // Idempotente: jamás promueve a verified:true ni sobrescribe si ya fue verificado.
              verified: false,
            },
          }),
          prisma.vendorShadowProfile.upsert({
            where: { shaHash },
            create: {
              shaHash,
              name,
              category,
              province,
              telephone: phone,
              rating,
              reviewsCount: reviews,
              imageUrls: img ? [img] : [],
              claimToken: `clm_${shaHash.slice(0, 24)}`,
              status: 'GHOST_UNCLAIMED',
            },
            update: {
              // Idempotencia estricta: no altera `status` ni `claimedById` existentes.
            },
          }),
        ]);
        shadowUpserted += 1;
      }
    }

    console.log(
      JSON.stringify(
        {
          mode: applyMode ? 'APPLY' : 'DRY_RUN',
          inputPath,
          totalInput: raw.length,
          existingProviderFicha: existingFichas.length,
          insertNew: insertCount,
          updatePartialPhoneOnly: updatePartialCount,
          skipExistingOrNoChange: skipCount,
          protectedSkip: protectedSkipCount,
          excludedEdwinOrEar: excludedCount,
          shadowProfilesUpserted: shadowUpserted,
          contactGateDefaultStatus: 'GHOST_UNCLAIMED',
          verifiedDefault: false,
        },
        null,
        2,
      ),
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error('[ingest_providers_1771] ERROR:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
