/**
 * ════════════════════════════════════════════════════════════════════════════
 * EAR OS · PBT · IDEMPOTENCIA, CONTACT-GATE E IBAN (F-22 / P-12) · PBT-5..PBT-7
 * ════════════════════════════════════════════════════════════════════════════
 *   PBT-5  Idempotencia de `stripeSessionId`: N escrituras ⇒ 1 fila.
 *   PBT-6  `CENTRALITA_EAR_OS` enmascarada en `DIRECTORY_UNCLAIMED`.
 *   PBT-7  Validación / mutación IBAN MOD-97 (ISO 13616).
 *
 * El ledger de idempotencia (PBT-5) es un doble en memoria con la MISMA clave de
 * unicidad que `SmartLock.stripeSessionId` / `B2bBookingOrder.stripeSessionId`
 * (`@unique` en `prisma/schema.prisma`). Modela la restricción del motor, de
 * modo que la propiedad se puede demostrar sin una base de datos viva.
 * ════════════════════════════════════════════════════════════════════════════
 */

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';
import { gatedPhoneNumber, maskPhoneForDisplay, resolveContactAccess } from '@/lib/providers/contact-gate';
import { validateIbanIso13616 } from '@/lib/providers/trojan-horse-schema';

import { PBT_MIN_CASES, PBT_RUNS, PBT_TIMEOUT_MS, recordPbtCases } from './pbt-contract';

const SEED = 2_026_121_112;

/**
 * Envoltorio único de `fc.assert` que deja constancia del VOLUMEN ejecutado.
 * El arnés (`npm run pbt:invariants`) lee la línea `[PBT_VOLUME]` del log: sin
 * esa cifra medida, «≥ 10 000 casos» sería una promesa en un comentario.
 *
 * `recordPbtCases` escribe además el registro en memoria del proceso, que es el
 * canal canónico declarado por `pbt-contract.ts` (el log es la evidencia
 * legible). Los dos se emiten: un gate que sólo confía en el log se puede
 * romper cambiando el reporter.
 */
function assertWithVolume<V>(
  arbitrary: fc.Arbitrary<V>,
  id: string,
  seed: number,
  predicate: (value: V) => void,
): void {
  let cases: number = PBT_RUNS;
  fc.assert(
    fc.property(arbitrary, predicate),
    {
      numRuns: PBT_RUNS,
      seed,
      verbose: fc.VerbosityLevel.Verbose,
      // `fast-check` informa de los casos ejecutados al terminar (o al fallar).
      reporter: (out) => {
        if (typeof out?.numRuns === 'number') cases = out.numRuns;
      },
      // Un gate que se cuelga es un gate que no existe.
      timeout: PBT_TIMEOUT_MS,
    } as Parameters<typeof fc.assert>[1],
  );
  recordPbtCases(id, cases);
  console.log(`[PBT_VOLUME] ${id}=${cases}`);
  if (cases < PBT_MIN_CASES) {
    throw new Error(`PBT_VOLUME_BREACH: ${id} ejecutó ${cases} < ${PBT_MIN_CASES} casos.`);
  }
}

/* ──────────────────────────────────────────────────────────────────────────── */
/* Generadores                                                                 */
/* ──────────────────────────────────────────────────────────────────────────── */

/** IBAN español VÁLIDO generado por fuerza bruta de los 2 dígitos de control. */
function buildSpanishIban(bban20: string): string {
  const rearranged = `${bban20}ES00`;
  let numeric = '';
  for (const ch of rearranged) {
    const code = ch.charCodeAt(0);
    numeric += code >= 65 && code <= 90 ? String(code - 55) : ch;
  }
  // MOD-97 con BigInt: el número tiene ~50 dígitos, fuera del rango seguro de JS.
  let remainder = 0n;
  for (const digit of numeric) remainder = (remainder * 10n + BigInt(digit)) % 97n;
  const check = 98n - remainder;
  return `ES${String(check).padStart(2, '0')}${bban20}`;
}

