import curatedRatesJson from '@/data/curated_marketplace_rates.json';
import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  TARIFA_BASE_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';

export interface CuratedRateRecord {
  slug: string;
  name: string;
  category: 'finca' | 'catering' | 'musica' | 'sonido' | string;
  province?: string;
  municipality?: string;
  minCents: number;
  maxCents?: number;
  unit: 'EVENTO' | 'PAX' | 'PACK' | string;
  hasVerifiedPhone?: boolean;
  aforoPublico?: number | null;
}

export interface ConciergeServiceMatch {
  serviceCategory: string;
  cartCategory: 'finca' | 'artista' | 'sonido_audiovisual' | 'catering_gastronomia' | 'fotografia_video' | 'flores_decoracion' | 'autobus_transporte' | 'evento';
  providerId: string;
  slug: string;
  providerName: string;
  province: string;
  priceCents: number;
  priceEur: number;
  unit: string;
  verified: boolean;
  badge: string;
  href: string;
}

export interface MultiServiceConciergeResult {
  isMultiServiceQuery: boolean;
  requestedCategories: string[];
  province: string | null;
  pax: number | null;
  dateHint: string | null;
  matches: ConciergeServiceMatch[];
  totalEstimatedCents: number;
  totalEstimatedEur: number;
  depositEur: number;
  missingInfo: string[];
  unmatchedCategories: string[];
  centralitaPhone: string;
  humanReply: string;
}

const MAX_BUDGET_CENTS = 100_000_000; // 1.000.000,00 €

const CATEGORY_SYNONYMS: Array<{ key: string; cartCategory: ConciergeServiceMatch['cartCategory']; label: string; patterns: RegExp[] }> = [
  {
    key: 'finca',
    cartCategory: 'finca',
    label: 'Finca / Espacio',
    patterns: [/\bfincas?\b/i, /\bespacios?\b/i, /\bmas[ií]as?\b/i, /\bcortijos?\b/i, /\bsal[oó]n\b/i, /\brestaurantes?\b/i],
  },
  {
    key: 'catering',
    cartCategory: 'catering_gastronomia',
    label: 'Catering / Gastronomía',
    patterns: [/\bcath?ering\b/i, /\bbanquetes?\b/i, /\bmen[uú]s?\b/i, /\bgastronom[ií]a\b/i, /\bcomida\b/i],
  },
  {
    key: 'musica',
    cartCategory: 'artista',
    label: 'Música / Artistas',
    patterns: [/\bm[uú]sic[ao]s?\b/i, /\bmariachis?\b/i, /\bdj\b/i, /\bbandas?\b/i, /\borquestas?\b/i, /\bsolistas?\b/i, /\bviolin/i, /\bcantantes?\b/i],
  },
  {
    key: 'sonido',
    cartCategory: 'sonido_audiovisual',
    label: 'Sonido / Audiovisual',
    patterns: [/\bsonidos?\b/i, /\baudiovisual\b/i, /\biluminaci[oó]n\b/i, /\bequipo de sonido\b/i],
  },
  {
    key: 'fotografia',
    cartCategory: 'fotografia_video',
    label: 'Fotografía / Vídeo',
    patterns: [/\bfotograf[ií]a\b/i, /\bfot[oó]grafos?\b/i, /\bfotos?\b/i, /\bv[ií]deo\b/i],
  },
  {
    key: 'decoracion',
    cartCategory: 'flores_decoracion',
    label: 'Decoración / Flores',
    patterns: [/\bdecoraci[oó]n\b/i, /\bflores\b/i, /\bflorister[ií]a\b/i],
  },
  {
    key: 'transporte',
    cartCategory: 'autobus_transporte',
    label: 'Transporte / Autobús',
    patterns: [/\bautob[uú]s(?:es)?\b/i, /\btransporte\b/i],
  },
];

const PROVINCE_ALIASES: Array<{ canonical: string; patterns: RegExp[] }> = [
  { canonical: 'Bizkaia', patterns: [/\bvizcaya\b/i, /\bbizkaia\b/i, /\bbilbao\b/i, /\bderio\b/i] },
  { canonical: 'Madrid', patterns: [/\bmadrid\b/i] },
  { canonical: 'Barcelona', patterns: [/\bbarcelona\b/i] },
  { canonical: 'Valencia', patterns: [/\bvalencia\b/i] },
  { canonical: 'Sevilla', patterns: [/\bsevilla\b/i] },
  { canonical: 'Málaga', patterns: [/\bm[aá]laga\b/i, /\bmarbella\b/i] },
  { canonical: 'Toledo', patterns: [/\btoledo\b/i] },
  { canonical: 'Gipuzkoa', patterns: [/\bguip[uú]zcoa\b/i, /\bgipuzkoa\b/i, /\bsan sebasti[aá]n\b/i, /\bdonostia\b/i] },
  { canonical: 'Álava', patterns: [/\b[aá]lava\b/i, /\baraba\b/i, /\bvitoria\b/i] },
  { canonical: 'Alicante', patterns: [/\balicante\b/i] },
  { canonical: 'Zaragoza', patterns: [/\bzaragoza\b/i] },
  { canonical: 'Murcia', patterns: [/\bmurcia\b/i] },
  { canonical: 'Cádiz', patterns: [/\bc[aá]diz\b/i] },
  { canonical: 'Granada', patterns: [/\bgranada\b/i] },
];

