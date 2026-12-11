/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAPABILITY POLICY — INTERRUPTOR DETERMINISTA CHATBOT vs. AGENTE COMPLETO
 * ════════════════════════════════════════════════════════════════════════════
 * Por qué existe: EAR OS atiende a dos poblaciones comerciales muy distintas
 * sobre el MISMO asistente. Una ficha del directorio sin reclamar no paga nada
 * y no ha autorizado agenda, memoria ni automatizaciones; una ficha reclamada
 * (`CLAIMED_PRO`) o el Paciente Cero (`SOVEREIGN_FOUNDER`) sí. Dar el mismo
 * poder operativo a ambas convierte un directorio público en un servicio
 * gratuito de coordinación y expone herramientas de agenda en vivo sin
 * contraprestación.
 *
 * Este módulo es PURAMENTE DECISORIO: no ejecuta herramientas, no toca la red,
 * no lee disco y no importa `node:*`. Recibe un nivel y devuelve CAPACIDADES.
 * El llamador (Route Handler o webhook) es quien obedece ese contrato.
 *
 *   membershipTier                 →  mode                 →  capacidades
 *   DIRECTORY_UNCLAIMED (o nada)   →  CHATBOT_INFO         →  ficha + CTA
 *   CLAIMED_PRO                    →  AGENT_OPERATIVE      →  + memoria/agenda
 *   SOVEREIGN_FOUNDER              →  AGENT_OPERATIVE      →  + memoria/agenda
 *
 * CANDADOS DUROS:
 *   1. FAIL-CLOSED: un nivel ausente, `null`, `undefined`, vacío o desconocido
 *      degrada a `CHATBOT_INFO`. Nunca al revés (SEC-1).
 *   2. El cliente NUNCA decide el modo: `resolveAssistantCapabilityMode` sólo
 *      acepta el nivel ya resuelto en servidor. Hay una función aparte
 *      (`readClientClaimedTier`) que declara qué ha mandado el navegador, y su
 *      resultado NO se usa para conceder permisos.
 *   3. Cero jerga técnica en lo que ve el cliente: los textos de `cta` están
 *      escritos en lenguaje comercial (cero `SSOT`, `HITL`, `fallback`, hash).
 *   4. Cero `any`. Todo el contrato es de tipos explícitos.
 *
 * MÓDULO PURO: importable desde servidor y desde scripts de verificación.
 * ════════════════════════════════════════════════════════════════════════════
 */

import { CENTRALITA_EAR_OS, DEPOSITO_STRIPE_EUR } from '@/lib/constants/ear-os-ssot';

/* ──────────────────────────────────────────────────────────────────────────── */
/* 1 · Vocabulario cerrado                                                     */
/* ──────────────────────────────────────────────────────────────────────────── */

export type MembershipTier = 'DIRECTORY_UNCLAIMED' | 'CLAIMED_PRO' | 'SOVEREIGN_FOUNDER';

/** Los dos únicos modos de operación del asistente único. */
export type AssistantCapabilityMode = 'CHATBOT_INFO' | 'AGENT_OPERATIVE';

/** Herramientas y automatizaciones que el modo puede habilitar o vetar. */
export type AssistantCapability =
  | 'FICHA_VERIFIED_QA'
  | 'SESSION_MEMORY'
  | 'LIVE_CALENDAR_CROSSCHECK'
  | 'DATE_BLOCKING'
  | 'CLOSED_SSOT_QUOTE'
  | 'DEPOSIT_LINK'
  | 'PROACTIVE_N8N_AUTOMATION'
  | 'HITL_ESCALATION';

/** CTA comercial determinista, ya redactado en lenguaje de cliente. */
export interface AssistantCta {
  readonly available: boolean;
  /** Ruta pública canónica de presupuesto. */
  readonly quoteHref: string;
  /** Teléfono de la centralita oficial (texto de pantalla). */
  readonly phone: string;
  /** Enlace `wa.me` ya compuesto (cero host cableado en la UI). */
  readonly whatsappHref: string;
  /** Etiqueta corta y comercial, sin jerga interna. */
  readonly label: string;
  /** Frase exacta, ya redactada, para pegar en la respuesta. */
  readonly message: string;
}

