/**
 * ════════════════════════════════════════════════════════════════════════════
 * EAR OS · PBT · INVARIANTES DE DINERO (F-22 / P-12) · PBT-1..PBT-4
 * ════════════════════════════════════════════════════════════════════════════
 * Cada propiedad se ejecuta con `PBT_RUNS` (≥ 10 000) casos generados por
 * fast-check. Las propiedades NO son ejemplos: son afirmaciones sobre TODO el
 * dominio (`∀ totalCents ≥ 0`, `∀ importe`, ...).
 *
 *   PBT-1  Split exacto en céntimos: artista + earOs + vimume === total.
 *   PBT-2  Techo B2G: se RECHAZA, jamás se recorta (`Math.min` prohibido).
 *   PBT-3  IVA: `Math.round` sobre céntimos, nunca `base * 0.21` flotante.
 *   PBT-4  `assertCents` rechaza negativos, decimales y NaN.
 * ════════════════════════════════════════════════════════════════════════════
 */

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { SAFE_LCSP_CEILING_EUR, SPLIT_SOBERANO, VAT_RATE } from '@/lib/constants/ear-os-ssot';
import {
  DSAR_LEGAL_BUDGET_DAYS,
  DSAR_REQUEST_TYPES,
  ConsentContractError,
  assertConsentRecord,
  buildDsarRequest,
  isConsentActive,
  isDsarOverdue,
  resolveConsentIdempotencyKey,
  resolveDsarDueAt,
} from '@/lib/ssot-v15/02-contracts/consent.contract';
import {
  MoneyContractError,
  assertCents,
  breakdownWithVat,
  centsToEur,
  guardB2gCeiling,
  splitSovereignCents,
  vatCentsFromBase,
} from '@/lib/ssot-v15/02-contracts/money.contract';

import { PBT_MIN_CASES, PBT_RUNS, PBT_TIMEOUT_MS, recordPbtCases } from './pbt-contract';

/**
 * Envoltorio único de `fc.assert` que deja constancia del VOLUMEN ejecutado.
 * El runner (`npm run pbt:invariants`) recalcula el denominador real a partir de
 * este registro: un `numRuns` bajado para «pasar» el gate es detectable.
 */
function assertWithVolume(property: fc.IProperty<unknown>, id: string, seed: number): void {
  let cases: number = PBT_RUNS;
  fc.assert(property, {
    numRuns: PBT_RUNS,
    seed,
    verbose: fc.VerbosityLevel.Verbose,
    // `fast-check` informa de los casos ejecutados al terminar (o al fallar).
    reporter: (out) => {
      if (typeof out?.numRuns === 'number') cases = out.numRuns;
    },
    // Un gate que se cuelga es un gate que no existe.
    timeout: PBT_TIMEOUT_MS,
  } as Parameters<typeof fc.assert>[1]);
  recordPbtCases(id, cases);
  // El arnés (`npm run pbt:invariants`) lee esta línea del log: es la prueba
  // medible de que la propiedad se ejecutó con ≥ 10 000 casos.
  console.log(`[PBT_VOLUME] ${id}=${cases}`);
  if (cases < PBT_MIN_CASES) {
    throw new Error(`PBT_VOLUME_BREACH: ${id} ejecutó ${cases} < ${PBT_MIN_CASES} casos.`);
  }
}

/** Semilla fija: un fallo es REPRODUCIBLE (fast-check imprime la ruta). */
const SEED = 2_026_121_111;
/** Semilla de las propiedades RGPD/DSAR (dominio distinto, misma garantía). */
const SEED_RGPD = 2_026_121_113;
const SPLIT = {
  artista: SPLIT_SOBERANO.artista,
  earOs: SPLIT_SOBERANO.earOs,
  vimume: SPLIT_SOBERANO.vimume,
};

/** Céntimos válidos: 0 .. 10 000 000 (0,00 € a 100 000,00 €). */
export const centsArb = fc.integer({ min: 0, max: 10_000_000 });

/* ──────────────────────────────────────────────────────────────────────────── */
/* PBT-1 · Split exacto en céntimos                                            */
/* ──────────────────────────────────────────────────────────────────────────── */

