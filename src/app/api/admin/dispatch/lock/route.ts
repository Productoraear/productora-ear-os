import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  lockDateAtomically,
  unlockDateAtomically,
  releaseStalePendingLocks,
} from '@/lib/availability/atomicDateLockEngine';
import { fireAndForgetN8n } from '@/lib/services/n8n-dispatcher';
import { DEPOSITO_STRIPE_EUR, SPLIT_SOBERANO } from '@/lib/constants/ear-os-ssot';
import { requireAdmin } from '@/lib/security/adminGuard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * 🚖 ADMIN DISPATCH — SELLADO ATÓMICO DE FECHA (ACID REAL, CERO FACHADAS)
 * -----------------------------------------------------------------------
 * Materializa el "Lock Atómico de Fecha" del UberStyleBookingDispatcher contra
 * `atomicDateLockEngine.lockDateAtomically`: re-verifica disponibilidad y crea
 * un `ProductionEvent` dentro de una transacción Prisma idempotente.
 * Registra además el depósito de 100 € y el Split Soberano 80/10/10 (SSOT).
 *
 * 🔐 SEC-1: bloquear o liberar una fecha mueve dinero y calendario. Sin sesión
 * admin válida la ruta responde 401/403 antes de tocar el motor ACID.
 */

const DispatchLockSchema = z.object({
  eventDate: z.string().trim().min(1, 'Fecha de evento requerida'),
  clientName: z.string().trim().min(1, 'Nombre de cliente requerido'),
  location: z.string().trim().optional(),
  artistProfileId: z.string().trim().min(1).optional(),
  timeSlot: z.string().trim().min(1).optional(),
  totalEur: z.number().finite().nonnegative().optional().default(0),
  vendorName: z.string().trim().optional().default(''),
});

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  const traceId = randomUUID();

  try {
    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json(
        { success: false, errorCode: 'INVALID_JSON', error: 'JSON inválido', traceId },
        { status: 400 },
      );
    }

    const parsed = DispatchLockSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          errorCode: 'INVALID_PAYLOAD',
          error: parsed.error.issues[0]?.message ?? 'Payload inválido',
          traceId,
        },
        { status: 400 },
      );
    }

    const { eventDate, clientName, location, artistProfileId, timeSlot, totalEur, vendorName } = parsed.data;

    if (Number.isNaN(new Date(eventDate).getTime())) {
      return NextResponse.json(
        { success: false, errorCode: 'INVALID_DATE', error: 'Fecha de evento inválida', traceId },
        { status: 400 },
      );
    }

    const lock = await lockDateAtomically({
      eventDate,
      artistProfileId,
      timeSlot,
      clientName,
      location: location || 'Ubicación Confirmada Cliente',
    });

    if (!lock.success) {
      const reasonMessages: Record<string, string> = {
        CALENDAR_BLOCKED: 'La fecha ya está bloqueada en el calendario.',
        PRODUCTION_COLLISION: 'La fecha choca con una producción activa.',
        MAX_DAILY_CAP_REACHED: 'Se alcanzó el máximo de 6 actuaciones diarias.',
        INVALID_DATE: 'La fecha proporcionada es inválida.',
      };
      return NextResponse.json(
        { success: false, reason: lock.reason, message: reasonMessages[lock.reason] ?? lock.reason },
        { status: 409 },
      );
    }

    // Split Soberano 80/10/10 + depósito 100 € registrados para auditoría del ledger.
    fireAndForgetN8n('stripe-price-lock', {
      event: 'admin_atomic_lock',
      productionId: lock.productionId,
      eventDate,
      clientName,
      location: location || 'Ubicación Confirmada Cliente',
      artistProfileId: artistProfileId ?? null,
      timeSlot: timeSlot ?? null,
      vendorName,
      totalEur,
      depositEur: DEPOSITO_STRIPE_EUR,
      splitArtistEur: totalEur * SPLIT_SOBERANO.artista,
      splitEarEur: totalEur * SPLIT_SOBERANO.earOs,
      splitVimumeEur: totalEur * SPLIT_SOBERANO.vimume,
      lockedAt: new Date().toISOString(),
    });

    return NextResponse.json({
      success: true,
      reason: lock.reason,
      productionId: lock.productionId,
      depositEur: DEPOSITO_STRIPE_EUR,
      split: {
        artistEur: totalEur * SPLIT_SOBERANO.artista,
        earOsEur: totalEur * SPLIT_SOBERANO.earOs,
        vimumeEur: totalEur * SPLIT_SOBERANO.vimume,
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('[DispatchLockAPI] Error al sellar fecha atómicamente:', traceId, message);
    return NextResponse.json(
      { success: false, errorCode: 'DISPATCH_LOCK_ERROR', error: 'Error al sellar fecha', traceId },
      { status: 500 },
    );
  }
}

interface HitlUnlockBody {
  action?: unknown;
  lockId?: unknown;
  productionId?: unknown;
  stripeSessionId?: unknown;
  eventDate?: unknown;
  artistProfileId?: unknown;
  entityKind?: unknown;
  entitySlug?: unknown;
  timeSlot?: unknown;
  operatorReason?: unknown;
}

/**
 * 🛡️ PROTOCOLO HITL DE REVISIÓN Y DESBLOQUEO EN 1 CLIC (BRECHA 4 SOTA)
 * Permite al operador humano (CEO / Call Center / Admin) liberar en 1 clic un
 * bloqueo de calendario en disputa o purgar retenes expirados sin intervención
 * autónoma destructiva de ningún agente.
 */
export async function DELETE(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  try {
    let body: HitlUnlockBody = {};
    try {
      body = await req.json();
    } catch {
      // body opcional
    }

    const action = typeof body.action === 'string' ? body.action.trim() : 'unlock_disputed';

    if (action === 'release_stale') {
      const released = await releaseStalePendingLocks(45);
      return NextResponse.json({
        success: released.success,
        hitlAction: 'release_stale',
        releasedCount: released.releasedCount,
        reason: released.reason,
        storageMode: released.storageMode,
      });
    }

    const lockId = typeof body.lockId === 'string' ? body.lockId.trim() : undefined;
    const productionId = typeof body.productionId === 'string' ? body.productionId.trim() : undefined;
    const stripeSessionId = typeof body.stripeSessionId === 'string' ? body.stripeSessionId.trim() : undefined;
    const eventDate = typeof body.eventDate === 'string' ? body.eventDate.trim() : undefined;
    const artistProfileId = typeof body.artistProfileId === 'string' ? body.artistProfileId.trim() : undefined;
    const entityKind = typeof body.entityKind === 'string' ? body.entityKind.trim() : undefined;
    const entitySlug = typeof body.entitySlug === 'string' ? body.entitySlug.trim() : undefined;
    const timeSlot = typeof body.timeSlot === 'string' ? body.timeSlot.trim() : undefined;
    const operatorReason =
      typeof body.operatorReason === 'string' && body.operatorReason.trim().length > 0
        ? body.operatorReason.trim()
        : 'HITL_MANUAL_OPERATOR_OVERRIDE';

    const unlocked = await unlockDateAtomically({
      lockId,
      productionId,
      stripeSessionId,
      eventDate,
      artistProfileId,
      entityKind,
      entitySlug,
      timeSlot,
    });

    fireAndForgetN8n('autonomous-escalation', {
      event: 'hitl_calendar_unlock_1click',
      success: unlocked.success,
      releasedLockId: unlocked.releasedLockId ?? null,
      reason: unlocked.reason,
      operatorReason,
      eventDate: eventDate ?? null,
      entitySlug: entitySlug ?? null,
      resolvedAt: new Date().toISOString(),
    });

    return NextResponse.json(
      {
        success: unlocked.success,
        hitlAction: 'unlock_disputed',
        releasedLockId: unlocked.releasedLockId ?? null,
        reason: unlocked.reason,
        storageMode: unlocked.storageMode,
        operatorReason,
      },
      { status: unlocked.success ? 200 : 404 },
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

