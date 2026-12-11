/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAPABILITY POLICY · RESOLUCIÓN DE NIVEL EN SERVIDOR (TIER REAL)
 * ════════════════════════════════════════════════════════════════════════════
 * Puente entre el nivel PERSISTIDO (PostgreSQL / catálogo en disco) y la capa
 * pura `capability-policy.ts`.
 *
 * Por qué existe: el cuerpo de la petición es DATO NO CONFIABLE. Si el modo
 * agente se decidiera con `body.membershipTier`, cualquiera con una consola
 * abierta obtendría memoria, cruce de agenda en vivo y enlace de depósito
 * sobre una ficha que no ha reclamado. Aquí el nivel se lee SIEMPRE de la
 * fuente real y el valor del cliente sólo sirve para detectar la manipulación.
 *
 * ORDEN DE PRECEDENCIA (una sola dirección de datos):
 *   1. PostgreSQL (si hay `DATABASE_URL` y la tabla responde).
 *   2. Catálogo en disco (`public/data/fichas/*.json` + whitelist/blacklist).
 *   3. Sin ficha localizada ⇒ `DIRECTORY_UNCLAIMED` (fail-closed, SEC-1).
 *
 * `SOVEREIGN_FOUNDER` no se escribe en ninguna fila: es el rango intrínseco de
 * la casa (Productora EAR · Paciente Cero e78903) y se resuelve por identidad
 * canónica, no por una marca editable en base de datos.
 *
 * MÓDULO DE SERVIDOR: usa `node:fs` a través de los cargadores del catálogo.
 * Prohibido importar desde `"use client"` (INV-07).
 * ════════════════════════════════════════════════════════════════════════════
 */

import { getProviderTier } from '@/lib/providers/visibility';
import {
  findFichaByKey,
  findFichaBySlug,
  resolveFichaFromUrlOrText,
} from '@/lib/providers/fichaProvider';
import type { ProviderFicha } from '@/lib/providers/providerFichaTypes';
import { loadIndexEntries, type IndexEntry } from '@/lib/mcp/fichas-catalog';
import { readCapabilityOverride } from '@/lib/assistant/capability-override-store';
import {
  coerceMembershipTier,
  readClientClaimedTier,
  resolveAssistantPolicy,
  type AssistantCapabilityContract,
  type AssistantModeDecisionSource,
  type ManualCapabilityOverride,
  type MembershipTier,
} from '@/lib/assistant/capability-policy';

/** Fuente de la que salió el nivel (trazabilidad sin filtrar datos internos). */
export type TierResolutionSource = 'database' | 'catalog' | 'not_found';

export interface ResolvedAssistantTier {
  readonly tier: MembershipTier;
  readonly source: TierResolutionSource;
  /** Slug canónico usado para la consulta (recortado); `null` si no hubo. */
  readonly resolvedSlug: string | null;
  /** `true` si el cliente envió un nivel que el servidor NO ha podido respaldar. */
  readonly clientClaimEscalation: boolean;
  /** Interruptor manual del Director vigente (`null` = sin anulación). */
  readonly manualOverride: ManualCapabilityOverride;
  /** Qué regla decidió el modo final (auditoría interna, nunca al cliente). */
  readonly decisionSource: AssistantModeDecisionSource;
}

/**
 * Identidad canónica del Paciente Cero. Incluye la CLAVE del nodo (`e78903`,
 * usada como `providerId` en el catálogo y en las cotizaciones) además del
 * slug y los nombres comerciales: el CEO lo nombró por ambos identificadores y
 * sin la clave el turno degradaba a informativo desde rutas que llegan con
 * `activeEntity.id = 'e78903'`.
 */
const SOVEREIGN_SLUGS: readonly string[] = ['productora-ear', 'edwin-agudelo', 'e78903'];
const SOVEREIGN_NAMES: readonly string[] = ['edwin agudelo', 'productora ear'];

/** Identidad canónica de la casa (rango intrínseco, no editable en BD). */
export function isSovereignIdentity(input: {
  readonly slug?: string | null;
  readonly name?: string | null;
}): boolean {
  const slug: string = typeof input.slug === 'string' ? input.slug.trim().toLowerCase() : '';
  const name: string = typeof input.name === 'string' ? input.name.trim().toLowerCase() : '';
  if (SOVEREIGN_SLUGS.includes(slug)) return true;
  return SOVEREIGN_NAMES.some((needle: string) => name.includes(needle));
}