describe('PBT-1 · Split Soberano 80/10/10 exacto en céntimos', () => {
  it(
    '∀ total ≥ 0: artista + earOs + vimume === total (cero deriva)',
    () => {
      assertWithVolume(
        fc.property(centsArb, (total) => {
          const split = splitSovereignCents(total, SPLIT);
          expect(split.artistaCents + split.earOsCents + split.vimumeCents).toBe(total);
          expect(split.artistaCents).toBeGreaterThanOrEqual(0);
          expect(split.earOsCents).toBeGreaterThanOrEqual(0);
          // El último beneficiario absorbe el residuo: nunca negativo.
          expect(split.vimumeCents).toBeGreaterThanOrEqual(0);
          expect(split.totalCents).toBe(total);
        }),
        'PBT-1a',
        SEED,
      );
    },
    PBT_TIMEOUT_MS,
  );

  it(
    '∀ total ≥ 0: cada parte respeta su porcentaje al céntimo (tolerancia < 1)',
    () => {
      assertWithVolume(
        fc.property(centsArb, (total) => {
          const split = splitSovereignCents(total, SPLIT);
          expect(Math.abs(split.artistaCents - total * SPLIT.artista)).toBeLessThan(1);
          expect(Math.abs(split.earOsCents - total * SPLIT.earOs)).toBeLessThan(1);
        }),
        'PBT-1b',
        SEED,
      );
    },
    PBT_TIMEOUT_MS,
  );
});

/* ──────────────────────────────────────────────────────────────────────────── */
/* PBT-2 · Techo B2G: rechazo, nunca recorte silencioso                        */
/* ──────────────────────────────────────────────────────────────────────────── */

describe('PBT-2 · Techo B2G (Art. 118 LCSP) rechaza sin recortar', () => {
  it(
    '∀ importe: si excede el techo, ok=false y requestedCents INTACTO (jamás Math.min)',
    () => {
      assertWithVolume(
        fc.property(fc.integer({ min: 0, max: 1_500_000 }), (cents) => {
          const requestedEur = cents / 100;
          const verdict = guardB2gCeiling(requestedEur, SAFE_LCSP_CEILING_EUR);
          const ceilingCents = Math.round(SAFE_LCSP_CEILING_EUR * 100);

          if (cents > ceilingCents) {
            expect(verdict.ok).toBe(false);
            if (verdict.ok) return;
            expect(verdict.code).toBe('B2G_CEILING_BREACH');
            // La prueba del recorte: el solicitado NO se ha tocado.
            expect(verdict.requestedCents).toBe(cents);
            expect(verdict.ceilingCents).toBe(ceilingCents);
            expect(verdict.excessCents).toBe(cents - ceilingCents);
          } else {
            expect(verdict.ok).toBe(true);
            if (!verdict.ok) return;
            expect(verdict.amountCents).toBe(cents);
          }
        }),
        'PBT-2',
        SEED,
      );
    },
    PBT_TIMEOUT_MS,
  );
});


/* ──────────────────────────────────────────────────────────────────────────── */
/* PBT-3 · IVA en céntimos enteros                                             */
/* ──────────────────────────────────────────────────────────────────────────── */

describe('PBT-3 · IVA calculado sobre céntimos enteros', () => {
  it(
    '∀ base: el IVA es entero, no negativo y el total cuadra (base + IVA)',
    () => {
      assertWithVolume(
        fc.property(centsArb, (base) => {
          const vat = vatCentsFromBase(base, VAT_RATE);
          expect(Number.isInteger(vat)).toBe(true);
          expect(vat).toBeGreaterThanOrEqual(0);
          // Nunca se calcula con `base * 0.21` en flotante: debe coincidir con round.
          expect(vat).toBe(Math.round(base * VAT_RATE));

          const breakdown = breakdownWithVat(base, VAT_RATE);
          expect(breakdown.baseCents).toBe(base);
          expect(breakdown.vatCents).toBe(vat);
          expect(breakdown.totalCents).toBe(base + vat);
        }),
        'PBT-3',
        SEED,
      );
    },
    PBT_TIMEOUT_MS,
  );
});

/* ──────────────────────────────────────────────────────────────────────────── */
/* PBT-4 · assertCents rechaza negativos, decimales y NaN                      */
/* ──────────────────────────────────────────────────────────────────────────── */