const spanishIbanArb = fc
  .array(fc.integer({ min: 0, max: 9 }), { minLength: 20, maxLength: 20 })
  .map((digits) => buildSpanishIban(digits.join('')));

/** Sesión Stripe canónica: `cs_test_` / `cs_live_` + 24..40 hex. */
const stripeSessionArb = fc
  .tuple(
    fc.constantFrom('cs_test_', 'cs_live_'),
    fc.array(fc.constantFrom(...'abcdef0123456789'.split('')), { minLength: 24, maxLength: 40 }),
  )
  .map(([prefix, body]) => `${prefix}${body.join('')}`);

/** Teléfono plausible (E.164 español con ruido de formato). */
const phoneArb = fc
  .tuple(
    fc.constantFrom('+34', '0034', '+34 ', '34'),
    fc.array(fc.integer({ min: 0, max: 9 }), { minLength: 9, maxLength: 9 }),
  )
  .map(([prefix, digits]) => `${prefix}${digits.join('')}`);

/* ──────────────────────────────────────────────────────────────────────────── */
/* PBT-5 · Idempotencia de stripeSessionId  (INV-08)                          */
/* ──────────────────────────────────────────────────────────────────────────── */

/** Tabla con la restricción `@unique` del motor: 1 fila por sesión Stripe. */
class UniqueSessionLedger {
  private readonly rows = new Map<string, { sessionId: string; amountCents: number }>();

  /** `INSERT … ON CONFLICT DO NOTHING`: devuelve true si insertó fila nueva. */
  public insert(sessionId: string, amountCents: number): boolean {
    if (this.rows.has(sessionId)) return false;
    this.rows.set(sessionId, { sessionId, amountCents });
    return true;
  }

  public get size(): number {
    return this.rows.size;
  }

  public rowsFor(sessionId: string): readonly { sessionId: string; amountCents: number }[] {
    const row = this.rows.get(sessionId);
    return row === undefined ? [] : [row];
  }
}

describe('PBT-5 · Idempotencia de stripeSessionId', () => {
  it(
    '∀ sesión y ∀ N ∈ [1,50] reintentos: exactamente 1 fila',
    () => {
      assertWithVolume(
        fc.tuple(stripeSessionArb, fc.integer({ min: 1, max: 50 })),
        'PBT-5a',
        SEED,
        ([sessionId, retries]) => {
          const ledger = new UniqueSessionLedger();
          let inserted = 0;
          for (let i = 0; i < retries; i += 1) {
            if (ledger.insert(sessionId, 10_000)) inserted += 1;
          }
          expect(inserted).toBe(1);
          expect(ledger.size).toBe(1);
          expect(ledger.rowsFor(sessionId)).toHaveLength(1);
        },
      );
    },
    PBT_TIMEOUT_MS,
  );

  it(
    '∀ conjunto de sesiones distintas: filas === sesiones únicas (nunca más)',
    () => {
      assertWithVolume(
        fc.array(stripeSessionArb, { minLength: 1, maxLength: 60 }),
        'PBT-5b',
        SEED,
        (sessions) => {
          const ledger = new UniqueSessionLedger();
          for (const session of sessions) ledger.insert(session, 10_000);
          const unique = new Set(sessions);
          expect(ledger.size).toBe(unique.size);
        },
      );
    },
    PBT_TIMEOUT_MS,
  );
});

/* ──────────────────────────────────────────────────────────────────────────── */
/* PBT-6 · CENTRALITA_EAR_OS enmascarada en DIRECTORY_UNCLAIMED  (INV-12)      */
/* ──────────────────────────────────────────────────────────────────────────── */

