import { z } from 'zod';
import type { PrismaClient } from '@prisma/client';

/**
 * RFC-005 · Bloque 8C.1 — Motor de Clawbacks, Reembolsos y Disputas (Nivel 5+ Doble Entrada).
 *
 * Garantías matemáticas y contables:
 *  - Todo cálculo en céntimos enteros (`Math.round`), cero floats IEEE-754 acumulados.
 *  - Sin truncado silencioso `Math.min` en validaciones de API (`EXCEEDS_COMMISSION_CENTS` HTTP 400).
 *  - Reembolsos parciales acumulados: delta = targetCumulative - alreadyClawedBack.
 *    La suma de todos los parciales cierra SIEMPRE al céntimo exacto con `commissionCents`.
 *  - Ciclo completo de disputas: `DISPUTE_HOLD` -> `DISPUTE_WON_REINSTATE` (reintegro) | `DISPUTE_LOST`.
 *  - Órdenes `PAID_LOCKED` jamás se reescriben: el delta incrementa `AffiliateProfile.clawbackBalanceCents`.
 *  - Idempotencia estricta por `stripeEventId` único en `affiliate_clawback_ledger`.
 */

export const CLAWBACK_ENTRY_TYPES = [
  'REFUND',
  'DISPUTE_HOLD',
  'DISPUTE_WON_REINSTATE',
  'DISPUTE_LOST',
  'MANUAL_REVERSAL',
] as const;

export type ClawbackEntryType = (typeof CLAWBACK_ENTRY_TYPES)[number];

export const ClawbackReasonEnum = z.enum(['REFUND', 'DISPUTE', 'MANUAL_REVERSAL']);
export type ClawbackReason = z.infer<typeof ClawbackReasonEnum>;

export const ClawbackEventInputSchema = z
  .object({
    schemaVersion: z.literal(1),
    stripeEventId: z.string().trim().min(5).max(160),
    orderRef: z.string().trim().min(3).max(160),
    refundedCents: z.number().int().positive(),
    totalOrderCents: z.number().int().positive(),
    reason: ClawbackReasonEnum,
    traceId: z.string().trim().min(8).max(128),
  })
  .strict();

export type ClawbackEventInput = z.infer<typeof ClawbackEventInputSchema>;

export interface ClawbackDeltaResult {
  readonly ok: boolean;
  readonly errorCode?: 'INVALID_AMOUNTS' | 'EXCEEDS_COMMISSION_CENTS';
  readonly targetCumulativeCents: number;
  readonly deltaCents: number;
  readonly fullyReversed: boolean;
}

/**
 * Calcula el delta incremental exacto en céntimos enteros para reembolsos totales
 * o múltiples reembolsos parciales secuenciales, evitando sobre-descuentos.
 */
export function computeIncrementalClawbackCents(params: {
  readonly commissionCents: number;
  readonly totalOrderCents: number;
  readonly cumulativeRefundedCents: number;
  readonly alreadyClawedBackCents: number;
}): ClawbackDeltaResult {
  const { commissionCents, totalOrderCents, cumulativeRefundedCents, alreadyClawedBackCents } = params;

  if (
    !Number.isInteger(commissionCents) ||
    commissionCents < 0 ||
    !Number.isInteger(totalOrderCents) ||
    totalOrderCents <= 0 ||
    !Number.isInteger(cumulativeRefundedCents) ||
    cumulativeRefundedCents < 0 ||
    !Number.isInteger(alreadyClawedBackCents) ||
    alreadyClawedBackCents < 0
  ) {
    return {
      ok: false,
      errorCode: 'INVALID_AMOUNTS',
      targetCumulativeCents: 0,
      deltaCents: 0,
      fullyReversed: false,
    };
  }

  if (cumulativeRefundedCents > totalOrderCents) {
    return {
      ok: false,
      errorCode: 'EXCEEDS_COMMISSION_CENTS',
      targetCumulativeCents: 0,
      deltaCents: 0,
      fullyReversed: false,
    };
  }

  const targetCumulativeCents = Math.round((commissionCents * cumulativeRefundedCents) / totalOrderCents);
  const deltaCents = targetCumulativeCents - alreadyClawedBackCents;

  if (alreadyClawedBackCents + Math.max(0, deltaCents) > commissionCents) {
    return {
      ok: false,
      errorCode: 'EXCEEDS_COMMISSION_CENTS',
      targetCumulativeCents,
      deltaCents: 0,
      fullyReversed: false,
    };
  }

  return {
    ok: true,
    targetCumulativeCents,
    deltaCents: Math.max(0, deltaCents),
    fullyReversed: targetCumulativeCents >= commissionCents,
  };
}

