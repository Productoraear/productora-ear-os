/**
 * ════════════════════════════════════════════════════════════════════════════
 * 🛡️ EAR OS — CENTINELA ANTI-FRAUDE, PACTO DE LEALTAD Y LISTA NEGRA (SHA-256)
 * ════════════════════════════════════════════════════════════════════════════
 * Blindaje algorítmico contra picaresca, elusión de comisiones y dobles registros.
 *
 * DOCTRINA DEL CEO:
 * 1. Hashes irreversibles SHA-256 de números de teléfono y emails infractores.
 * 2. Detección inmediata en tiempo de registro o edición de perfil (0 ms).
 * 3. Primer incumplimiento: Multa de 100,00 € vía Stripe Price-Lock y firma
 *    de compromiso para reactivación.
 * 4. Segundo incumplimiento: Expulsión definitiva e irreversible de EAR OS y
 *    de la red de alianzas.
 * ════════════════════════════════════════════════════════════════════════════
 */

import { createHash } from 'crypto';
import defaultPrisma from '@/lib/prisma';
import type { PrismaClient } from '@prisma/client';
import { DEPOSITO_STRIPE_EUR } from '@/lib/constants/ear-os-ssot';

export type InfractionLevel = 'WARNING' | 'PENALTY_PENDING_100' | 'PERMANENT_EXPULSION';

export interface BlacklistRecord {
  readonly id: string;
  readonly phoneHash: string;
  readonly emailHash: string;
  readonly maskedIdentifier: string; // ej. "658***211 / us***@dom.com"
  readonly level: InfractionLevel;
  readonly reason: string;
  readonly penaltyPaid: boolean;
  readonly penaltyStripeSessionId?: string;
  readonly registeredAt: string;
  readonly updatedAt: string;
}

/** Hasheado determinista y limpio de teléfono para evitar fugas y comparar identidades */
export function hashPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  // Extraer los últimos 9 dígitos estándar en España
  const canonical = digits.length >= 9 ? digits.slice(-9) : digits;
  return createHash('sha256').update(canonical).digest('hex');
}

/** Hasheado determinista de correo electrónico */
export function hashEmail(email: string): string {
  const normalized = email.trim().toLowerCase();
  return createHash('sha256').update(normalized).digest('hex');
}

/** Enmascarador de teléfono para auditoría segura sin exponer datos privados */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 5) return '***';
  return `${digits.slice(0, 3)}***${digits.slice(-3)}`;
}

/** Enmascarador de email */
export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain || local.length <= 2) return '***@***';
  return `${local.slice(0, 2)}***@${domain}`;
}

/**
 * Registro de infractores en memoria.
 *
 * ⚠️ La fuente de verdad en producción es PostgreSQL (ver
 * `screenSovereignRegistration`). Este array existe únicamente como superficie
 * de pruebas y debe permanecer VACÍO en el repositorio: un registro hardcodeado
 * con un infractor ficticio era una fachada (Ley AF-2) y señalaba a una persona
 * concreta sin sentencia (riesgo RGPD / Ley 3/1991).
 */
export const SOVEREIGN_BLACKLIST_REGISTRY: BlacklistRecord[] = [];

/**
 * Validador Centinela síncrono sobre el registro en memoria.
 *
 * @deprecated Sin persistencia real. En cualquier ruta de alta usa
 * `screenSovereignRegistration()` (async, PostgreSQL, fail-closed).
 */
export function checkSovereignBlacklist(phone?: string, email?: string): {
  isBlocked: boolean;
  record?: BlacklistRecord;
  penaltyRequired: boolean;
  message?: string;
} {
  const pHash = phone ? hashPhone(phone) : null;
  const eHash = email ? hashEmail(email) : null;

  const found = SOVEREIGN_BLACKLIST_REGISTRY.find(
    (b) => (pHash && b.phoneHash === pHash) || (eHash && b.emailHash === eHash)
  );

  if (!found) {
    return { isBlocked: false, penaltyRequired: false };
  }

  if (found.level === 'PERMANENT_EXPULSION') {
    return {
      isBlocked: true,
      record: found,
      penaltyRequired: false,
      message: 'Acceso denegado de forma definitiva e irreversible por incumplimiento grave del Pacto de Lealtad EAR OS.',
    };
  }

  if (found.level === 'PENALTY_PENDING_100' && !found.penaltyPaid) {
    return {
      isBlocked: true,
      record: found,
      penaltyRequired: true,
      message: `Perfil suspendido por infracción de contratación. Se requiere regularización mediante abono de penalización de ${DEPOSITO_STRIPE_EUR.toFixed(2).replace('.', ',')} € (Stripe Price-Lock).`,
    };
  }

  return { isBlocked: false, penaltyRequired: false };
}