describe('PBT-4 · assertCents rechaza lo que no es un entero de céntimos', () => {
  it(
    '∀ valor inválido ⇒ MoneyContractError (MONEY_INVALID_CENTS)',
    () => {
      const invalidArb = fc.oneof(
        fc.integer({ min: -10_000_000, max: -1 }),
        fc.double({ min: -1e6, max: 1e6, noNaN: false }).filter((n) => !Number.isInteger(n)),
        fc.constantFrom(Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY),
      );
      assertWithVolume(
        fc.property(invalidArb, (value) => {
          let thrown: unknown = null;
          try {
            assertCents(value);
          } catch (error: unknown) {
            thrown = error;
          }
          expect(thrown).toBeInstanceOf(MoneyContractError);
          expect((thrown as MoneyContractError).code).toBe('MONEY_INVALID_CENTS');
        }),
        'PBT-4a',
        SEED,
      );
    },
    PBT_TIMEOUT_MS,
  );

  it(
    '∀ céntimos válido: centsToEur(v) * 100 === v (ida y vuelta exacta)',
    () => {
      assertWithVolume(
        fc.property(centsArb, (cents) => {
          expect(Math.round(centsToEur(cents) * 100)).toBe(cents);
        }),
        'PBT-4b',
        SEED,
      );
    },
    PBT_TIMEOUT_MS,
  );
});

/* ──────────────────────────────────────────────────────────────────────────── */
/* PBT-8 · Consentimiento RGPD: idempotencia y retirada sin borrado            */
/* ──────────────────────────────────────────────────────────────────────────── */

describe('PBT-8 · Consentimiento RGPD (arts. 7 y 17)', () => {
  const subjectArb = fc
    .array(fc.constantFrom(...'abcdef0123456789'.split('')), { minLength: 8, maxLength: 24 })
    .map((chars) => `usr_${chars.join('')}`);
  const policyArb = fc.constantFrom('privacy', 'marketing', 'cookies_analytics');
  const versionArb = fc.constantFrom('2026-01-01', '2026-06-01', '2026-12-01');
  const channelArb = fc.constantFrom('web_form', 'api', 'whatsapp', 'phone', 'paper');
  const instantArb = fc.integer({ min: 0, max: 4_102_444_800_000 }).map((ms) => new Date(ms).toISOString());

  it(
    'PBT-8a · ∀ N clics «acepto» sobre la misma versión ⇒ 1 sola clave de idempotencia',
    () => {
      assertWithVolume(
        fc.property(
          fc.tuple(subjectArb, policyArb, versionArb, fc.integer({ min: 1, max: 100 })),
          ([subjectRef, policyId, policyVersion, clicks]) => {
            const keys = new Set<string>();
            for (let index = 0; index < clicks; index += 1) {
              keys.add(resolveConsentIdempotencyKey({ subjectRef, policyId, policyVersion }));
            }
            expect(keys.size).toBe(1);
          },
        ),
        'PBT-8a',
        SEED_RGPD,
      );
    },
    PBT_TIMEOUT_MS,
  );

  it(
    'PBT-8b · ∀ concesión/retirada/consulta: activo ⇔ grantedAt ≤ t < withdrawnAt',
    () => {
      assertWithVolume(
        fc.property(
          fc.tuple(instantArb, instantArb, instantArb, channelArb),
          ([grantedAt, withdrawnAt, at, channel]) => {
            const record = {
              subjectRef: 'usr_property',
              subjectType: 'AFFILIATE' as const,
              policyId: 'privacy' as const,
              policyVersion: '2026-12-01',
              policySha256: 'a'.repeat(64),
              channel,
              grantedAt,
              withdrawnAt: Date.parse(withdrawnAt) < Date.parse(grantedAt) ? undefined : withdrawnAt,
              lawfulBasis: 'CONSENT' as const,
            };
            const parsed = assertConsentRecord(record);
            const g = Date.parse(parsed.grantedAt);
            const t = Date.parse(at);
            const w = parsed.withdrawnAt === undefined ? null : Date.parse(parsed.withdrawnAt);

            expect(isConsentActive(parsed, at)).toBe(t >= g && (w === null || t < w));
            // RGPD-2: retirar JAMÁS borra la prueba de la concesión.
            expect(parsed.grantedAt).toBe(grantedAt);
            if (w !== null) expect(isConsentActive(parsed, new Date(w).toISOString())).toBe(false);
          },
        ),
        'PBT-8b',
        SEED_RGPD,
      );
    },
    PBT_TIMEOUT_MS,
  );

  it(
    'PBT-8c · ∀ retirada anterior a la concesión ⇒ ConsentContractError (timeline incoherente)',
    () => {
      assertWithVolume(
        fc.property(
          fc.integer({ min: 0, max: 4_102_444_800_000 }),
          fc.integer({ min: 1, max: 1_000_000 }),
          (grantedMs, gap) => {
            const grantedAt = new Date(grantedMs).toISOString();
            const withdrawnAt = new Date(grantedMs - gap).toISOString();
            let thrown: unknown = null;
            try {
              assertConsentRecord({
                subjectRef: 'usr_property',
                subjectType: 'PROVIDER',
                policyId: 'marketing',
                policyVersion: '2026-12-01',
                policySha256: 'b'.repeat(64),
                channel: 'api',
                grantedAt,
                withdrawnAt,
              });
            } catch (error: unknown) {
              thrown = error;
            }
            expect(thrown).toBeInstanceOf(ConsentContractError);
            expect((thrown as ConsentContractError).code).toBe('CONSENT_TIMELINE_INCOHERENT');
          },
        ),
        'PBT-8c',
        SEED_RGPD,
      );
    },
    PBT_TIMEOUT_MS,
  );
});

