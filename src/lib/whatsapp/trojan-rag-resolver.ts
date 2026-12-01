/**
 * ════════════════════════════════════════════════════════════════════════════
 * TROJAN HORSE WHATSAPP & CONCIERGE RAG RESOLVER (EAR OS v12.1 S-CLASS)
 * ════════════════════════════════════════════════════════════════════════════
 * Conecta el índice determinista `src/lib/rag/trojan-whatsapp-index.json`
 * generado por `scripts/workers/ingest_trojan_horse_harvest.cjs` al motor de
 * WhatsApp Concierge y al agregador Multi-Vault RAG.
 *
 * Invariantes:
 *   · Cero `any`. Tipos explícitos de extremo a extremo.
 *   · Cero inferencia estocástica: hechos extraídos del escaparate oficial
 *     (`id_empresa=78903`) y cosecha homologada con Contact-Gate (+34 693 693 048).
 *   · Suelo canónico inviolable: 350,00 EUR solista / 100,00 EUR fianza Stripe.
 * ════════════════════════════════════════════════════════════════════════════
 */

import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { CENTRALITA_EAR_OS, TARIFA_BASE_SOLISTA_EUR } from '@/lib/constants/ear-os-ssot';
import type { ProviderProfileCategory } from '@/lib/providers/trojan-horse-schema';
import type { IndexEntry } from '@/lib/mcp/fichas-catalog';

export interface TrojanShowFormat {
  readonly id: string;
  readonly title: string;
  readonly durationMin: number;
  readonly sets: string;
  readonly soundIncluded: string;
  readonly extras: readonly string[];
  readonly priceFromEur: number;
  readonly standardWith100KmEur?: number;
}

export interface TrojanMusicalPartida {
  readonly code: 'CEREMONIA' | 'COCTEL' | 'BANQUETE' | 'FIESTA';
  readonly name: string;
  readonly summary: string;
  readonly formations?: readonly string[];
  readonly repertoireHighlights?: readonly string[];
  readonly styles?: readonly string[];
  readonly technicalGuarantee?: string;
  readonly formats?: readonly TrojanShowFormat[];
  readonly servicesIncluded?: readonly string[];
  readonly floorPriceEur: number;
  readonly standardPriceEur?: number;
}

export interface TrojanFaqEntry {
  readonly question: string;
  readonly answer: string;
  readonly conversionTag: 'PRICING_CLOSER' | 'TECHNICAL_AUTHORITY' | 'OBJECTION_HANDLER';
}

export interface TrojanConversionScript {
  readonly stage: string;
  readonly prompt: string;
  readonly purpose: string;
}

export interface TrojanAcousticGear {
  readonly paSystem: string;
  readonly wirelessMics: string;
  readonly digitalMixer: string;
  readonly wattsRmsOutdoor: number;
  readonly wattsMaxRider: number;
  readonly outdoorCoveragePax: number;
  readonly wattsPerPaxCanonical: number;
  readonly maxSplDbLey37: number;
  readonly includesSoundEngineer: boolean;
  readonly writtenGuarantee: boolean;
  readonly verbatimProof: string;
  readonly complementaryGear: readonly string[];
}

export interface TrojanIndexedProvider {
  readonly key: string;
  readonly slug: string;
  readonly name: string;
  readonly trojanCategory: ProviderProfileCategory;
  readonly catalogCategory: string;
  readonly province: string;
  readonly municipality: string;
  readonly contactPhone: string;
  readonly priceEur: number | null;
  readonly rating: number | null;
  readonly reviewsCount: number;
  readonly verified: boolean;
  readonly hdCoverUrl: string | null;
  readonly ph: string;
}

