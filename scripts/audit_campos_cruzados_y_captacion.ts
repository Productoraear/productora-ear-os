#!/usr/bin/env node
/**
 * FASE 2 — ENTREGABLES 1 Y 2 (SOLO LECTURA EN BD Y DATA LAKE)
 * 1) `reports/AUDIT_CAMPOS_CRUZADOS_ROLES.md`: pureza de los 380 campos en
 *    `ProviderProfileField` frente a `buildProviderFieldSet(category)`.
 * 2) `reports/COLA_CAPTACION_MUSICA.csv`: hasta 500 fichas de `musica` con
 *    tarifa numérica pero sin web ni redes (`OPORTUNIDAD_CAPTACION_MUSICA`).
 */
import fs from 'node:fs';
import path from 'node:path';
import prisma from '../src/lib/prisma';
import {
  buildProviderFieldSet,
  resolveProviderFieldCategory,
  type ProviderFieldCategory,
} from '../src/lib/providers/provider-field-catalog';

const ROOT = process.cwd();
const REPORTS_DIR = path.join(ROOT, 'reports');
const PROVIDERS_DIR = path.join(ROOT, 'public', 'data', 'providers');
const MANIFEST_PATH = path.join(PROVIDERS_DIR, 'manifest.json');

const AUDIT_MD_PATH = path.join(REPORTS_DIR, 'AUDIT_CAMPOS_CRUZADOS_ROLES.md');
const CAPTACION_CSV_PATH = path.join(REPORTS_DIR, 'COLA_CAPTACION_MUSICA.csv');

