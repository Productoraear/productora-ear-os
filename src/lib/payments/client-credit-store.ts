import crypto from 'node:crypto';
import { prisma } from '@/lib/prisma';
import { getStripe } from '@/lib/payments';
import { CONTACT_DIRECT_UNLOCK_EUR } from '@/lib/providers/marketplace-rules';

export const CLIENT_CREDIT_COOKIE_NAME = 'ear_client_credit_tok';
export const CLIENT_CONTACT_UNLOCK_CENTS = Math.round(CONTACT_DIRECT_UNLOCK_EUR * 100);
export const GUARANTEE_WINDOW_HOURS = 48;

export function generateOpaqueClientToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}

export function isValidOpaqueClientToken(token: unknown): token is string {
  return typeof token === 'string' && /^[A-Za-z0-9_-]{16,128}$/.test(token.trim());
}

export interface ClientCreditSummary {
  readonly balanceCents: number;
  readonly unlockedProviderSlugs: string[];
  readonly unlocks: ReadonlyArray<{
    readonly id: string;
    readonly providerSlug: string;
    readonly status: 'PENDING' | 'UNLOCKED' | 'CREDITED_48H' | 'REDEEMED';
    readonly amountCents: number;
    readonly unlockedAt: string | null;
    readonly guaranteeDeadlineAt: string | null;
    readonly providerResponded: boolean;
  }>;
}

async function ensureWalletForClient(
  clientToken: string,
  clientEmail?: string | null,
): Promise<{ id: string; balanceCents: number }> {
  const cleanEmail = clientEmail?.trim().toLowerCase() || null;
  if (cleanEmail) {
    const byEmail = await prisma.clientCreditBalance.findUnique({
      where: { clientEmail: cleanEmail },
      select: { id: true, balanceCents: true },
    });
    if (byEmail) return byEmail;
  }

  return prisma.clientCreditBalance.upsert({
    where: { clientToken },
    update: cleanEmail ? { clientEmail: cleanEmail } : {},
    create: {
      clientToken,
      ...(cleanEmail ? { clientEmail: cleanEmail } : {}),
      balanceCents: 0,
      currency: 'EUR',
      expiresAt: new Date(Date.now() + 365 * 86_400_000),
    },
    select: { id: true, balanceCents: true },
  });
}

export async function recordPendingContactUnlock(params: {
  readonly traceId: string;
  readonly providerSlug: string;
  readonly clientToken: string;
  readonly clientEmail?: string | null;
  readonly stripeSessionId: string;
}): Promise<void> {
  try {
    const wallet = await ensureWalletForClient(params.clientToken, params.clientEmail);
    await prisma.clientContactUnlock.upsert({
      where: { stripeSessionId: params.stripeSessionId },
      update: {
        providerSlug: params.providerSlug,
        clientToken: params.clientToken,
        ...(params.clientEmail ? { clientEmail: params.clientEmail.trim().toLowerCase() } : {}),
        walletId: wallet.id,
      },
      create: {
        traceId: params.traceId,
        providerSlug: params.providerSlug,
        clientToken: params.clientToken,
        ...(params.clientEmail ? { clientEmail: params.clientEmail.trim().toLowerCase() } : {}),
        stripeSessionId: params.stripeSessionId,
        amountCents: CLIENT_CONTACT_UNLOCK_CENTS,
        currency: 'EUR',
        status: 'PENDING',
        walletId: wallet.id,
      },
    });
  } catch (err: unknown) {
    console.warn(
      '[CLIENT_CREDIT] No se pudo guardar unlock pendiente:',
      err instanceof Error ? err.message : 'UNKNOWN',
    );
  }
}