export interface TrojanWhatsappRagIndex {
  readonly schemaVersion: string;
  readonly generatedAt: string;
  readonly centralitaOficial: string;
  readonly escaparateCaballoDeTroya: {
    readonly sourceFile: string;
    readonly sourceSha256: string;
    readonly bodasNetVendorId: string;
    readonly entitySlug: string;
    readonly partidasMusicales: readonly TrojanMusicalPartida[];
    readonly faqs: readonly TrojanFaqEntry[];
    readonly conversionScripts: readonly TrojanConversionScript[];
    readonly equipamientoAcustico: TrojanAcousticGear;
  };
  readonly harvestSummary: {
    readonly hdVerifiedProvidersCount: number;
    readonly unclaimedPhoneLeaks: number;
    readonly trojanFieldTemplateSize: number;
    readonly categoryBreakdown: Readonly<Record<ProviderProfileCategory, number>>;
  };
  readonly providersByTrojanCategory: Readonly<Record<ProviderProfileCategory, readonly TrojanIndexedProvider[]>>;
}

export interface TrojanShowcaseMatch {
  readonly matchedTopic: 'PARTIDA_MUSICAL' | 'ACOUSTIC_RIDER' | 'SHOWCASE_FAQ';
  readonly partidaCode: 'CEREMONIA' | 'COCTEL' | 'BANQUETE' | 'FIESTA' | null;
  readonly headline: string;
  readonly factualSummary: string;
  readonly conversionPrompt: string;
}

export const TROJAN_WHATSAPP_INDEX_PATH: string = path.join(
  process.cwd(),
  'src',
  'lib',
  'rag',
  'trojan-whatsapp-index.json',
);

let cachedTrojanIndex: TrojanWhatsappRagIndex | null = null;

function normalizePlain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function loadTrojanWhatsappIndex(filePath: string = TROJAN_WHATSAPP_INDEX_PATH): TrojanWhatsappRagIndex | null {
  if (cachedTrojanIndex !== null && filePath === TROJAN_WHATSAPP_INDEX_PATH) {
    return cachedTrojanIndex;
  }
  if (!existsSync(filePath)) return null;
  const parsed = JSON.parse(readFileSync(filePath, 'utf8')) as TrojanWhatsappRagIndex;
  if (filePath === TROJAN_WHATSAPP_INDEX_PATH) {
    cachedTrojanIndex = parsed;
  }
  return parsed;
}

/**
 * Resuelve determinísticamente consultas sobre las 4 partidas musicales,
 * equipamiento acústico (Bose F1 / Shure / RMS) y FAQs reales de novios.
 */