/** Normaliza el slug de consulta: minúsculas, sin espacios ni barras. */
function sanitizeSlug(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const value: string = raw.trim().toLowerCase();
  if (value.length < 2 || value.length > 160) return null;
  if (!/^[a-z0-9][a-z0-9._:\/-]*$/.test(value)) return null;
  return value;
}

/** Traduce el tier del catálogo/whitelist al vocabulario de membresía. */
function tierFromProviderTier(providerTier: string): MembershipTier {
  switch (providerTier) {
    case 'SOVEREIGN':
      return 'SOVEREIGN_FOUNDER';
    case 'CLAIMED':
      return 'CLAIMED_PRO';
    default:
      // `DIRECTORY_UNCLAIMED`, `BLACKLISTED` y cualquier valor nuevo degradan a
      // ficha sin reclamar: el modo agente NUNCA se concede por defecto.
      return 'DIRECTORY_UNCLAIMED';
  }
}

/** Consulta la ficha del catálogo en disco por slug, clave o URL absorbida. */
function loadCatalogFicha(slug: string): ProviderFicha | null {
  const direct: ProviderFicha | null = findFichaBySlug(slug) ?? findFichaByKey(slug);
  if (direct !== null) return direct;
  const fromUrl: ProviderFicha | null = resolveFichaFromUrlOrText(slug);
  if (fromUrl !== null) return fromUrl;

  if (slug.length < 3) return null;
  const entries: readonly IndexEntry[] = loadIndexEntries();
  const match: IndexEntry | undefined = entries.find(
    (entry: IndexEntry) => entry.slug.toLowerCase() === slug || entry.key.toLowerCase() === slug,
  );
  if (match === undefined) return null;
  return {
    key: match.key,
    vendorId: match.key.startsWith('v-') ? match.key.slice(2) : null,
    slug: match.slug,
    name: match.name,
    category: match.category,
    province: match.province,
    municipality: match.municipality,
    phone: match.phone,
    priceEur: match.priceEur,
    priceRange: '',
    rating: match.rating,
    reviewsCount: null,
    description: '',
    image: '',
    profileUrl: '',
    web: '',
    lat: null,
    lng: null,
    sources: ['catalogo_html'],
    matchMode: 'vendorId',
    verified: match.verified,
    completeness: match.completeness,
    provenanceHash: match.ph,
  };
}

/**
 * Nivel persistido en PostgreSQL. Devuelve `null` si no hay base de datos
 * configurada, si el esquema no expone el campo o si la consulta falla: en ese
 * caso el llamador degrada al catálogo en disco (nunca a modo agente).
 */
async function readTierFromDatabase(slug: string): Promise<MembershipTier | null> {
  const databaseUrl: string | undefined = process.env.DATABASE_URL;
  if (typeof databaseUrl !== 'string' || databaseUrl.trim().length === 0) return null;

  try {
    const { prisma } = await import('@/lib/prisma');
    const delegate = (prisma as unknown as Record<string, unknown>).provider as
      | { findFirst?: (args: unknown) => Promise<unknown> }
      | undefined;
    if (delegate === undefined || typeof delegate.findFirst !== 'function') return null;

    const row: unknown = await delegate.findFirst({
      where: { OR: [{ slug }, { key: slug }] },
      select: { slug: true, name: true, membershipTier: true, isClaimed: true },
    });
    if (row === null || typeof row !== 'object') return null;

    const record: Record<string, unknown> = row as Record<string, unknown>;
    const name: string = typeof record.name === 'string' ? record.name : '';
    if (isSovereignIdentity({ slug, name })) return 'SOVEREIGN_FOUNDER';

    const declared: MembershipTier = coerceMembershipTier(record.membershipTier);
    if (declared !== 'DIRECTORY_UNCLAIMED') return declared;
    return record.isClaimed === true ? 'CLAIMED_PRO' : 'DIRECTORY_UNCLAIMED';
  } catch {
    // Sin esquema, sin conexión o consulta fallida: se declara el hueco y se
    // sigue por el catálogo en disco (fail-closed, cero verde por defecto).
    return null;
  }
}

/**
 * Resuelve el nivel REAL de una ficha en servidor.
 *
 * @param providerSlug Slug/clave/URL de la ficha consultada (dato del cliente,
 *                     saneado aquí antes de tocar cualquier cargador).
 */