export async function confirmContactUnlockPaid(params: {
  readonly stripeSessionId: string;
  readonly stripePaymentIntent?: string | null;
  readonly providerSlug: string;
  readonly clientToken: string;
  readonly clientEmail?: string | null;
  readonly amountCents?: number;
}): Promise<{ ok: boolean; unlockId: string | null }> {
  try {
    const now = new Date();
    const guaranteeDeadlineAt = new Date(
      now.getTime() + GUARANTEE_WINDOW_HOURS * 3_600_000,
    );
    const wallet = await ensureWalletForClient(params.clientToken, params.clientEmail);
    const amountCents = Math.max(
      CLIENT_CONTACT_UNLOCK_CENTS,
      Math.round(params.amountCents ?? CLIENT_CONTACT_UNLOCK_CENTS),
    );

    const record = await prisma.$transaction(async (tx) => {
      const existing = await tx.clientContactUnlock.findUnique({
        where: { stripeSessionId: params.stripeSessionId },
        select: { id: true, status: true, walletId: true },
      });

      let unlockId: string;
      if (existing) {
        const nextStatus =
          existing.status === 'PENDING' ? 'UNLOCKED' : existing.status;
        const updated = await tx.clientContactUnlock.update({
          where: { id: existing.id },
          data: {
            status: nextStatus,
            unlockedAt: now,
            guaranteeDeadlineAt,
            ...(params.stripePaymentIntent
              ? { stripePaymentIntent: params.stripePaymentIntent }
              : {}),
            ...(params.clientEmail
              ? { clientEmail: params.clientEmail.trim().toLowerCase() }
              : {}),
            walletId: existing.walletId ?? wallet.id,
          },
          select: { id: true },
        });
        unlockId = updated.id;
      } else {
        const created = await tx.clientContactUnlock.create({
          data: {
            traceId: crypto.randomUUID(),
            providerSlug: params.providerSlug,
            clientToken: params.clientToken,
            ...(params.clientEmail
              ? { clientEmail: params.clientEmail.trim().toLowerCase() }
              : {}),
            stripeSessionId: params.stripeSessionId,
            ...(params.stripePaymentIntent
              ? { stripePaymentIntent: params.stripePaymentIntent }
              : {}),
            amountCents,
            currency: 'EUR',
            status: 'UNLOCKED',
            unlockedAt: now,
            guaranteeDeadlineAt,
            walletId: wallet.id,
          },
          select: { id: true },
        });
        unlockId = created.id;
      }

      // El importe de 10,00 EUR queda automáticamente disponible como saldo descontable
      // al formalizar reserva en /presupuesto (idempotente por referenceId).
      const refId = `unlock-credit:${params.stripeSessionId}`;
      const existingEntry = await tx.clientCreditEntry.findUnique({
        where: { referenceId: refId },
        select: { id: true },
      });
      if (!existingEntry) {
        await tx.clientCreditEntry.create({
          data: {
            walletId: wallet.id,
            deltaCents: amountCents,
            reason: `Crédito por desbloqueo directo (${params.providerSlug}) descontable en presupuesto`,
            referenceId: refId,
          },
        });
        await tx.clientCreditBalance.update({
          where: { id: wallet.id },
          data: {
            balanceCents: { increment: amountCents },
          },
        });
      }

      return unlockId;
    });

    return { ok: true, unlockId: record };
  } catch (err: unknown) {
    console.error(
      '[CLIENT_CREDIT] Error confirmando desbloqueo:',
      err instanceof Error ? err.message : 'UNKNOWN',
    );
    return { ok: false, unlockId: null };
  }
}

/**
 * Revisa desbloqueos pagados cuyo proveedor no respondió en 48 h y consolida
 * estado `CREDITED_48H` (saldo ya disponible en `ClientCreditBalance` para otro
 * proveedor o descuento en `/presupuesto`).
 */
export async function reconcile48hNoResponseGuarantee(
  clientToken: string,
): Promise<number> {
  if (!isValidOpaqueClientToken(clientToken)) return 0;
  try {
    const now = new Date();
    const expired = await prisma.clientContactUnlock.findMany({
      where: {
        clientToken,
        status: 'UNLOCKED',
        providerRespondedAt: null,
        guaranteeDeadlineAt: { lt: now },
      },
      select: { id: true },
    });

    if (expired.length === 0) return 0;
    const res = await prisma.clientContactUnlock.updateMany({
      where: {
        id: { in: expired.map((u) => u.id) },
        status: 'UNLOCKED',
      },
      data: { status: 'CREDITED_48H' },
    });
    return res.count;
  } catch {
    return 0;
  }
}