/**
 * Calcula el asiento compensatorio exacto cuando se gana una disputa (`DISPUTE_WON_REINSTATE`).
 * Devuelve un `deltaCents` negativo para compensar exactamente la retención previa.
 */
export function computeDisputeWonReinstateDelta(params: {
  readonly heldCents: number;
  readonly alreadyReinstatedCents: number;
}): number {
  const netHeld = Math.max(0, Math.round(params.heldCents) - Math.round(params.alreadyReinstatedCents));
  return netHeld > 0 ? -netHeld : 0;
}

/**
 * Calcula la comisión original sin inflar el valor cuando la orden ya está `PAID_LOCKED`:
 * en `PAID_LOCKED`, los clawbacks previos se aplicaron a `clawbackBalanceCents` del perfil
 * y NO se descontaron de `attribution.commissionCents`.
 */
export function resolveOriginalCommissionCents(params: {
  readonly status: string;
  readonly attributionCommissionCents: number;
  readonly alreadyClawedBackCents: number;
}): number {
  if (params.status === 'PAID_LOCKED') {
    return params.attributionCommissionCents;
  }
  return Math.max(
    params.attributionCommissionCents,
    params.attributionCommissionCents + params.alreadyClawedBackCents,
  );
}

/**
 * Bloquea cualquier payout/exportación si el afiliado tiene saldo deudor por clawbacks.
 */
export function isPayoutBlockedByClawback(clawbackBalanceCents: number): boolean {
  return Number.isFinite(clawbackBalanceCents) && clawbackBalanceCents > 0;
}

/**
 * Compensa deuda de clawback contra una nueva comisión aprobada (enteros exactos).
 */
export function netCommissionAgainstClawbackDebt(params: {
  readonly commissionCents: number;
  readonly clawbackBalanceCents: number;
}): { readonly payableCents: number; readonly remainingDebtCents: number; readonly offsetCents: number } {
  const comm = Math.max(0, Math.round(params.commissionCents));
  const debt = Math.max(0, Math.round(params.clawbackBalanceCents));
  const offsetCents = debt >= comm ? comm : debt;
  return {
    payableCents: comm - offsetCents,
    remainingDebtCents: debt - offsetCents,
    offsetCents,
  };
}

export interface ApplyOrderClawbackParams {
  readonly prisma: PrismaClient;
  readonly stripeEventId: string;
  readonly orderRef: string;
  readonly refundedCents: number;
  readonly totalOrderCents: number;
  readonly entryType: ClawbackEntryType;
  readonly reason: string;
  readonly actor: 'STRIPE_WEBHOOK' | 'ADMIN';
  readonly traceId: string;
  readonly manualCommissionCents?: number;
}

export interface ApplyOrderClawbackOutcome {
  readonly ok: boolean;
  readonly idempotent: boolean;
  readonly noAttribution?: boolean;
  readonly errorCode?: 'INVALID_AMOUNTS' | 'EXCEEDS_COMMISSION_CENTS';
  readonly clawbackId: string | null;
  readonly appliedCents: number;
  readonly appliedToDebt: boolean;
  readonly attributionStatusAfter: string | null;
}

/**
 * Persiste de forma atómica e idempotente un asiento de clawback o reintegro de disputa
 * en `affiliate_clawback_ledger`, actualizando `AffiliateOrderAttribution` o la deuda
 * `AffiliateProfile.clawbackBalanceCents` (para órdenes `PAID_LOCKED`).
 */