/** Contrato completo que devuelve la política. */
export interface AssistantCapabilityContract {
  readonly mode: AssistantCapabilityMode;
  /** Nivel REALMENTE resuelto en servidor (nunca el del cuerpo del cliente). */
  readonly tier: MembershipTier;
  readonly canChatAboutFicha: boolean;
  readonly canRememberSession: boolean;
  readonly canCrossCheckLiveCalendar: boolean;
  readonly canBlockDate: boolean;
  readonly canIssueClosedQuote: boolean;
  readonly canLinkDeposit: boolean;
  readonly canTriggerProactiveAutomation: boolean;
  readonly canEscalateToHumanTeam: boolean;
  readonly capabilities: readonly AssistantCapability[];
  /** Huella legible del motivo (telemetría interna; no se pinta al cliente). */
  readonly reason: string;
  readonly cta: AssistantCta;
}

/* ──────────────────────────────────────────────────────────────────────────── */
/* 2 · Resolución del nivel (neutraliza el nivel que manda el cliente)         */
/* ──────────────────────────────────────────────────────────────────────────── */

const UNCLAIMED: MembershipTier = 'DIRECTORY_UNCLAIMED';

/** Los tres niveles de membresía vigentes (mismo vocabulario que el onboarding). */
export const MEMBERSHIP_TIERS: readonly MembershipTier[] = [
  'DIRECTORY_UNCLAIMED',
  'CLAIMED_PRO',
  'SOVEREIGN_FOUNDER',
];

function normalizeTierValue(raw: unknown): MembershipTier | null {
  if (typeof raw !== 'string') return null;
  const value: string = raw.trim().toUpperCase();
  if (value.length === 0 || value.length > 40) return null;
  for (const tier of MEMBERSHIP_TIERS) {
    if (tier === value) return tier;
  }
  return null;
}

/**
 * Nivel que el navegador AFIRMA en el cuerpo de la petición.
 *
 * Se aísla en una función propia para que quede escrito en el código —y en el
 * arnés— que este valor NO concede permisos: sólo sirve para detectar el
 * intento de manipulación y rechazar el turno con un código público.
 */
export function readClientClaimedTier(rawBody: unknown): MembershipTier | null {
  if (rawBody === null || typeof rawBody !== 'object' || Array.isArray(rawBody)) return null;
  const record: Record<string, unknown> = rawBody as Record<string, unknown>;
  return normalizeTierValue(record.membershipTier ?? record.membership_tier ?? record.tier);
}

/**
 * Nivel REAL de la ficha. Acepta el valor ya resuelto en servidor (catálogo,
 * whitelist/blacklist, PostgreSQL) y es FAIL-CLOSED ante cualquier otro dato:
 * `undefined`, `null`, cadena vacía, número, objeto o nivel inventado ⇒
 * `DIRECTORY_UNCLAIMED` (modo `CHATBOT_INFO`).
 */
export function coerceMembershipTier(sourceResolvedTier: unknown): MembershipTier {
  const tier: MembershipTier | null = normalizeTierValue(sourceResolvedTier);
  return tier === null ? UNCLAIMED : tier;
}

/* ──────────────────────────────────────────────────────────────────────────── */
/* 3 · Tabla determinista de capacidades por nivel                             */
/* ──────────────────────────────────────────────────────────────────────────── */

interface TierCapabilityRow {
  readonly mode: AssistantCapabilityMode;
  readonly capabilities: readonly AssistantCapability[];
  readonly canRememberSession: boolean;
  readonly reason: string;
}