export async function getClientCreditSummary(
  clientToken: string | null | undefined,
  clientEmail?: string | null,
): Promise<ClientCreditSummary> {
  if (!isValidOpaqueClientToken(clientToken) && !clientEmail) {
    return { balanceCents: 0, unlockedProviderSlugs: [], unlocks: [] };
  }

  try {
    if (isValidOpaqueClientToken(clientToken)) {
      await reconcile48hNoResponseGuarantee(clientToken);
    }

    const cleanEmail = clientEmail?.trim().toLowerCase() || null;
    const wallet = cleanEmail
      ? await prisma.clientCreditBalance.findFirst({
          where: {
            OR: [
              ...(isValidOpaqueClientToken(clientToken) ? [{ clientToken }] : []),
              { clientEmail: cleanEmail },
            ],
          },
          select: { id: true, balanceCents: true },
        })
      : isValidOpaqueClientToken(clientToken)
        ? await prisma.clientCreditBalance.findUnique({
            where: { clientToken },
            select: { id: true, balanceCents: true },
          })
        : null;

    const unlocks = await prisma.clientContactUnlock.findMany({
      where: {
        OR: [
          ...(isValidOpaqueClientToken(clientToken) ? [{ clientToken }] : []),
          ...(cleanEmail ? [{ clientEmail: cleanEmail }] : []),
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
      select: {
        id: true,
        providerSlug: true,
        status: true,
        amountCents: true,
        unlockedAt: true,
        guaranteeDeadlineAt: true,
        providerRespondedAt: true,
      },
    });

    const activeUnlocks = unlocks.filter(
      (u) => u.status === 'UNLOCKED' || u.status === 'CREDITED_48H' || u.status === 'REDEEMED',
    );

    return {
      balanceCents: Math.max(0, wallet?.balanceCents ?? 0),
      unlockedProviderSlugs: Array.from(
        new Set(
          unlocks
            .filter((u) => u.status === 'UNLOCKED' || u.status === 'REDEEMED')
            .map((u) => u.providerSlug),
        ),
      ),
      unlocks: activeUnlocks.map((u) => ({
        id: u.id,
        providerSlug: u.providerSlug,
        status: u.status,
        amountCents: u.amountCents,
        unlockedAt: u.unlockedAt ? u.unlockedAt.toISOString() : null,
        guaranteeDeadlineAt: u.guaranteeDeadlineAt
          ? u.guaranteeDeadlineAt.toISOString()
          : null,
        providerResponded: Boolean(u.providerRespondedAt),
      })),
    };
  } catch {
    return { balanceCents: 0, unlockedProviderSlugs: [], unlocks: [] };
  }
}

export async function verifyUnlockAndSyncSession(params: {
  readonly stripeSessionId?: string | null;
  readonly providerSlug: string;
  readonly clientToken: string | null | undefined;
}): Promise<boolean> {
  if (!isValidOpaqueClientToken(params.clientToken)) return false;
  try {
    const existing = await prisma.clientContactUnlock.findFirst({
      where: {
        providerSlug: params.providerSlug,
        clientToken: params.clientToken,
        status: { in: ['UNLOCKED', 'REDEEMED'] },
      },
      select: { id: true },
    });
    if (existing) return true;

    if (!params.stripeSessionId) return false;
    const stripe = getStripe();
    const session = await stripe.checkout.sessions.retrieve(params.stripeSessionId);
    if (
      session.payment_status === 'paid' &&
      session.metadata?.type === 'CONTACT_UNLOCK_10EUR' &&
      session.metadata?.providerSlug === params.providerSlug
    ) {
      await confirmContactUnlockPaid({
        stripeSessionId: session.id,
        stripePaymentIntent:
          typeof session.payment_intent === 'string' ? session.payment_intent : null,
        providerSlug: params.providerSlug,
        clientToken: params.clientToken,
        clientEmail: session.customer_details?.email || session.customer_email || null,
        amountCents: session.amount_total ?? CLIENT_CONTACT_UNLOCK_CENTS,
      });
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function redeemClientCreditCents(params: {
  readonly clientToken: string;
  readonly clientEmail?: string | null;
  readonly quoteId: string;
  readonly requestedCents: number;
}): Promise<{ redeemedCents: number; remainingCents: number }> {
  if (!isValidOpaqueClientToken(params.clientToken)) {
    return { redeemedCents: 0, remainingCents: 0 };
  }
  const safeRequested = Math.max(0, Math.round(params.requestedCents));
  if (safeRequested === 0) {
    const summary = await getClientCreditSummary(params.clientToken, params.clientEmail);
    return { redeemedCents: 0, remainingCents: summary.balanceCents };
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const wallet = await tx.clientCreditBalance.findUnique({
        where: { clientToken: params.clientToken },
        select: { id: true, balanceCents: true },
      });
      if (!wallet || wallet.balanceCents <= 0) {
        return { redeemedCents: 0, remainingCents: 0 };
      }

      const refId = `redeem-quote:${params.quoteId}:${wallet.id}`;
      const already = await tx.clientCreditEntry.findUnique({
        where: { referenceId: refId },
        select: { deltaCents: true },
      });
      if (already) {
        return {
          redeemedCents: Math.abs(already.deltaCents),
          remainingCents: wallet.balanceCents,
        };
      }

      const amountToDeduct =
        safeRequested <= wallet.balanceCents ? safeRequested : wallet.balanceCents;
      const updated = await tx.clientCreditBalance.update({
        where: { id: wallet.id },
        data: { balanceCents: { decrement: amountToDeduct } },
        select: { balanceCents: true },
      });

      await tx.clientCreditEntry.create({
        data: {
          walletId: wallet.id,
          deltaCents: -amountToDeduct,
          reason: `Descuento aplicado en presupuesto ${params.quoteId}`,
          referenceId: refId,
        },
      });

      await tx.clientContactUnlock.updateMany({
        where: {
          clientToken: params.clientToken,
          status: { in: ['UNLOCKED', 'CREDITED_48H'] },
        },
        data: {
          status: 'REDEEMED',
          redeemedQuoteId: params.quoteId,
          redeemedAt: new Date(),
        },
      });

      return {
        redeemedCents: amountToDeduct,
        remainingCents: Math.max(0, updated.balanceCents),
      };
    });
  } catch {
    return { redeemedCents: 0, remainingCents: 0 };
  }
}