describe('PBT-6 · Contact-Gate: ningún teléfono ajeno se filtra', () => {
  it(
    '∀ teléfono, sin pago: gatedPhoneNumber === null (jamás el número real)',
    () => {
      assertWithVolume(
        phoneArb,
        'PBT-6a',
        SEED,
        (phone) => {
          const access = resolveContactAccess({ tier: 'DIRECTORY_UNCLAIMED' });
          expect(access.canRevealPhone).toBe(false);
          expect(gatedPhoneNumber(phone, access)).toBeNull();
          expect(access.unlockCta).toBe('unlock-1eur');
        },
      );
    },
    PBT_TIMEOUT_MS,
  );

  it(
    '∀ teléfono: la máscara NUNCA contiene el número completo ni 6 dígitos seguidos',
    () => {
      assertWithVolume(
        phoneArb,
        'PBT-6b',
        SEED,
        (phone) => {
          const masked = maskPhoneForDisplay(phone);
          const digitsOfPhone = phone.replace(/\D/g, '');
          const digitsOfMask = masked.replace(/\D/g, '');
          // Se conserva como mínimo el prefijo (+34) y 3 dígitos del señuelo.
          expect(digitsOfMask.length).toBeLessThan(digitsOfPhone.length);
          // El número completo no puede aparecer en la máscara.
          expect(masked.includes(digitsOfPhone)).toBe(false);
          // La máscara no deja ver 6 o más dígitos consecutivos.
          expect(/\d{6,}/.test(digitsOfMask)).toBe(false);
        },
      );
    },
    PBT_TIMEOUT_MS,
  );

  it(
    'PBT-6c · La Centralita soberana es el ÚNICO número publicado en fichas no reclamadas',
    () => {
      assertWithVolume(
        phoneArb,
        'PBT-6c',
        SEED,
        (phone) => {
          const access = resolveContactAccess({ tier: 'DIRECTORY_UNCLAIMED', paidUnlock: false });
          const published = gatedPhoneNumber(phone, access) ?? CENTRALITA_EAR_OS;
          expect(published).toBe(CENTRALITA_EAR_OS);
          expect(published).toMatch(/^\+34 693 693 048$/);
        },
      );
    },
    PBT_TIMEOUT_MS,
  );

  it(
    'PBT-6d · BLACKLISTED ⇒ veto total: ni teléfono ni WhatsApp, bajo cualquier pago',
    () => {
      assertWithVolume(
        fc.tuple(phoneArb, fc.boolean()),
        'PBT-6d',
        SEED,
        ([phone, paid]) => {
          const access = resolveContactAccess({ tier: 'BLACKLISTED', paidUnlock: paid });
          expect(access.canRevealPhone).toBe(false);
          expect(access.canRevealWhatsapp).toBe(false);
          expect(gatedPhoneNumber(phone, access)).toBeNull();
        },
      );
    },
    PBT_TIMEOUT_MS,
  );
});


/* ──────────────────────────────────────────────────────────────────────────── */
/* PBT-7 · IBAN MOD-97 (ISO 13616)                                            */
/* ──────────────────────────────────────────────────────────────────────────── */