const OPERATIVE_FULL: readonly AssistantCapability[] = [
  'FICHA_VERIFIED_QA',
  'SESSION_MEMORY',
  'LIVE_CALENDAR_CROSSCHECK',
  'DATE_BLOCKING',
  'CLOSED_SSOT_QUOTE',
  'DEPOSIT_LINK',
  'PROACTIVE_N8N_AUTOMATION',
  'HITL_ESCALATION',
];

/**
 * `CLAIMED_PRO` y `SOVEREIGN_FOUNDER` comparten la misma potencia operativa:
 * los distingue el reparto económico (Split 80/10/10), no las capacidades del
 * asistente. Inventar un tercer modo sería una ficha de más sin efecto real.
 */
const TIER_CAPABILITY_TABLE: Readonly<Record<MembershipTier, TierCapabilityRow>> = {
  DIRECTORY_UNCLAIMED: {
    mode: 'CHATBOT_INFO',
    capabilities: ['FICHA_VERIFIED_QA'],
    canRememberSession: false,
    reason: 'ficha sin reclamar: solo informacion publicada en la ficha',
  },
  CLAIMED_PRO: {
    mode: 'AGENT_OPERATIVE',
    capabilities: OPERATIVE_FULL,
    canRememberSession: true,
    reason: 'ficha reclamada con plan de pago: agente operativo completo',
  },
  SOVEREIGN_FOUNDER: {
    mode: 'AGENT_OPERATIVE',
    capabilities: OPERATIVE_FULL,
    canRememberSession: true,
    reason: 'cuenta soberana fundadora: agente operativo completo',
  },
};

/* ──────────────────────────────────────────────────────────────────────────── */
/* 4 · CTA comercial (cero jerga, cifras del SSOT)                            */
/* ──────────────────────────────────────────────────────────────────────────── */

/** Ruta pública canónica del embudo de presupuesto. */
export const ASSISTANT_QUOTE_HREF: string = '/presupuesto';

/** Ruta canónica de bloqueo con depósito (Stripe Price-Lock). */
export const ASSISTANT_DEPOSIT_HREF: string = '/checkout/presupuesto';