let cachedRates: CuratedRateRecord[] | null = null;

function loadCuratedRates(): CuratedRateRecord[] {
  if (cachedRates) return cachedRates;
  try {
    const parsed: unknown = curatedRatesJson;
    if (Array.isArray(parsed) && parsed.length > 0) {
      cachedRates = parsed as CuratedRateRecord[];
      return cachedRates;
    }
    if (parsed && typeof parsed === 'object' && 'items' in parsed && Array.isArray((parsed as { items: unknown }).items)) {
      const items = (parsed as { items: CuratedRateRecord[] }).items;
      if (items.length > 0) {
        cachedRates = items;
        return cachedRates;
      }
    }
    console.error('[CATALOG_LOAD_FAILED] curated_marketplace_rates.json vacío o con formato inesperado');
    return [];
  } catch (err) {
    console.error('[CATALOG_LOAD_FAILED] Error leyendo curated_marketplace_rates.json', err);
    return [];
  }
}

export function extractBudgetEurFromText(text: string): number | null {
  const m = text.match(/(\d[\d.,]*)\s*(?:€|eur|euros)\b/i);
  if (!m) return null;
  const normalized = m[1].replace(/\./g, '').replace(',', '.');
  const val = Number(normalized);
  return Number.isFinite(val) ? val : null;
}

export function isBudgetOutOfBounds(text: string): boolean {
  const eur = extractBudgetEurFromText(text);
  if (eur === null) return false;
  return Math.round(eur * 100) > MAX_BUDGET_CENTS;
}

function normalizeProvince(text: string): string | null {
  for (const entry of PROVINCE_ALIASES) {
    if (entry.patterns.some((p) => p.test(text))) {
      return entry.canonical;
    }
  }
  return null;
}