export async function applyOrderClawback(
  params: ApplyOrderClawbackParams,
): Promise<ApplyOrderClawbackOutcome> {
  const {
    prisma,
    stripeEventId,
    orderRef,
    refundedCents,
    totalOrderCents,
    entryType,
    reason,
    actor,
    traceId,
  } = params;

  // Todo el ciclo lectura -> cálculo -> guarda condicional -> escritura corre bajo Serializable
  // para erradicar condiciones de carrera TOCTOU entre webhooks concurrentes y MARK_PAID.
  return prisma.$transaction(
    async (tx): Promise<ApplyOrderClawbackOutcome> => {
      // 1. Idempotencia estricta por stripeEventId
      const existingEvent = await tx.affiliateClawbackLedger.findUnique({
        where: { stripeEventId },
        select: { id: true, deltaCents: true, appliedToDebt: true, status: true },
      });
      if (existingEvent) {
        return {
          ok: true,
          idempotent: true,
          clawbackId: existingEvent.id,
          appliedCents: existingEvent.deltaCents,
          appliedToDebt: existingEvent.appliedToDebt,
          attributionStatusAfter: existingEvent.status,
        };
      }

      // 2. Localizar atribución previa por orderId exacto
      const attribution = await tx.affiliateOrderAttribution.findUnique({
        where: { orderId: orderRef },
      });

      if (!attribution || !attribution.affiliateId) {
        return {
          ok: true,
          idempotent: false,
          noAttribution: true,
          clawbackId: null,
          appliedCents: 0,
          appliedToDebt: false,
          attributionStatusAfter: null,
        };
      }

      const affiliateId = attribution.affiliateId;
      const previousEntries = await tx.affiliateClawbackLedger.findMany({
        where: { orderId: orderRef },
        select: { entryType: true, deltaCents: true },
      });

      const alreadyClawedBackCents = previousEntries.reduce((sum, row) => sum + row.deltaCents, 0);
      const originalCommissionCents = resolveOriginalCommissionCents({
        status: attribution.status,
        attributionCommissionCents: attribution.commissionCents,
        alreadyClawedBackCents,
      });

      // 3. Caso especial: disputa ganada -> reintegro exacto de la retención previa
      if (entryType === 'DISPUTE_WON_REINSTATE') {
        const heldCents = previousEntries
          .filter((e) => e.entryType === 'DISPUTE_HOLD')
          .reduce((sum, e) => sum + e.deltaCents, 0);
        const alreadyReinstatedCents = Math.abs(
          previousEntries
            .filter((e) => e.entryType === 'DISPUTE_WON_REINSTATE')
            .reduce((sum, e) => sum + e.deltaCents, 0),
        );
        const reinstateDelta = computeDisputeWonReinstateDelta({ heldCents, alreadyReinstatedCents });
        let appliedToDebt = attribution.status === 'PAID_LOCKED';

        if (reinstateDelta < 0) {
          const creditCents = Math.abs(reinstateDelta);
          if (!appliedToDebt) {
            const updatedAttr = await tx.affiliateOrderAttribution.updateMany({
              where: { id: attribution.id, status: { not: 'PAID_LOCKED' } },
              data: {
                commissionCents: attribution.commissionCents + creditCents,
                status: 'APPROVED',
              },
            });
            if (updatedAttr.count === 0) {
              appliedToDebt = true;
            }
          }
          if (appliedToDebt) {
            const prof = await tx.affiliateProfile.findUnique({
              where: { id: affiliateId },
              select: { clawbackBalanceCents: true },
            });
            if (prof) {
              const nextDebt = Math.max(0, prof.clawbackBalanceCents - creditCents);
              await tx.affiliateProfile.update({
                where: { id: affiliateId },
                data: { clawbackBalanceCents: nextDebt },
              });
            }
          }
        }

        const entry = await tx.affiliateClawbackLedger.create({
          data: {
            stripeEventId,
            attributionId: attribution.id,
            orderId: orderRef,
            affiliateId,
            entryType: 'DISPUTE_WON_REINSTATE',
            status: reinstateDelta === 0 ? 'NO_OP' : 'REINSTATED',
            deltaCents: reinstateDelta,
            refundedCents: 0,
            totalOrderCents,
            commissionCents: originalCommissionCents,
            appliedToDebt,
            reason: reason.slice(0, 240),
            actor,
            traceId,
          },
        });

        await tx.affiliateActivityLog.create({
          data: {
            affiliateId,
            orderId: orderRef,
            action: 'DISPUTE_WON_REINSTATE',
            actor,
            traceId,
            summary: `Disputa ganada: reintegro ${Math.abs(reinstateDelta)} cts (orden ${orderRef.slice(0, 48)}).`,
          },
        });

        return {
          ok: true,
          idempotent: false,
          clawbackId: entry.id,
          appliedCents: entry.deltaCents,
          appliedToDebt,
          attributionStatusAfter: appliedToDebt ? 'PAID_LOCKED' : 'APPROVED',
        };
      }

      // 4. Caso estándar: REFUND | DISPUTE_HOLD | DISPUTE_LOST | MANUAL_REVERSAL
      const calc = computeIncrementalClawbackCents({
        commissionCents: originalCommissionCents,
        totalOrderCents,
        cumulativeRefundedCents: refundedCents,
        alreadyClawedBackCents: Math.max(0, alreadyClawedBackCents),
      });

      if (!calc.ok) {
        return {
          ok: false,
          idempotent: false,
          errorCode: calc.errorCode,
          clawbackId: null,
          appliedCents: 0,
          appliedToDebt: false,
          attributionStatusAfter: attribution.status,
        };
      }

      if (
        typeof params.manualCommissionCents === 'number' &&
        params.manualCommissionCents > originalCommissionCents
      ) {
        return {
          ok: false,
          idempotent: false,
          errorCode: 'EXCEEDS_COMMISSION_CENTS',
          clawbackId: null,
          appliedCents: 0,
          appliedToDebt: false,
          attributionStatusAfter: attribution.status,
        };
      }

      let isPaidLocked = attribution.status === 'PAID_LOCKED';
      let nextAttrStatus = isPaidLocked
        ? 'PAID_LOCKED'
        : calc.fullyReversed
          ? 'REVERSED'
          : attribution.status;

      if (calc.deltaCents > 0) {
        if (!isPaidLocked) {
          // Guarda condicional: impide sobrescribir una orden que pasó a PAID_LOCKED en paralelo.
          const updatedAttr = await tx.affiliateOrderAttribution.updateMany({
            where: { id: attribution.id, status: { not: 'PAID_LOCKED' } },
            data: {
              commissionCents: Math.max(0, attribution.commissionCents - calc.deltaCents),
              status: nextAttrStatus,
            },
          });
          if (updatedAttr.count === 0) {
            isPaidLocked = true;
            nextAttrStatus = 'PAID_LOCKED';
          }
        }
        if (isPaidLocked) {
          // Órdenes ya liquidadas jamás se mutan: el saldo se traslada a deuda cobrable.
          await tx.affiliateProfile.update({
            where: { id: affiliateId },
            data: { clawbackBalanceCents: { increment: calc.deltaCents } },
          });
        }
      }

      const appliedToDebt = isPaidLocked && calc.deltaCents > 0;
      const entry = await tx.affiliateClawbackLedger.create({
        data: {
          stripeEventId,
          attributionId: attribution.id,
          orderId: orderRef,
          affiliateId,
          entryType,
          status: calc.deltaCents > 0 ? 'APPLIED' : 'NO_OP',
          deltaCents: calc.deltaCents,
          refundedCents,
          totalOrderCents,
          commissionCents: originalCommissionCents,
          appliedToDebt,
          reason: reason.slice(0, 240),
          actor,
          traceId,
        },
      });

      await tx.affiliateActivityLog.create({
        data: {
          affiliateId,
          orderId: orderRef,
          action: entryType,
          actor,
          traceId,
          summary: `Clawback ${entryType}: ${calc.deltaCents} cts (deuda=${String(isPaidLocked)}, estado=${nextAttrStatus}).`,
        },
      });

      return {
        ok: true,
        idempotent: false,
        clawbackId: entry.id,
        appliedCents: entry.deltaCents,
        appliedToDebt,
        attributionStatusAfter: nextAttrStatus,
      };
    },
    { isolationLevel: 'Serializable' },
  );
}