/**
 * ════════════════════════════════════════════════════════════════════════════
 * CABLEADO EN PRODUCCIÓN (registro/alta de proveedor y afiliado)
 * ════════════════════════════════════════════════════════════════════════════
 * Persistencia real en PostgreSQL (`providerProfile` + `AffiliateProfile`).
 * Los hashes SHA-256 se recalculan en cada consulta: nunca se almacena el
 * número en claro dentro del centinela (INV-14 / SEC-3).
 *
 * Fail-closed: si la consulta falla, el alta se bloquea (SEC-1). La única
 * salvedad es la ausencia de cliente Prisma (entorno sin BD), que se declara
 * explícitamente como `checked:false` y traza en consola.
 */

/**
 * Estado tipado de un perfil vigilado por el centinela. Cierra el hueco de
 * inferir la expulsión del PREFIJO del slug: un slug nuevo rompía la regla en
 * silencio y un slug con prefijo reservado casual marcaba inocentes. El nivel
 * se decide por la COLUMNA `status`, que es dato, no texto decorativo.
 */
export type SentinelProfileStatus = 'ACTIVE' | 'SUSPENDED' | 'BLOCKED';

/**
 * Cliente Prisma mínimo requerido por el centinela.
 *
 * Cubre las TRES tablas donde puede vivir un infractor, no solo dos:
 *   · `providerProfile`   — proveedor del directorio.
 *   · `affiliateProfile`  — afiliado/prescriptor.
 *   · `vendorProfile`     — proveedor del CRM (modelo Prisma `VendorProfile`,
 *     delegate en camelCase `vendorProfile`; ver `prisma/schema.prisma:687`).
 *
 * Antes de T4 un `VendorProfile` con `status: "BANNED"` podía volver a
 * registrarse: el centinela no miraba esa tabla.
 */
export type SentinelPrisma = Pick<
  PrismaClient,
  'providerProfile' | 'affiliateProfile' | 'vendorProfile'
>;

/** Dictamen del centinela sobre un alta/registro. */
export interface SentinelVerdict {
  readonly checked: boolean;
  readonly isBlocked: boolean;
  readonly penaltyRequired: boolean;
  readonly level: InfractionLevel | null;
  readonly reason: string | null;
  readonly message: string | null;
  readonly penaltyAmountEur: number;
  readonly requiresHumanReview: boolean;
}

const CLEAR_VERDICT: SentinelVerdict = {
  checked: true,
  isBlocked: false,
  penaltyRequired: false,
  level: null,
  reason: null,
  message: null,
  penaltyAmountEur: DEPOSITO_STRIPE_EUR,
  requiresHumanReview: false,
};

function hashIdentity(raw?: string | null): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.length < 3) return null;
  return createHash('sha256').update(trimmed.toLowerCase()).digest('hex');
}

function projectHash(hash: string | null): Record<string, unknown> | null {
  return hash ? { phoneHash: hash } : null;
}

/**
 * Evalúa el alta contra la libreta real de infractores.
 * `phone`/`email` son los datos en claro del formulario; jamás se persisten.
 */