describe('PBT-7 · IBAN MOD-97 validación y mutación', () => {
  it(
    '∀ IBAN español con dígitos de control válidos ⇒ aceptado (con ruido de formato)',
    () => {
      assertWithVolume(
        spanishIbanArb,
        'PBT-7a',
        SEED,
        (iban) => {
          expect(validateIbanIso13616(iban)).toBe(true);
          // Tolerancia de formato: espacios y minúsculas no cambian el veredicto.
          expect(validateIbanIso13616(iban.replace(/(.{4})/g, '$1 ').trim())).toBe(true);
          expect(validateIbanIso13616(iban.toLowerCase())).toBe(true);
        },
      );
    },
    PBT_TIMEOUT_MS,
  );

  it(
    '∀ mutación de UN dígito del BBAN ⇒ RECHAZADO',
    () => {
      assertWithVolume(
        fc.tuple(spanishIbanArb, fc.integer({ min: 4, max: 23 }), fc.integer({ min: 0, max: 9 })),
        'PBT-7b',
        SEED,
        ([iban, position, digit]) => {
          const original = iban[position];
          const replacement = String((Number(original) + 1 + digit) % 10);
          if (replacement === original) {
            // Mutación idéntica: el IBAN no cambió, no hay nada que rechazar.
            expect(validateIbanIso13616(iban)).toBe(true);
            return;
          }
          const mutated = `${iban.slice(0, position)}${replacement}${iban.slice(position + 1)}`;
          expect(mutated).not.toBe(iban);
          expect(validateIbanIso13616(mutated)).toBe(false);
        },
      );
    },
    PBT_TIMEOUT_MS,
  );

  it(
    '∀ BBAN con dígitos de control ERRÓNEOS ⇒ RECHAZADO',
    () => {
      assertWithVolume(
        // Por qué NO se hace `chain`/`map` sobre la alternativa concreta: el
        // `map` de fast-check exige que el generador resultante sea estable y,
        // si el mapeo es sensible al valor, fast-check descarta el caso por
        // «mapper returning skewed values» y el volumen se desploma
        // (`PBT-7c=42 < 10000`, medido). Aquí se genera el BBAN y un OFFSET
        // entero, y la sustitución determinista del dígito de control se hace
        // DENTRO del predicado: 0 descartes, 0 `fc.pre`, 10.000 casos reales.
        fc.tuple(
          fc.array(fc.integer({ min: 0, max: 9 }), { minLength: 20, maxLength: 20 }),
          fc.integer({ min: 1, max: 96 }),
        ),
        'PBT-7c',
        SEED,
        ([digits, offset]) => {
          const bban = digits.join('');
          const goodCheck = Number(buildSpanishIban(bban).slice(2, 4));
          expect(goodCheck).toBeGreaterThanOrEqual(2);
          expect(goodCheck).toBeLessThanOrEqual(98);

          // Sustitución determinista y biyectiva del control válido:
          // se cicla sobre los 97 valores 2..98 con un desplazamiento 1..96,
          // que nunca es múltiplo de 97, de modo que ∀ goodCheck ∈ [2, 98] se
          // obtiene un valor ∈ [2, 98] y SIEMPRE distinto de `goodCheck`.
          // Cero descartes, cero `fc.pre`.
          const wrongCheck = 2 + (((goodCheck - 2 + offset) % 97));
          expect(wrongCheck).not.toBe(goodCheck);
          expect(wrongCheck).toBeGreaterThanOrEqual(0);
          expect(wrongCheck).toBeLessThanOrEqual(98);

          const broken = `ES${String(wrongCheck).padStart(2, '0')}${bban}`;
          expect(broken).not.toBe(`ES${String(goodCheck).padStart(2, '0')}${bban}`);
          // Control válido aceptado y control mutado rechazado: prueba de
          // discriminación del MOD-97, no un rechazo por otra causa.
          expect(validateIbanIso13616(`ES${String(goodCheck).padStart(2, '0')}${bban}`)).toBe(true);
          expect(validateIbanIso13616(broken)).toBe(false);
        },
      );
    },
    PBT_TIMEOUT_MS,
  );

  it(
    '∀ entrada basura (longitud/alfabeto inválidos) ⇒ RECHAZADO, nunca excepción',
    () => {
      const garbageArb = fc.oneof(
        fc.string({ minLength: 0, maxLength: 40 }),
        fc
          .array(fc.constantFrom(...'ES0123456789 XYZ-'.split('')), { minLength: 0, maxLength: 40 })
          .map((chars) => chars.join('')),
      );
      assertWithVolume(
        garbageArb,
        'PBT-7d',
        SEED,
        (input) => {
          const normalized = input.trim().replace(/[-\s]/g, '').toUpperCase();
          const structural = /^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$/.test(normalized);
          const result = validateIbanIso13616(input);
          expect(typeof result).toBe('boolean');
          if (!structural) expect(result).toBe(false);
        },
      );
    },
    PBT_TIMEOUT_MS,
  );
});