function extractPax(text: string): number | null {
  const m = text.match(/(\d{1,5})\s*(?:pax|personas|invitados|asistentes|comensales)\b/i);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function extractDateHint(text: string): string | null {
  const m1 = text.match(/\b(\d{1,2}\s+de\s+[a-záéíóú]+(?:\s+de\s+\d{4})?)\b/i);
  if (m1) return m1[1];
  const m2 = text.match(/\b(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\b/);
  if (m2) return m2[1];
  return null;
}

function normalizeStr(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function isCleanProviderRecord(r: CuratedRateRecord): boolean {
  const name = (r.name ?? '').trim();
  const lower = name.toLowerCase();
  const slug = (r.slug ?? '').toLowerCase();
  if (!name || name.length < 3) return false;
  // Excluir artículos de blog, listicles editoriales y basura de scraping
  if (/^\d+\s+(lugares|planes|ideas|consejos|canciones|vestidos|motivos|razones|trucos|pasos|formas|regalos|detalles|sitios|fincas|restaurantes)\b/i.test(name)) {
    return false;
  }
  if (/10_mi_voz|caos_original|archivo base de datos|100 canciones|bodas\.net|atrapaviajes|descubrid estos|al menos una vez|planes para hacer/i.test(lower) ||
      /10-mi-voz|caos-original|100-canciones|atrapaviajes/.test(slug)) {
    return false;
  }
  return r.minCents > 0;
}

export function runMultiServiceConciergeMatch(message: string): MultiServiceConciergeResult {
  const requested = CATEGORY_SYNONYMS.filter((c) => c.patterns.some((p) => p.test(message)));
  const province = normalizeProvince(message);
  const pax = extractPax(message);
  const dateHint = extractDateHint(message);

  const isMultiServiceQuery = requested.length >= 2 || (requested.length >= 1 && (province !== null || pax !== null));

  if (!isMultiServiceQuery) {
    return {
      isMultiServiceQuery: false,
      requestedCategories: requested.map((r) => r.key),
      province,
      pax,
      dateHint,
      matches: [],
      totalEstimatedCents: 0,
      totalEstimatedEur: 0,
      depositEur: DEPOSITO_STRIPE_EUR,
      missingInfo: [],
      unmatchedCategories: [],
      centralitaPhone: CENTRALITA_EAR_OS,
      humanReply: '',
    };
  }

  const rates = loadCuratedRates();
  const matches: ConciergeServiceMatch[] = [];
  const unmatchedCategories: string[] = [];
  const normProv = province ? normalizeStr(province) : null;

  for (const reqCat of requested) {
    if (reqCat.key === 'sonido') {
      const priceCents = TARIFA_BASE_SOLISTA_EUR * 100;
      matches.push({
        serviceCategory: reqCat.label,
        cartCategory: reqCat.cartCategory,
        providerId: 'ear-sonido-1p',
        slug: 'edwin-agudelo',
        providerName: 'Producción Técnica & Sonido EAR OS',
        province: province ?? 'Nacional',
        priceCents,
        priceEur: Math.round(priceCents / 100),
        unit: 'EVENTO',
        verified: true,
        badge: 'VERIFICADO',
        href: '/presupuesto',
      });
      continue;
    }

    const candidates = rates.filter((r) => {
      if (!isCleanProviderRecord(r)) return false;
      if (r.category !== reqCat.key) return false;
      if (pax !== null && typeof r.aforoPublico === 'number' && r.aforoPublico > 0 && r.aforoPublico < pax) {
        return false;
      }
      return true;
    });

    const provMatches = normProv
      ? candidates.filter((r) => normalizeStr(r.province ?? '').includes(normProv) || normalizeStr(r.municipality ?? '').includes(normProv))
      : candidates;

    const pool = provMatches.length > 0 ? provMatches : candidates;
    pool.sort((a, b) => {
      const va = a.hasVerifiedPhone ? 1 : 0;
      const vb = b.hasVerifiedPhone ? 1 : 0;
      if (vb !== va) return vb - va;
      return a.minCents - b.minCents;
    });

    const best = pool[0];
    if (!best) {
      unmatchedCategories.push(reqCat.label);
      continue;
    }

    const effectivePax = pax ?? 100;
    const priceCents = best.unit === 'PAX' ? best.minCents * effectivePax : best.minCents;

    matches.push({
      serviceCategory: reqCat.label,
      cartCategory: reqCat.cartCategory,
      providerId: best.slug,
      slug: best.slug,
      providerName: best.name,
      province: best.province ?? province ?? 'España',
      priceCents,
      priceEur: Math.round(priceCents / 100),
      unit: best.unit,
      verified: Boolean(best.hasVerifiedPhone),
      badge: best.hasVerifiedPhone ? 'VERIFICADO' : 'CATÁLOGO',
      href: `/proveedores/${best.slug}`,
    });
  }

  const totalEstimatedCents = matches.reduce((acc, m) => acc + m.priceCents, 0);
  const totalEstimatedEur = Math.round(totalEstimatedCents / 100);

  const missingInfo: string[] = [];
  if (!dateHint) missingInfo.push('fecha exacta del evento');
  if (!pax) missingInfo.push('número aproximado de invitados');
  if (!province) missingInfo.push('provincia o localidad');

  const lines: string[] = [];
  lines.push(
    `He preparado una propuesta inicial${province ? ` en ${province}` : ''}${pax ? ` para ${pax} invitados` : ''}${dateHint ? ` (${dateHint})` : ''}:`
  );
  if (matches.length > 0) {
    for (const m of matches) {
      lines.push(`• **${m.serviceCategory}:** ${m.providerName} — ${m.priceEur.toLocaleString('es-ES')} €`);
    }
    lines.push(`\n**Total estimado del pack:** ${totalEstimatedEur.toLocaleString('es-ES')} € · **Reserva de fecha:** ${DEPOSITO_STRIPE_EUR} € deducibles.`);
  }
  if (unmatchedCategories.length > 0) {
    lines.push(`\nPara **${unmatchedCategories.join(', ')}** te asignamos especialista directo desde Centralita (${CENTRALITA_EAR_OS}).`);
  }
  if (missingInfo.length > 0) {
    lines.push(`\nPara afinar disponibilidad exacta, confírmame: ${missingInfo.join(', ')}.`);
  }

  return {
    isMultiServiceQuery: true,
    requestedCategories: requested.map((r) => r.key),
    province,
    pax,
    dateHint,
    matches,
    totalEstimatedCents,
    totalEstimatedEur,
    depositEur: DEPOSITO_STRIPE_EUR,
    missingInfo,
    unmatchedCategories,
    centralitaPhone: CENTRALITA_EAR_OS,
    humanReply: lines.join('\n'),
  };
}