export async function screenSovereignRegistration(
  input: { readonly phone?: string | null; readonly email?: string | null },
  client?: SentinelPrisma,
): Promise<SentinelVerdict> {
  const phoneHash = hashIdentity(input.phone);
  const emailHash = hashIdentity(input.email);
  /**
   * Candidatos de email para la consulta sobre `VendorProfile.user`. Se usa el
   * valor normalizado (trim + minúsculas), que es como se persiste en `User`.
   */
  const emailCandidates: string[] =
    typeof input.email === 'string' && input.email.trim().length >= 3
      ? [input.email.trim().toLowerCase()]
      : [];

  if (!phoneHash && !emailHash) return CLEAR_VERDICT;

  const db: SentinelPrisma | null =
    client ??
    ((defaultPrisma as PrismaClient | undefined) as SentinelPrisma | undefined) ??
    null;

  if (!db) {
    console.warn(
      `SOVEREIGN_SENTINEL_MODE=SIN_CLIENTE checks=${Number(Boolean(phoneHash)) + Number(Boolean(emailHash))}`,
    );
    return { ...CLEAR_VERDICT, checked: false };
  }

  try {
    const identityFilters = [
      projectHash(phoneHash),
      projectHash(emailHash),
    ].filter((f): f is Record<string, unknown> => f !== null);

    const [providers, affiliates, vendors] = await Promise.all([
      db.providerProfile.findMany({
        where: { OR: identityFilters },
        select: { slug: true, status: true },
        take: 5,
      }),
      db.affiliateProfile.findMany({
        where: { OR: identityFilters },
        select: { affiliateCode: true, kycStatus: true, isActive: true },
        take: 5,
      }),
      // `VendorProfile` no guarda teléfono/email en claro: la identidad se
      // resuelve por el `User` del CRM. Se consulta con `select` quirúrgico
      // (INV-20) y sólo el estado, que es lo que decide el dictamen.
      db.vendorProfile.findMany({
        where: { user: { OR: [{ email: { in: emailCandidates } }] } },
        select: { id: true, status: true },
        take: 5,
      }),
    ]);

    // 1. Proveedor del directorio. `BLOCKED`/`SUSPENDED` ⇒ bloqueo; el nivel se
    //    decide por la COLUMNA `status`, no por un prefijo del slug.
    const sanctionedProvider = providers.find(
      (p) => p.status === 'SUSPENDED' || p.status === 'BLOCKED',
    );
    if (sanctionedProvider) {
      const isBlocked: boolean = sanctionedProvider.status === 'BLOCKED';
      return {
        checked: true,
        isBlocked: true,
        penaltyRequired: !isBlocked,
        level: isBlocked ? 'PERMANENT_EXPULSION' : 'PENALTY_PENDING_100',
        reason: `providerProfile.status=${sanctionedProvider.status}`,
        message: isBlocked
          ? 'Acceso denegado de forma definitiva por expulsión firme del Pacto de Lealtad EAR OS. Canalización a la Centralita +34 693 693 048.'
          : 'Perfil suspendido por incumplimiento del Pacto de Lealtad EAR OS. Canalización obligatoria a la Centralita +34 693 693 048.',
        penaltyAmountEur: DEPOSITO_STRIPE_EUR,
        requiresHumanReview: true,
      };
    }

    // 2. Proveedor del CRM: `BANNED`/`BLOCKED` ⇒ bloqueo permanente.
    const bannedVendor = vendors.find((v) => v.status === 'BANNED' || v.status === 'BLOCKED');
    if (bannedVendor) {
      return {
        checked: true,
        isBlocked: true,
        penaltyRequired: false,
        level: 'PERMANENT_EXPULSION',
        reason: `VendorProfile.status=${bannedVendor.status}`,
        message:
          'Alta denegada: proveedor del CRM previamente bloqueado. Escalado humano obligatorio (HITL 5%).',
        penaltyAmountEur: DEPOSITO_STRIPE_EUR,
        requiresHumanReview: true,
      };
    }

    // 3. Afiliado desactivado ⇒ expulsión.
    const inactiveAffiliate = affiliates.find((a) => a.isActive === false);
    if (inactiveAffiliate) {
      return {
        checked: true,
        isBlocked: true,
        penaltyRequired: false,
        level: 'PERMANENT_EXPULSION',
        reason: 'AffiliateProfile.isActive=false',
        message:
          'Alta denegada: afiliado previamente desactivado por incumplimiento. Escalado humano obligatorio (HITL 5%).',
        penaltyAmountEur: DEPOSITO_STRIPE_EUR,
        requiresHumanReview: true,
      };
    }

    return CLEAR_VERDICT;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`SOVEREIGN_SENTINEL_FAIL_CLOSED ${message.slice(0, 160)}`);
    return {
      checked: true,
      isBlocked: true,
      penaltyRequired: false,
      level: null,
      reason: 'SENTINEL_DB_UNAVAILABLE',
      message:
        'Verificación anti-fraude no disponible (base de datos inaccesible). Alta bloqueada por defecto; reintente o llame a la Centralita +34 693 693 048.',
      penaltyAmountEur: DEPOSITO_STRIPE_EUR,
      requiresHumanReview: true,
    };
  }
}