export function resolveTrojanShowcaseQuery(rawQuery: string): TrojanShowcaseMatch | null {
  const index = loadTrojanWhatsappIndex();
  if (index === null) return null;

  const q = normalizePlain(rawQuery);
  if (q.length < 3) return null;

  const esc = index.escaparateCaballoDeTroya;
  const conversionPrompt = esc.conversionScripts[0]?.prompt ?? '¿En qué momento os viene mejor hablar o hacer videollamada?';

  // 1. Equipamiento acústico y técnico (Bose F1, Shure, vatios RMS, sonido exterior)
  if (/\b(?:bose|shure|axient|xr18|vatio|vatios|watt|watts|rms|2000w|2\.000w|altavoces|equipo propio|microfono|sonometro)\b/.test(q)) {
    const gear = esc.equipamientoAcustico;
    return {
      matchedTopic: 'ACOUSTIC_RIDER',
      partidaCode: null,
      headline: `Rider Acustico S-Class · ${gear.paSystem}`,
      factualSummary:
        `${gear.paSystem} (${String(gear.wattsRmsOutdoor)}W RMS exteriores hasta ${String(gear.outdoorCoveragePax)} pax / ${String(gear.wattsMaxRider)}W max rider), ` +
        `microfonia ${gear.wirelessMics} y mezcla ${gear.digitalMixer} con tecnico propio y garantia por escrito (< ${String(gear.maxSplDbLey37)} dB SPL, ${String(gear.wattsPerPaxCanonical)} W/pax).`,
      conversionPrompt,
    };
  }

  // 2. Partidas musicales específicas (Ceremonia, Cóctel, Banquete, Fiesta)
  const partidaMap: ReadonlyArray<{ readonly regex: RegExp; readonly code: 'CEREMONIA' | 'COCTEL' | 'BANQUETE' | 'FIESTA' }> = [
    { regex: /\b(?:ceremonia|iglesia|liturgi|civil|entrada de la novia|anillos)\b/, code: 'CEREMONIA' },
    { regex: /\b(?:coctel|aperitivo|bienvenida|copa de espera)\b/, code: 'COCTEL' },
    { regex: /\b(?:show solista|agrupacion|sobremesa|regalo sorpresa|sombreros)\b/, code: 'BANQUETE' },
    { regex: /\b(?:barra libre|fiesta total|discomovil|baile nupcial|karaoke|vallenato)\b/, code: 'FIESTA' },
  ];

  for (const rule of partidaMap) {
    if (rule.regex.test(q)) {
      const partida = esc.partidasMusicales.find((p) => p.code === rule.code);
      if (partida !== undefined) {
        const floor = Math.max(partida.floorPriceEur, TARIFA_BASE_SOLISTA_EUR);
        return {
          matchedTopic: 'PARTIDA_MUSICAL',
          partidaCode: partida.code,
          headline: partida.name,
          factualSummary: `${partida.summary.trim()} Desde ${floor.toFixed(2).replace('.', ',')} EUR (Centralita: ${CENTRALITA_EAR_OS}).`,
          conversionPrompt,
        };
      }
    }
  }

  // 3. FAQs reales del escaparate de novios
  const faqPatterns: ReadonlyArray<{ readonly regex: RegExp; readonly questionSubstring: string }> = [
    { regex: /\b(?:que incluye el pack|pack de boda)\b/, questionSubstring: 'pack de boda' },
    { regex: /\b(?:antelacion|cuanto tiempo antes)\b/, questionSubstring: 'antelación' },
    { regex: /\b(?:repertorio|cancion especial|tema que no est)\b/, questionSubstring: 'repertorio' },
    { regex: /\b(?:desplaza|fuera de madrid|viaja|europa)\b/, questionSubstring: 'desplazarte' },
    { regex: /\b(?:mas de una boda|exclusividad)\b/, questionSubstring: 'más de una boda' },
    { regex: /\b(?:horas extra|alargar)\b/, questionSubstring: 'horas extra' },
    { regex: /\b(?:cuanto dura|duracion)\b/, questionSubstring: 'Cuánto tiempo dura' },
  ];

  for (const fp of faqPatterns) {
    if (fp.regex.test(q)) {
      const matchedFaq = esc.faqs.find((f) => normalizePlain(f.question).includes(normalizePlain(fp.questionSubstring)));
      if (matchedFaq !== undefined) {
        return {
          matchedTopic: 'SHOWCASE_FAQ',
          partidaCode: null,
          headline: matchedFaq.question,
          factualSummary: matchedFaq.answer,
          conversionPrompt,
        };
      }
    }
  }

  return null;
}

/**
 * Convierte los proveedores HD cosechados de una categoría Trojan Horse al
 * contrato `IndexEntry` del motor determinista de WhatsApp Concierge, manteniendo
 * el Contact-Gate estricto (nunca expone teléfonos directos de unclaimed).
 */
export function loadTrojanIndexedEntries(categoryFilter?: ProviderProfileCategory): readonly IndexEntry[] {
  const index = loadTrojanWhatsappIndex();
  if (index === null) return [];

  const buckets: readonly TrojanIndexedProvider[] = categoryFilter
    ? (index.providersByTrojanCategory[categoryFilter] ?? [])
    : (Object.values(index.providersByTrojanCategory).flat() as TrojanIndexedProvider[]);

  return buckets.map((p): IndexEntry => ({
    key: p.key,
    slug: p.slug,
    name: p.name,
    category: p.catalogCategory,
    province: p.province,
    municipality: p.municipality,
    // Contact-Gate: phone nunca expone línea privada; Centralita gestiona el handoff
    phone: null,
    priceEur: p.priceEur,
    rating: p.rating,
    verified: p.verified,
    completeness: 90,
    ph: p.ph,
  }));
}
