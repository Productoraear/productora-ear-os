/**
 * ════════════════════════════════════════════════════════════════════════════
 * EAR OS · EXPEDIENTE CONTRACTUAL (`/reservar/contrato`)
 * ════════════════════════════════════════════════════════════════════════════
 * Server Component: resuelve los datos ANTES de renderizar y aplica Default-Deny
 * (2PC): nunca habilita el sellado contractual sin acuse "OK" expreso del
 * proveedor en la base de datos o expediente B2B persistido.
 * ════════════════════════════════════════════════════════════════════════════
 */

import type { Metadata } from 'next';
import React from 'react';

import { DEPOSITO_STRIPE_EUR, TARIFA_BASE_SOLISTA_EUR } from '@/lib/constants/ear-os-ssot';
import {
  assertContractIssuable,
  computeParametricDepositEur,
  getB2bOrder,
  getBookingRequest,
} from '@/lib/booking/b2b-orchestration';
import { resolveProviderContractSubject } from '@/lib/providers/provider-contract-resolver';
import {
  CONTRACT_PENDING_LABEL,
  CONTRACT_UNRESOLVED_PROVIDER,
  ContractSigningClient,
  type ContractSigningInitial,
} from './ContractSigningClient';

type QueryValue = string | string[] | undefined;

interface PageProps {
  readonly searchParams: Promise<Record<string, QueryValue>>;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const REQUEST_ID = /^[A-Za-z0-9_-]{3,48}$/;
const MAX_CONTRACT_AMOUNT_EUR = 100_000;

export const metadata: Metadata = {
  title: 'Expediente contractual · Borrador operativo · EAR OS',
  description:
    'Borrador operativo del expediente de reserva con depósito deducible, rider acústico y pago directo transparente. Pendiente de revisión jurídica.',
  robots: { index: false, follow: false },
};

function pick(query: Record<string, QueryValue>, key: string): string | null {
  const value = query[key];
  if (typeof value === 'string') return value;
  if (Array.isArray(value) && typeof value[0] === 'string') return value[0];
  return null;
}

function todayRequestId(): string {
  const iso = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `REQ-${iso}`;
}

function resolveAmount(raw: string | null, minFloorEur: number = DEPOSITO_STRIPE_EUR): number {
  if (!raw) return TARIFA_BASE_SOLISTA_EUR;
  const parsed = Number(raw.replace(',', '.'));
  if (!Number.isFinite(parsed) || parsed < minFloorEur || parsed > MAX_CONTRACT_AMOUNT_EUR) {
    return TARIFA_BASE_SOLISTA_EUR;
  }
  return Math.round(parsed * 100) / 100;
}

export default async function ContractPage({ searchParams }: PageProps): Promise<React.JSX.Element> {
  const query = await searchParams;

  const slugParam = pick(query, 'proveedor') ?? pick(query, 'provider');
  const subject = resolveProviderContractSubject(slugParam);

  const rawRequestId = pick(query, 'requestId');
  const requestId =
    rawRequestId && REQUEST_ID.test(rawRequestId.trim()) ? rawRequestId.trim() : todayRequestId();
  const rawOrderId = pick(query, 'orderId')?.trim() || null;

  const draftMinFloor =
    subject?.slug === 'edwin-agudelo' || subject?.source === 'artist'
      ? TARIFA_BASE_SOLISTA_EUR
      : DEPOSITO_STRIPE_EUR;
  let baseAmount = resolveAmount(pick(query, 'amount'), draftMinFloor);

  let providerConfirmed = false;
  let blockingReason: string | null =
    'Default-Deny activo: pendiente de acuse "OK" expreso del proveedor vía Portal o WhatsApp.';
  let depositEur = computeParametricDepositEur({
    lineTotalEur: baseAmount,
    customDepositEur: DEPOSITO_STRIPE_EUR,
  });

  const b2bOrder = await getB2bOrder(rawOrderId ?? requestId);
  if (b2bOrder) {
    const orderLineSum = b2bOrder.lines.reduce(
      (acc, l) =>
        acc + (typeof l.priceEur === 'number' && Number.isFinite(l.priceEur) ? Math.max(0, l.priceEur) : 0),
      0,
    );
    const authoritativeBase =
      typeof b2bOrder.totalEur === 'number' && Number.isFinite(b2bOrder.totalEur) && b2bOrder.totalEur > 0
        ? b2bOrder.totalEur
        : orderLineSum;
    if (authoritativeBase > 0) {
      baseAmount = Math.max(DEPOSITO_STRIPE_EUR, Math.round(authoritativeBase * 100) / 100);
    }

    const orderDepositSum = b2bOrder.lines.reduce(
      (acc, l) =>
        acc +
        computeParametricDepositEur({
          lineTotalEur: l.priceEur ?? 0,
          customDepositEur: l.customDepositEur ?? (l.customDepositPct ? null : l.depositEur),
          customDepositPct: l.customDepositPct,
        }),
      0,
    );
    depositEur = computeParametricDepositEur({
      lineTotalEur: baseAmount,
      customDepositEur: Math.max(b2bOrder.depositTotalEur ?? 0, Math.round(orderDepositSum * 100) / 100),
    });
    try {
      assertContractIssuable(b2bOrder);
      providerConfirmed = true;
      blockingReason = null;
    } catch (err) {
      providerConfirmed = false;
      blockingReason =
        err instanceof Error
          ? err.message
          : 'Default-Deny: pedido multi-proveedor pendiente de confirmación.';
    }
  } else {
    const bookingReq = await getBookingRequest(requestId);
    if (bookingReq) {
      const isArtist =
        bookingReq.category === 'artistas' ||
        bookingReq.category === 'artista' ||
        bookingReq.providerId === 'e78903' ||
        bookingReq.providerId.toLowerCase().includes('edwin');
      if (typeof bookingReq.budgetEur === 'number' && Number.isFinite(bookingReq.budgetEur) && bookingReq.budgetEur > 0) {
        baseAmount = Math.round(
          (isArtist
            ? Math.max(TARIFA_BASE_SOLISTA_EUR, bookingReq.budgetEur)
            : Math.max(DEPOSITO_STRIPE_EUR, bookingReq.budgetEur)) * 100,
        ) / 100;
      }
      depositEur = computeParametricDepositEur({
        lineTotalEur: baseAmount,
        customDepositEur: bookingReq.depositEur,
      });
      if (
        bookingReq.status === 'ACCEPTED_BY_PROVIDER' ||
        bookingReq.status === 'FIANZA_STRIPE_LOCKED'
      ) {
        providerConfirmed = true;
        blockingReason = null;
      } else {
        providerConfirmed = false;
        blockingReason = `Default-Deny: solicitud ${requestId} en estado ${bookingReq.status} (requiere "OK" del proveedor).`;
      }
    }
  }

  const rawDate = pick(query, 'date');
  const rawCity = pick(query, 'city');

  const initial: ContractSigningInitial = {
    requestId,
    providerName: subject?.displayName ?? CONTRACT_UNRESOLVED_PROVIDER,
    providerSlug: subject?.slug ?? null,
    clientName: pick(query, 'client')?.trim() || 'Contratante por identificar',
    eventDate: rawDate && ISO_DATE.test(rawDate.trim()) ? rawDate.trim() : CONTRACT_PENDING_LABEL,
    eventCity: rawCity?.trim() || CONTRACT_PENDING_LABEL,
    baseAmount,
    depositEur,
    providerConfirmed,
    blockingReason,
  };

  return <ContractSigningClient initial={initial} />;
}