/* ──────────────────────────────────────────────────────────────────────────── */
/* PBT-9 · DSAR: plazo legal calculado y cierre por resolución                 */
/* ──────────────────────────────────────────────────────────────────────────── */

describe('PBT-9 · DSAR RGPD: plazo de 30 días y cierre por resolución', () => {
  const receivedArb = fc
    .integer({ min: 0, max: 4_102_444_800_000 })
    .map((ms) => new Date(ms).toISOString());
  const typeArb = fc.constantFrom(...DSAR_REQUEST_TYPES);
  const statusArb = fc.constantFrom('RECEIVED', 'IDENTITY_PENDING', 'IN_PROGRESS', 'RESOLVED', 'REJECTED');
  const DAY_MS = 86_400_000;

  it(
    'PBT-9a · ∀ recepción: dueAt − receivedAt === 30 días exactos (determinista)',
    () => {
      assertWithVolume(
        fc.property(receivedArb, (receivedAt) => {
          const dueAt = resolveDsarDueAt(receivedAt);
          expect(Date.parse(dueAt) - Date.parse(receivedAt)).toBe(DSAR_LEGAL_BUDGET_DAYS * DAY_MS);
          expect(Date.parse(dueAt)).toBeGreaterThan(Date.parse(receivedAt));
          // Determinista: dos llamadas, mismo sello.
          expect(resolveDsarDueAt(receivedAt)).toBe(dueAt);
          // El constructor completo no admite un DSAR sin plazo (RGPD-3).
          const built = buildDsarRequest({
            subjectRef: 'usr_property',
            requestType: 'ACCESS',
            channel: 'email',
            receivedAt,
          });
          expect(built.dueAt).toBe(dueAt);
        }),
        'PBT-9a',
        SEED_RGPD,
      );
    },
    PBT_TIMEOUT_MS,
  );

  it(
    'PBT-9b · ∀ estado/instante: vencido ⇔ abierto y t > dueAt (resuelto nunca vence)',
    () => {
      assertWithVolume(
        fc.property(
          fc.tuple(receivedArb, typeArb, statusArb, fc.integer({ min: -40, max: 40 })),
          ([receivedAt, requestType, status, deltaDays]) => {
            const dueAt = resolveDsarDueAt(receivedAt);
            const at = new Date(Date.parse(dueAt) + deltaDays * DAY_MS).toISOString();
            const overdue = isDsarOverdue({ status, dueAt }, at);
            const open = status !== 'RESOLVED' && status !== 'REJECTED';
            expect(overdue).toBe(open && Date.parse(at) > Date.parse(dueAt));
            // El derecho ejercido no altera el plazo: art. 12.3 es transversal.
            expect(resolveDsarDueAt(receivedAt)).toBe(dueAt);
            expect(DSAR_REQUEST_TYPES).toContain(requestType);
          },
        ),
        'PBT-9b',
        SEED_RGPD,
      );
    },
    PBT_TIMEOUT_MS,
  );
});