function buildCentralitaWhatsAppHref(message: string): string {
  const digits: string = CENTRALITA_EAR_OS.replace(/\D/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/**
 * CTA estándar del modo informativo. Es el MISMO para toda ficha no reclamada:
 * el chatbot nunca improvisa un canal distinto ni promete agenda.
 */
export function buildChatbotInfoCta(): AssistantCta {
  return {
    available: true,
    quoteHref: ASSISTANT_QUOTE_HREF,
    phone: CENTRALITA_EAR_OS,
    whatsappHref: buildCentralitaWhatsAppHref('Hola, quiero informacion y presupuesto para mi evento.'),
    label: 'Solicitar presupuesto',
    message:
      `Puedo darte los datos publicados de esta ficha. Para el presupuesto cerrado de tu evento: ` +
      `${ASSISTANT_QUOTE_HREF} o llamada a la centralita ${CENTRALITA_EAR_OS}.`,
  };
}

/** CTA del modo operativo: presupuesto cerrado y bloqueo con depósito. */
export function buildAgentOperativeCta(): AssistantCta {
  const deposit: string = DEPOSITO_STRIPE_EUR.toFixed(2).replace('.', ',');
  return {
    available: true,
    quoteHref: ASSISTANT_QUOTE_HREF,
    phone: CENTRALITA_EAR_OS,
    whatsappHref: buildCentralitaWhatsAppHref('Hola, quiero cerrar la reserva de mi evento con Productora EAR.'),
    label: `Bloquear fecha con ${deposit} EUR`,
    message:
      `Puedo consultar la agenda real y cerrar el importe al centimo. La fecha se bloquea en firme con ` +
      `${deposit} EUR, que se descuentan integros del total.`,
  };
}

/* ──────────────────────────────────────────────────────────────────────────── */
/* 5 · Resolución de la política                                              */
/* ──────────────────────────────────────────────────────────────────────────── */

/**
 * Interruptor manual del Director (CEO) para muestras puntuales.
 *
 * `null` significa «sin anulación»: manda la política automática (Paciente Cero
 * / plan de pago). Un booleano FUERZA el modo para esa ficha concreta, tanto
 * para encender el agente en una muestra gratuita como para apagarlo en una
 * ficha de pago.
 *
 * FAIL-CLOSED: el valor se normaliza aquí, en el módulo puro. Cualquier cosa que
 * no sea `true`/`false` real (cadenas, números, objetos, `undefined`) degrada a
 * `null`; y la lectura desde disco/red la hace sólo el servidor.
 */
export type ManualCapabilityOverride = boolean | null;

/** Origen de la decisión final (telemetría interna, nunca se pinta al cliente). */
export type AssistantModeDecisionSource =
  | 'MANUAL_OVERRIDE'
  | 'SOVEREIGN_OPERATIVE'
  | 'PAID_PLAN_OPERATIVE'
  | 'FREE_INFO';

export interface ResolveCapabilityInput {
  /**
   * Nivel resuelto EN SERVIDOR (catálogo/whitelist/PostgreSQL). Lo que envíe el
   * navegador no entra por aquí: si entra sin respaldo, degrada a ficha sin
   * reclamar y el modo agente queda cerrado.
   */
  readonly serverResolvedTier?: MembershipTier | string | null;
  /** Interruptor manual del Director ya leído en servidor (`null` = sin anular). */
  readonly manualOverride?: ManualCapabilityOverride | unknown;
  /** ¿La identidad es el Paciente Cero canónico (`edwin-agudelo` / `e78903`)? */
  readonly sovereignIdentity?: boolean;
}

/** Normaliza el interruptor manual: sólo `true`/`false` cuentan. */
export function coerceManualOverride(raw: unknown): ManualCapabilityOverride {
  if (raw === true) return true;
  if (raw === false) return false;
  return null;
}

/**
 * ORDEN ESTRICTO DE PRECEDENCIA (directiva del CEO, 2026-12-11):
 *   1. Interruptor manual del Director (CEO) → fuerza el modo.
 *   2. Paciente Cero (`edwin-agudelo` / `e78903`) → AGENT_OPERATIVE.
 *   3. Plan de pago activo (`CLAIMED_PRO` / `SOVEREIGN_FOUNDER`) → AGENT_OPERATIVE.
 *   4. Resto (ficha gratuita, sin reclamar, nivel desconocido) → CHATBOT_INFO.
 *
 * `resolveAssistantCapabilityMode()` sigue aceptando un nivel suelto (firma
 * histórica) y aplica la tabla por nivel; `resolveAssistantPolicy()` expone la
 * precedencia completa para las rutas que ya resuelven identidad y anulación.
 */
export function resolveAssistantPolicy(input: ResolveCapabilityInput): {
  readonly contract: AssistantCapabilityContract;
  readonly decisionSource: AssistantModeDecisionSource;
} {
  const tier: MembershipTier = coerceMembershipTier(input.serverResolvedTier);
  const manual: ManualCapabilityOverride = coerceManualOverride(input.manualOverride);
  const sovereign: boolean = input.sovereignIdentity === true || tier === 'SOVEREIGN_FOUNDER';

  if (manual !== null) {
    return {
      contract: buildContract(
        manual ? 'AGENT_OPERATIVE' : 'CHATBOT_INFO',
        tier,
        manual ? 'interruptor manual del Director: activado' : 'interruptor manual del Director: desactivado',
      ),
      decisionSource: 'MANUAL_OVERRIDE',
    };
  }
  if (sovereign) {
    return { contract: buildContract('AGENT_OPERATIVE', tier, 'soberano'), decisionSource: 'SOVEREIGN_OPERATIVE' };
  }
  if (tier === 'CLAIMED_PRO') {
    return { contract: buildContract('AGENT_OPERATIVE', tier, 'plan de pago'), decisionSource: 'PAID_PLAN_OPERATIVE' };
  }
  return { contract: buildContract('CHATBOT_INFO', tier, 'ficha gratuita'), decisionSource: 'FREE_INFO' };
}

/** Construye el contrato para un modo ya decidido (una sola tabla de verdad). */
function buildContract(
  mode: AssistantCapabilityMode,
  tier: MembershipTier,
  reasonSuffix: string,
): AssistantCapabilityContract {
  const operative: boolean = mode === 'AGENT_OPERATIVE';
  const row: TierCapabilityRow = TIER_CAPABILITY_TABLE[operative ? 'CLAIMED_PRO' : 'DIRECTORY_UNCLAIMED'];
  return {
    mode,
    tier,
    canChatAboutFicha: true,
    canRememberSession: operative,
    canCrossCheckLiveCalendar: operative,
    canBlockDate: operative,
    canIssueClosedQuote: operative,
    canLinkDeposit: operative,
    canTriggerProactiveAutomation: operative,
    canEscalateToHumanTeam: operative,
    capabilities: operative ? OPERATIVE_FULL : row.capabilities,
    reason: operative
      ? `modo agente operativo (${reasonSuffix})`
      : `modo asistente informativo (${reasonSuffix}): solo datos verificados`,
    cta: operative ? buildAgentOperativeCta() : buildChatbotInfoCta(),
  };
}

/**
 * Interruptor determinista: `resolveAssistantCapabilityMode(membershipTier)`.
 *
 * Dos ejecuciones con la misma entrada devuelven exactamente el mismo contrato
 * (misma lista de capacidades, mismo CTA, mismo modo). Cero aleatoriedad.
 */
export function resolveAssistantCapabilityMode(
  membershipTier?: MembershipTier | string | null,
): AssistantCapabilityContract {
  const tier: MembershipTier = coerceMembershipTier(membershipTier);
  const row: TierCapabilityRow = TIER_CAPABILITY_TABLE[tier];
  return buildContract(row.mode, tier, row.mode === 'AGENT_OPERATIVE' ? tier : 'ficha sin reclamar');
}

/** Atajo legible: ¿este modo puede tocar herramientas operativas? */
export function isOperativeMode(contract: AssistantCapabilityContract): boolean {
  return contract.mode === 'AGENT_OPERATIVE';
}

/**
 * ¿Está permitida esta capacidad bajo el contrato? Función de una sola verdad
 * para que ninguna ruta invente su propio `if (tier === ...)`.
 */
export function isCapabilityAllowed(
  contract: AssistantCapabilityContract,
  capability: AssistantCapability,
): boolean {
  return contract.capabilities.includes(capability);
}

/* ──────────────────────────────────────────────────────────────────────────── */
/* 6 · Guarda de vocabulario (cero jerga técnica al cliente)                  */
/* ──────────────────────────────────────────────────────────────────────────── */

/** Términos internos que JAMÁS pueden llegar al texto que lee el cliente. */
export const CLIENT_FORBIDDEN_TERMS: readonly string[] = [
  'SSOT',
  'SHA-256',
  'SHA256',
  'membershipTier',
  'DIRECTORY_UNCLAIMED',
  'CLAIMED_PRO',
  'SOVEREIGN_FOUNDER',
  'fallback',
  'HITL',
  'AGENT_OPERATIVE',
  'CHATBOT_INFO',
];

/**
 * Detecta jerga técnica en un texto destinado al cliente final.
 * Devuelve la lista de términos encontrados (vacía = texto limpio).
 */
export function findClientFacingJargon(text: string): readonly string[] {
  if (typeof text !== 'string' || text.length === 0) return [];
  const haystack: string = text.toLowerCase();
  const hits: string[] = [];
  for (const term of CLIENT_FORBIDDEN_TERMS) {
    if (haystack.includes(term.toLowerCase())) hits.push(term);
  }
  return hits;
}