function csvCell(value: unknown): string {
  const str = String(value ?? '').replace(/\r?\n/g, ' ').trim();
  if (/[",]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

function hasValidHttpUrl(v: unknown): boolean {
  if (!isNonEmptyString(v)) return false;
  const low = v.trim().toLowerCase();
  return low.startsWith('http://') || low.startsWith('https://') || low.startsWith('www.');
}

function detectWeb(rec: Record<string, unknown>): boolean {
  const contact = (rec.contact ?? {}) as Record<string, unknown>;
  const links = (rec.links ?? {}) as Record<string, unknown>;
  return [
    rec.web,
    rec.website,
    rec.websiteUrl,
    rec.officialWeb,
    rec.url,
    contact.web,
    contact.website,
    links.web,
  ].some(hasValidHttpUrl);
}

function detectSocial(rec: Record<string, unknown>): boolean {
  const contact = (rec.contact ?? {}) as Record<string, unknown>;
  const direct = [
    rec.instagram,
    rec.facebook,
    rec.tiktok,
    rec.youtube,
    rec.linkedin,
    rec.x,
    rec.twitter,
    contact.instagram,
    contact.facebook,
    contact.tiktok,
    contact.youtube,
  ];
  if (direct.some(isNonEmptyString)) return true;

  for (const box of [rec.social, rec.socials, rec.socialLinks, rec.redes, rec.links]) {
    if (!box) continue;
    if (Array.isArray(box) && box.some((i) => isNonEmptyString(i) || (i && isNonEmptyString((i as Record<string, unknown>).url)))) {
      return true;
    }
    if (typeof box === 'object') {
      for (const [k, v] of Object.entries(box as Record<string, unknown>)) {
        if (k === 'web' || k === 'website') continue;
        if (isNonEmptyString(v)) return true;
      }
    }
  }
  return false;
}

function extractNumericPrice(rec: Record<string, unknown>): number | null {
  const pricing = (rec.pricing ?? {}) as Record<string, unknown>;
  const candidates = [
    rec.basePriceEur,
    rec.basePrice,
    rec.price,
    rec.priceMin,
    rec.priceFrom,
    rec.priceEur,
    rec.tarifa,
    rec.tarifaBase,
    pricing.basePriceEur,
    pricing.priceMinEur,
  ];
  for (const val of candidates) {
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) return val;
    if (typeof val === 'string' && /\d/.test(val)) {
      const num = Number.parseFloat(val.replace(/[^\d.,]/g, '').replace(',', '.'));
      if (Number.isFinite(num) && num > 0) return num;
    }
  }
  return null;
}

function hasRealPhone(rec: Record<string, unknown>): boolean {
  const contact = (rec.contact ?? {}) as Record<string, unknown>;
  const phone = rec.phone ?? rec.telefono ?? contact.phone ?? contact.telefono;
  if (!isNonEmptyString(phone)) return false;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 9) return false;
  // Excluir centralita genérica como teléfono propio
  if (digits.endsWith('693693048')) return false;
  return true;
}

async function runCrossFieldAudit(): Promise<{
  totalSlugs: number;
  slugsWithCrossFields: number;
  totalCrossRows: number;
}> {
  const [profiles, fields] = await Promise.all([
    prisma.providerProfile.findMany({
      select: { slug: true, category: true },
    }),
    prisma.providerProfileField.findMany({
      select: { providerSlug: true, fieldKey: true },
    }),
  ]);

  const categoryBySlug = new Map<string, string>();
  for (const p of profiles) {
    categoryBySlug.set(p.slug, p.category);
  }

  const allowedByCategory = new Map<ProviderFieldCategory, Set<string>>();
  const getAllowed = (cat: ProviderFieldCategory): Set<string> => {
    let set = allowedByCategory.get(cat);
    if (!set) {
      set = new Set(buildProviderFieldSet(cat).map((d) => d.key));
      allowedByCategory.set(cat, set);
    }
    return set;
  };

  const fieldsBySlug = new Map<string, string[]>();
  for (const row of fields) {
    const arr = fieldsBySlug.get(row.providerSlug);
    if (arr) arr.push(row.fieldKey);
    else fieldsBySlug.set(row.providerSlug, [row.fieldKey]);
  }

  let slugsWithCrossFields = 0;
  let totalCrossRows = 0;
  let slugsWithoutProfileRow = 0;
  const byCategory: Record<
    string,
    { slugs: number; dirtySlugs: number; extraRows: number; extraKeys: Map<string, number> }
  > = {};

  for (const [slug, keys] of fieldsBySlug.entries()) {
    const rawCat = categoryBySlug.get(slug);
    if (!rawCat) slugsWithoutProfileRow += 1;
    const resolvedCat = resolveProviderFieldCategory(rawCat ?? 'finca');
    const allowed = getAllowed(resolvedCat);

    if (!byCategory[resolvedCat]) {
      byCategory[resolvedCat] = { slugs: 0, dirtySlugs: 0, extraRows: 0, extraKeys: new Map() };
    }
    byCategory[resolvedCat].slugs += 1;

    let slugDirty = false;
    for (const key of keys) {
      if (!allowed.has(key)) {
        slugDirty = true;
        totalCrossRows += 1;
        byCategory[resolvedCat].extraRows += 1;
        byCategory[resolvedCat].extraKeys.set(
          key,
          (byCategory[resolvedCat].extraKeys.get(key) ?? 0) + 1,
        );
      }
    }
    if (slugDirty) {
      slugsWithCrossFields += 1;
      byCategory[resolvedCat].dirtySlugs += 1;
    }
  }

  const lines: string[] = [
    '# Auditoría de Pureza de Campos por Rol (`ProviderProfileField`)',
    `- **Fecha UTC:** ${new Date().toISOString()}`,
    `- **Slugs auditados en \`ProviderProfileField\`:** ${fieldsBySlug.size}`,
    `- **Filas totales en \`ProviderProfileField\`:** ${fields.length}`,
    `- **Slugs sin fila en \`providerProfile\` (evaluados con fallback \`finca\`):** ${slugsWithoutProfileRow}`,
    `- **Slugs con campos fuera de su rol/categoría:** **${slugsWithCrossFields}**`,
    `- **Total de filas cruzadas (sin borrar, solo diagnóstico):** **${totalCrossRows}**`,
    '',
    '## Desglose por Categoría',
    '| Categoría | Slugs | Slugs con cruce | Filas fuera de rol | Claves sobrantes (top 10) |',
    '| --- | ---: | ---: | ---: | --- |',
  ];

  for (const [cat, stat] of Object.entries(byCategory).sort((a, b) => b[1].extraRows - a[1].extraRows)) {
    const topKeys = [...stat.extraKeys.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([k, n]) => `\`${k}\` (${n})`)
      .join(', ');
    lines.push(
      `| \`${cat}\` | ${stat.slugs} | ${stat.dirtySlugs} | ${stat.extraRows} | ${topKeys || 'Ninguna'} |`,
    );
  }

  fs.mkdirSync(REPORTS_DIR, { recursive: true });
  fs.writeFileSync(AUDIT_MD_PATH, `${lines.join('\n')}\n`, 'utf8');

  return {
    totalSlugs: fieldsBySlug.size,
    slugsWithCrossFields,
    totalCrossRows,
  };
}

function runMusicaCaptacionQueue(): number {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8')) as {
    musica?: { chunks?: string[] };
  };
  const chunks = manifest.musica?.chunks ?? [];
  const rows: string[] = [
    'slug,name,province,municipality,basePrice,has_real_phone,motivo_contacto',
  ];

  let count = 0;
  for (const chunkName of chunks) {
    if (count >= 500) break;
    const chunkPath = path.join(PROVIDERS_DIR, chunkName);
    if (!fs.existsSync(chunkPath)) continue;
    const raw = JSON.parse(fs.readFileSync(chunkPath, 'utf8'));
    const list: Record<string, unknown>[] = Array.isArray(raw)
      ? raw
      : Array.isArray(raw.providers)
        ? raw.providers
        : Array.isArray(raw.items)
          ? raw.items
          : [];

    for (const rec of list) {
      if (count >= 500) break;
      const price = extractNumericPrice(rec);
      if (price === null) continue;
      if (detectWeb(rec) || detectSocial(rec)) continue;

      const slug = String(rec.slug ?? rec.id ?? '');
      const name = String(rec.name ?? rec.title ?? '');
      const province = String(rec.province ?? rec.provincia ?? '');
      const municipality = String(rec.municipality ?? rec.city ?? rec.municipio ?? '');
      const realPhone = hasRealPhone(rec);

      rows.push(
        [
          csvCell(slug),
          csvCell(name),
          csvCell(province),
          csvCell(municipality),
          csvCell(price),
          csvCell(realPhone),
          csvCell('Confirmar tarifa 2026 y activar presencia web/leads'),
        ].join(','),
      );
      count += 1;
    }
  }

  fs.mkdirSync(REPORTS_DIR, { recursive: true });
  fs.writeFileSync(CAPTACION_CSV_PATH, `${rows.join('\n')}\n`, 'utf8');
  return count;
}

async function main() {
  try {
    const cross = await runCrossFieldAudit();
    const musicaCount = runMusicaCaptacionQueue();
    console.log(
      `AUDIT_CAMPOS_CRUZADOS slugs=${cross.totalSlugs} dirtySlugs=${cross.slugsWithCrossFields} extraRows=${cross.totalCrossRows}`,
    );
    console.log(`COLA_CAPTACION_MUSICA rows=${musicaCount} -> reports/COLA_CAPTACION_MUSICA.csv`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
