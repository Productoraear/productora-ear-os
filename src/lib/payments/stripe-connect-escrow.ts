import crypto from 'node:crypto';
import type Stripe from 'stripe';
import { getStripe } from '@/lib/payments';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';
import type { CanonicalVertical } from '@/lib/providers/trojan-horse-schema';

/**
 * Coste en créditos de `ProviderLeadCreditAccount` (`5–15` créditos) para que
 * proveedores gratuitos desbloqueen un lead puntual sin cuota fija mensual.
 * Totalmente separado de `ClientCreditBalance` (10,00 € de cliente).
 */
export const PROVIDER_LEAD_CREDIT_COST_BY_VERTICAL: Readonly<Record<CanonicalVertical, number>> =
  Object.freeze({
    MUSICA_Y_ESPECTACULOS: 5,
    SERVICIOS_COMPLEMENTARIOS: 6,
    FOTO_Y_VIDEO: 7,
    SONIDO_E_ILUMINACION: 8,
    CATERING_Y_GASTRONOMIA: 12,
    FINCAS_Y_ESPACIOS: 15,
  });

export function getProviderLeadCreditCost(vertical: CanonicalVertical): number {
  return PROVIDER_LEAD_CREDIT_COST_BY_VERTICAL[vertical] ?? 8;
}

export interface SovereignSettlementCents {
  readonly totalCents: number;
  readonly artistaCents: number;
  readonly earOsCents: number;
  readonly vimumeCents: number;
  readonly commissionMode: 'SPLIT_80_10_10' | 'DIRECT_0_COMMISSION';
}

/**
 * Liquidación exacta en céntimos enteros (`Math.round` + ajuste en la última
 * partida para garantizar `artista + earOs + vimume === totalCents`).
 */
export function computeSovereignSettlementCents(
  rawTotalCents: number,
  membershipTier: 'DIRECTORY_UNCLAIMED' | 'CLAIMED_PRO' | 'SOVEREIGN_FOUNDER',
): SovereignSettlementCents {
  const totalCents = Math.max(0, Math.round(rawTotalCents));
  if (membershipTier === 'SOVEREIGN_FOUNDER') {
    return {
      totalCents,
      artistaCents: totalCents,
      earOsCents: 0,
      vimumeCents: 0,
      commissionMode: 'DIRECT_0_COMMISSION',
    };
  }
  const artistaCents = Math.round(totalCents * 0.8);
  const earOsCents = Math.round(totalCents * 0.1);
  const vimumeCents = totalCents - artistaCents - earOsCents;
  return {
    totalCents,
    artistaCents,
    earOsCents,
    vimumeCents,
    commissionMode: 'SPLIT_80_10_10',
  };
}

/**
 * Construye `payment_intent_data` para retención manual 24 h vía Stripe Connect
 * (cumplimiento PSD2, cero custodia en cuenta propia).
 */
export function buildStripeConnectManualCaptureParams(params: {
  readonly connectedAccountId?: string | null;
  readonly depositCents: number;
  readonly applicationFeeCents: number;
  readonly transferGroup: string;
}): Stripe.Checkout.SessionCreateParams.PaymentIntentData {
  const base: Stripe.Checkout.SessionCreateParams.PaymentIntentData = {
    capture_method: 'manual',
    transfer_group: params.transferGroup,
  };

  if (
    params.connectedAccountId &&
    params.connectedAccountId.startsWith('acct_')
  ) {
    const safeFee = Math.max(
      0,
      Math.min(Math.round(params.depositCents), Math.round(params.applicationFeeCents)),
    );
    base.application_fee_amount = safeFee;
    base.transfer_data = {
      destination: params.connectedAccountId,
    };
  }

  return base;
}

export interface ConnectEscrowReleaseResult {
  readonly ok: boolean;
  readonly released: boolean;
  readonly transferId?: string;
  readonly errorCode?: 'ELAPSED_UNDER_48H' | 'DISPUTE_OPEN' | 'NO_CONNECTED_ACCOUNT' | 'STRIPE_ERROR';
  readonly message: string;
}

/**
 * Libera fondos retenidos al proveedor vía Stripe Connect tras comprobar `+48 h`
 * desde el evento sin incidencias abiertas.
 */
export async function releaseConnectEscrowPostEvent(params: {
  readonly orderId: string;
  readonly eventDateIso: string;
  readonly hasOpenIncident: boolean;
  readonly connectedAccountId?: string | null;
  readonly payoutCents: number;
  readonly transferGroup: string;
  readonly now?: Date;
}): Promise<ConnectEscrowReleaseResult> {
  if (params.hasOpenIncident) {
    return {
      ok: false,
      released: false,
      errorCode: 'DISPUTE_OPEN',
      message: `Liquidación congelada por incidencia abierta. Centralita ${CENTRALITA_EAR_OS}.`,
    };
  }

  const eventDate = new Date(`${params.eventDateIso.slice(0, 10)}T23:59:59.000Z`);
  const now = params.now ?? new Date();
  const elapsedHours = (now.getTime() - eventDate.getTime()) / (1000 * 60 * 60);
  if (elapsedHours < 48) {
    return {
      ok: false,
      released: false,
      errorCode: 'ELAPSED_UNDER_48H',
      message: 'La liberación automática en Stripe Connect se habilita +48 h tras finalizar el evento.',
    };
  }

  if (!params.connectedAccountId || !params.connectedAccountId.startsWith('acct_')) {
    return {
      ok: false,
      released: false,
      errorCode: 'NO_CONNECTED_ACCOUNT',
      message: 'El proveedor requiere onboarding en Stripe Connect para liquidación automática.',
    };
  }

  try {
    const stripe = getStripe();
    const idempotencyKey = crypto
      .createHash('sha256')
      .update(`connect-release:${params.orderId}:${params.connectedAccountId}:${Math.round(params.payoutCents)}`)
      .digest('hex');

    const transfer = await stripe.transfers.create(
      {
        amount: Math.max(100, Math.round(params.payoutCents)),
        currency: 'eur',
        destination: params.connectedAccountId,
        transfer_group: params.transferGroup,
        metadata: {
          orderId: params.orderId,
          releaseRule: 'POST_EVENT_48H_PSD2',
        },
      },
      { idempotencyKey },
    );

    return {
      ok: true,
      released: true,
      transferId: transfer.id,
      message: 'Transferencia PSD2 ejecutada en Stripe Connect.',
    };
  } catch (err: unknown) {
    return {
      ok: false,
      released: false,
      errorCode: 'STRIPE_ERROR',
      message: err instanceof Error ? err.message : 'Error ejecutando transferencia Stripe Connect.',
    };
  }
}