export async function resolveServerMembershipTier(providerSlug: unknown): Promise<ResolvedAssistantTier> {
  const slug: string | null = sanitizeSlug(providerSlug);
  const override: ManualCapabilityOverride = readCapabilityOverride(slug);
  const base = {
    manualOverride: override,
    clientClaimEscalation: false,
  } as const;

  if (slug === null) {
    return { ...base, tier: 'DIRECTORY_UNCLAIMED', source: 'not_found', resolvedSlug: null, decisionSource: 'FREE_INFO' };
  }

  if (isSovereignIdentity({ slug })) {
    return {
      ...base,
      tier: 'SOVEREIGN_FOUNDER',
      source: 'catalog',
      resolvedSlug: slug,
      decisionSource: override === null ? 'SOVEREIGN_OPERATIVE' : 'MANUAL_OVERRIDE',
    };
  }

  const fromDb: MembershipTier | null = await readTierFromDatabase(slug);
  if (fromDb !== null) {
    return {
      ...base,
      tier: fromDb,
      source: 'database',
      resolvedSlug: slug,
      decisionSource: announceDecision(override, fromDb),
    };
  }

  const ficha: ProviderFicha | null = loadCatalogFicha(slug);
  if (ficha === null) {
    return {
      ...base,
      tier: 'DIRECTORY_UNCLAIMED',
      source: 'not_found',
      resolvedSlug: slug,
      decisionSource: override === null ? 'FREE_INFO' : 'MANUAL_OVERRIDE',
    };
  }

  if (isSovereignIdentity({ slug: ficha.slug, name: ficha.name })) {
    return {
      ...base,
      tier: 'SOVEREIGN_FOUNDER',
      source: 'catalog',
      resolvedSlug: ficha.slug,
      decisionSource: override === null ? 'SOVEREIGN_OPERATIVE' : 'MANUAL_OVERRIDE',
    };
  }

  const providerTier: string = getProviderTier({ id: ficha.key, slug: ficha.slug, name: ficha.name });
  const tier: MembershipTier = tierFromProviderTier(providerTier);
  return {
    ...base,
    tier,
    source: 'catalog',
    resolvedSlug: ficha.slug,
    decisionSource: announceDecision(override, tier),
  };
}

/** Qué regla manda: el interruptor manual si existe; si no, el nivel real. */
function announceDecision(
  override: ManualCapabilityOverride,
  tier: MembershipTier,
): AssistantModeDecisionSource {
  if (override !== null) return 'MANUAL_OVERRIDE';
  return tier === 'DIRECTORY_UNCLAIMED' ? 'FREE_INFO' : 'PAID_PLAN_OPERATIVE';
}

/**
 * ¿El cuerpo del cliente intenta forzar un modo superior al que respalda la
 * fuente real? Se usa para devolver un error público y para la telemetría.
 *
 * El interruptor manual del Director NO se puede forjar desde el cuerpo: nunca
 * se lee de `clientBody`, sólo del fichero que escribe el panel protegido.
 */
export function detectsTierEscalation(rawBody: unknown, resolved: MembershipTier): boolean {
  const claimed: MembershipTier | null = readClientClaimedTier(rawBody);
  if (claimed === null) return false;
  if (claimed === 'DIRECTORY_UNCLAIMED') return false;
  return resolved === 'DIRECTORY_UNCLAIMED';
}

/**
 * Contrato de capacidades listo para el Route Handler / webhook.
 *
 * ORDEN ESTRICTO (directiva del CEO, 2026-12-11), resuelto ÍNTEGRAMENTE en
 * servidor:
 *   1. Interruptor manual del Director (fichero del panel protegido).
 *   2. Paciente Cero (`edwin-agudelo` / `e78903`).
 *   3. Plan de pago activo (`CLAIMED_PRO` / `SOVEREIGN_FOUNDER`).
 *   4. Modo informativo (`CHATBOT_INFO`).
 *
 * `clientBody` se inspecciona SÓLO para detectar la escalada, nunca para
 * conceder: un `membershipTier` inyectado en la consola del navegador no abre
 * la agenda ni el enlace de depósito.
 */
export async function resolveAssistantCapabilitiesForRequest(input: {
  readonly providerSlug?: unknown;
  readonly clientBody?: unknown;
}): Promise<{ readonly contract: AssistantCapabilityContract; readonly resolution: ResolvedAssistantTier }> {
  const resolution: ResolvedAssistantTier = await resolveServerMembershipTier(input.providerSlug);
  const escalated: boolean = detectsTierEscalation(input.clientBody, resolution.tier);
  const policy = resolveAssistantPolicy({
    serverResolvedTier: resolution.tier,
    manualOverride: resolution.manualOverride,
    sovereignIdentity: resolution.tier === 'SOVEREIGN_FOUNDER',
  });
  return {
    contract: policy.contract,
    resolution: { ...resolution, clientClaimEscalation: escalated, decisionSource: policy.decisionSource },
  };
}
