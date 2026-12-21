import type { Metadata } from 'next';
import { z } from 'zod';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * EAR OS · RFC-004 BLOQUE 1 — BUILDER ÚNICO DE METADATA SEO CANÓNICA
 * ════════════════════════════════════════════════════════════════════════════
 * Garantías:
 *   - Canonical absoluto con origen `https://www.productoraear.com`, sin trailing slash salvo `/`.
 *   - `title` normalizado a `[50, 60]` caracteres incluyendo marca `EAR`.
 *   - `description` normalizada a `[140, 160]` caracteres.
 *   - `robots` explícitos (`index, follow` o `noindex, follow`).
 * ════════════════════════════════════════════════════════════════════════════
 */

export const CANONICAL_ORIGIN = 'https://www.productoraear.com' as const;
const BRAND_SUFFIX = ' | Productora EAR';
const DESCRIPTION_FALLBACK_TAIL =
  ' Presupuesto cerrado, reserva online protegida y atención directa en toda España.';
const TITLE_FALLBACK_FILLER = ' · Eventos y Música en España';

export const MetadataBuilderInputSchema = z
  .object({
    path: z.string().trim().min(1),
    title: z.string().trim().min(1),
    description: z.string().trim().min(1),
    robots: z
      .object({
        index: z.boolean(),
        follow: z.boolean(),
      })
      .strict()
      .optional(),
    ogType: z.enum(['website', 'article']).optional(),
  })
  .strict();

export type MetadataBuilderInput = z.infer<typeof MetadataBuilderInputSchema>;

export function normalizeCanonicalUrl(rawPath: string): string {
  let pathname = rawPath.trim();
  if (pathname.startsWith('http://') || pathname.startsWith('https://')) {
    const parsed = new URL(pathname);
    pathname = parsed.pathname;
  }
  const queryIdx = pathname.indexOf('?');
  if (queryIdx !== -1) pathname = pathname.slice(0, queryIdx);
  const hashIdx = pathname.indexOf('#');
  if (hashIdx !== -1) pathname = pathname.slice(0, hashIdx);

  if (!pathname.startsWith('/')) pathname = `/${pathname}`;
  pathname = pathname.replace(/\/{2,}/g, '/');
  if (pathname.length > 1) {
    pathname = pathname.replace(/\/+$/g, '');
  }
  return `${CANONICAL_ORIGIN}${pathname}`;
}

function truncateAtWord(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const slice = clean.slice(0, maxLen);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace >= Math.floor(maxLen * 0.5) ? slice.slice(0, lastSpace) : slice;
  return cut.replace(/[\s·,|:-]+$/g, '').trim();
}

export function normalizeSeoTitle(rawTitle: string): string {
  const clean = rawTitle.replace(/\s+/g, ' ').trim();
  const base = clean.includes('EAR') ? clean : `${clean}${BRAND_SUFFIX}`;
  if (base.length >= 50 && base.length <= 60) {
    return base;
  }
  if (base.length > 60) {
    if (!clean.includes('EAR')) {
      const maxCore = 60 - BRAND_SUFFIX.length;
      const core = truncateAtWord(clean, maxCore);
      const rebuilt = `${core}${BRAND_SUFFIX}`;
      if (rebuilt.length >= 50 && rebuilt.length <= 60) return rebuilt;
      return normalizeSeoTitle(`${core} · Eventos`);
    }
    const truncated = truncateAtWord(base, 60);
    if (truncated.includes('EAR') && truncated.length >= 50) return truncated;
    return `${truncateAtWord(truncated.replace(/\s*\|\s*Productora EAR$/i, ''), 60 - BRAND_SUFFIX.length)}${BRAND_SUFFIX}`;
  }

  let padded = base;
  if (!padded.includes('EAR')) {
    padded = `${padded}${BRAND_SUFFIX}`;
  }
  if (padded.length < 50) {
    const core = padded.includes(BRAND_SUFFIX) ? padded.slice(0, -BRAND_SUFFIX.length) : padded;
    const candidate = `${core}${TITLE_FALLBACK_FILLER}${padded.includes(BRAND_SUFFIX) ? BRAND_SUFFIX : ''}`;
    padded = candidate.length <= 60 ? candidate : `${truncateAtWord(core + TITLE_FALLBACK_FILLER, 60 - BRAND_SUFFIX.length)}${BRAND_SUFFIX}`;
  }
  if (padded.length < 50) {
    const core = padded.endsWith(BRAND_SUFFIX) ? padded.slice(0, -BRAND_SUFFIX.length) : padded;
    const extra = ' · Producción Profesional en Directo';
    const room = 60 - BRAND_SUFFIX.length - core.length;
    padded = `${core}${extra.slice(0, Math.max(0, room))}${BRAND_SUFFIX}`.replace(/\s+/g, ' ').trim();
  }
  return padded.length > 60 ? truncateAtWord(padded, 60) : padded;
}

export function normalizeSeoDescription(rawDescription: string): string {
  const clean = rawDescription.replace(/\s+/g, ' ').trim();
  if (clean.length >= 140 && clean.length <= 160) {
    return clean;
  }
  if (clean.length > 160) {
    return truncateAtWord(clean, 160);
  }
  let expanded = `${clean}${DESCRIPTION_FALLBACK_TAIL}`.replace(/\s+/g, ' ').trim();
  if (expanded.length < 140) {
    expanded = `${expanded} Consulta disponibilidad real y tarifas oficiales con Productora EAR.`
      .replace(/\s+/g, ' ')
      .trim();
  }
  return expanded.length > 160 ? truncateAtWord(expanded, 160) : expanded;
}

export function buildCanonicalMetadata(input: MetadataBuilderInput): Metadata {
  const parsed = MetadataBuilderInputSchema.parse(input);
  const canonical = normalizeCanonicalUrl(parsed.path);
  const title = normalizeSeoTitle(parsed.title);
  const description = normalizeSeoDescription(parsed.description);
  const robots = parsed.robots ?? { index: true, follow: true };

  return {
    title,
    description,
    alternates: {
      canonical,
    },
    robots: {
      index: robots.index,
      follow: robots.follow,
    },
    openGraph: {
      title,
      description,
      url: canonical,
      siteName: 'Productora EAR',
      locale: 'es_ES',
      type: parsed.ogType ?? 'website',
    },
  };
}
