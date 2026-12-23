import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/security/adminGuard';
import {
  CreatePayoutBatchSchema,
  buildSepaPain001Xml,
  filterEligibleSepaCandidates,
  formatSelfInvoiceNumber,
  type SepaBatchCandidate,
} from '@/lib/affiliates/affiliate-sepa-engine';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * RFC-005 · Bloque 8C.3 — Remesas SEPA XML ISO 20022 (`pain.001.001.03`).
 *
 * HITL 0%: este endpoint jamás mueve dinero automáticamente; solo genera el fichero
 * bancario SEPA y permite marcar `EXPORTED -> PAID` tras confirmación humana.
 */

const EAR_DEBTOR_NAME = process.env.EAR_SEPA_DEBTOR_NAME || 'PRODUCTORA EAR SL';
const EAR_DEBTOR_IBAN = process.env.EAR_SEPA_DEBTOR_IBAN || 'ES9121000418450200051332';
const EAR_DEBTOR_BIC = process.env.EAR_SEPA_DEBTOR_BIC || 'CAIXESBBXXX';

type SepaDbClient = Pick<typeof prisma, 'affiliateOrderAttribution' | 'affiliateProfile'>;

class SepaBatchConflictError extends Error {
  constructor(readonly errorCode: string, message: string) {
    super(message);
    this.name = 'SepaBatchConflictError';
  }
}

async function loadGroupedCandidates(db: SepaDbClient = prisma): Promise<SepaBatchCandidate[]> {
  const attrs = await db.affiliateOrderAttribution.findMany({
    where: { status: 'APPROVED', payoutBatchId: null },
    take: 2000,
  });

  const affiliateIds = [...new Set(attrs.map((a) => a.affiliateId).filter((id): id is string => Boolean(id)))];
  if (affiliateIds.length === 0) return [];

  const profiles = await db.affiliateProfile.findMany({
    where: { id: { in: affiliateIds } },
    select: {
      id: true,
      affiliateCode: true,
      companyName: true,
      legalName: true,
      cifNif: true,
      taxId: true,
      taxCountry: true,
      taxIdVerified: true,
      kycStatus: true,
      payoutDetails: true,
      ibanChangedAt: true,
      clawbackBalanceCents: true,
    },
  });
  const profileMap = new Map(profiles.map((p) => [p.id, p]));

  const byAff = new Map<string, { cents: number; ids: string[]; maxHold: Date | null }>();
  for (const a of attrs) {
    if (!a.affiliateId) continue;
    const prev = byAff.get(a.affiliateId) ?? { cents: 0, ids: [], maxHold: null };
    const nextHold =
      a.holdUntil && (!prev.maxHold || a.holdUntil.getTime() > prev.maxHold.getTime())
        ? a.holdUntil
        : prev.maxHold;
    byAff.set(a.affiliateId, {
      cents: prev.cents + Math.round(a.commissionCents),
      ids: [...prev.ids, a.id],
      maxHold: nextHold,
    });
  }

  const candidates: SepaBatchCandidate[] = [];
  for (const [affId, agg] of byAff.entries()) {
    const prof = profileMap.get(affId);
    if (!prof) continue;
    candidates.push({
      affiliateId: prof.id,
      affiliateCode: prof.affiliateCode,
      legalName: prof.legalName ?? prof.companyName ?? prof.affiliateCode,
      taxId: prof.taxId ?? prof.cifNif ?? null,
      taxCountry: prof.taxCountry || 'ES',
      taxIdVerified: prof.taxIdVerified,
      kycVerified: prof.kycStatus === 'VERIFIED',
      ibanRaw: prof.payoutDetails ?? '',
      bic: 'NOTPROVIDED',
      ibanChangedAt: prof.ibanChangedAt,
      holdUntil: agg.maxHold,
      clawbackBalanceCents: prof.clawbackBalanceCents,
      amountCents: agg.cents,
      attributionIds: agg.ids,
    });
  }

  return candidates;
}

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const traceId = randomUUID();
  try {
    const batches = await prisma.affiliatePayoutBatch.findMany({
      orderBy: { createdAt: 'desc' },
      take: 30,
      select: {
        id: true,
        batchNumber: true,
        status: true,
        executionDate: true,
        recipientCount: true,
        totalCents: true,
        xmlFilename: true,
        xmlSha256: true,
        paidAt: true,
        createdAt: true,
      },
    });
    return NextResponse.json(
      {
        ok: true,
        batches: batches.map((b) => ({
          ...b,
          paidAt: b.paidAt ? b.paidAt.toISOString() : null,
          createdAt: b.createdAt.toISOString(),
        })),
        traceId,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return NextResponse.json({ ok: true, batches: [], traceId }, { status: 200 });
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const traceId = randomUUID();
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: 'INVALID_TAX_OR_IBAN', error: 'JSON inválido.', traceId },
      { status: 400 },
    );
  }

  const parsed = CreatePayoutBatchSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, errorCode: 'INVALID_TAX_OR_IBAN', error: 'Payload inválido.', traceId },
      { status: 400 },
    );
  }

  const input = parsed.data;
  const executionDate = input.executionDate ?? new Date().toISOString().slice(0, 10);

  if (input.mode === 'MARK_PAID') {
    if (!input.batchId) {
      return NextResponse.json(
        { ok: false, errorCode: 'INVALID_TAX_OR_IBAN', error: 'Falta batchId.', traceId },
        { status: 400 },
      );
    }

    const markPaidOutcome = await prisma.$transaction(
      async (tx) => {
        const existing = await tx.affiliatePayoutBatch.findUnique({
          where: { id: input.batchId },
          select: { id: true, status: true, batchNumber: true, totalCents: true, recipientCount: true },
        });
        if (!existing) {
          return { kind: 'NOT_FOUND' as const };
        }
        // Transición atómica condicional EXPORTED -> PAID (evita doble PAID/log concurrente).
        const claimed = await tx.affiliatePayoutBatch.updateMany({
          where: { id: existing.id, status: 'EXPORTED' },
          data: { status: 'PAID', paidAt: new Date(), paidBy: 'ADMIN' },
        });
        if (claimed.count === 0) {
          return { kind: 'ALREADY_PAID' as const };
        }

        await tx.affiliateOrderAttribution.updateMany({
          where: { payoutBatchId: existing.id },
          data: { status: 'PAID_LOCKED', lockedAt: new Date(), lockedBy: 'ADMIN' },
        });
        await tx.affiliateActivityLog.create({
          data: {
            action: 'PAYOUT_BATCH_PAID',
            actor: 'ADMIN',
            traceId,
            summary: `Lote ${existing.batchNumber} confirmado PAID (${existing.totalCents} cts · ${existing.recipientCount} beneficiarios).`,
          },
        });

        return { kind: 'PAID' as const, batch: existing };
      },
      { isolationLevel: 'Serializable' },
    );

    if (markPaidOutcome.kind === 'NOT_FOUND') {
      return NextResponse.json(
        { ok: false, errorCode: 'NO_ELIGIBLE_PAYOUTS', error: 'Lote no encontrado.', traceId },
        { status: 400 },
      );
    }
    if (markPaidOutcome.kind === 'ALREADY_PAID') {
      return NextResponse.json(
        { ok: false, errorCode: 'BATCH_ALREADY_PAID', error: 'El lote ya estaba marcado como PAID.', traceId },
        { status: 409 },
      );
    }

    return NextResponse.json(
      {
        ok: true,
        batchId: markPaidOutcome.batch.id,
        recipientCount: markPaidOutcome.batch.recipientCount,
        totalCents: markPaidOutcome.batch.totalCents,
        traceId,
      },
      { status: 200 },
    );
  }

  if (input.mode === 'PREVIEW') {
    let candidates: SepaBatchCandidate[] = [];
    try {
      candidates = await loadGroupedCandidates();
    } catch {
      candidates = [];
    }
    const { eligible, rejected } = filterEligibleSepaCandidates(candidates);
    const totalEligibleCents = eligible.reduce((s, c) => s + c.amountCents, 0);
    return NextResponse.json(
      {
        ok: true,
        batchId: 'preview',
        recipientCount: eligible.length,
        totalCents: totalEligibleCents,
        rejectedCount: rejected.length,
        traceId,
      },
      { status: 200 },
    );
  }

  const year = Number(executionDate.slice(0, 4));
  let createdBatch: {
    id: string;
    recipientCount: number;
    totalCents: number;
    xmlFilename: string;
  } | null = null;

  try {
    createdBatch = await prisma.$transaction(
      async (tx) => {
        const candidates = await loadGroupedCandidates(tx);
        const { eligible } = filterEligibleSepaCandidates(candidates);
        if (eligible.length === 0) {
          return null;
        }

        const countThisYear = await tx.affiliatePayoutBatch.count();
        const batchNumber = `SEPA-${year}-${String(countThisYear + 1).padStart(4, '0')}`;
        const xmlFilename = `ear-sepa-${batchNumber.toLowerCase()}.xml`;

        const lines = eligible.map((e, idx) => {
          const invoiceNum = formatSelfInvoiceNumber(year, countThisYear * 100 + idx + 1);
          return {
            endToEndId: `${batchNumber}-${idx + 1}`,
            creditorName: e.legalName,
            creditorIban: e.ibanRaw,
            creditorBic: e.bic,
            amountCents: e.amountCents,
            remittanceInfo: `Liquidacion afiliados ${invoiceNum}`,
            affiliateId: e.affiliateId,
            attributionIds: e.attributionIds,
            invoiceNum,
          };
        });

        const xmlRes = buildSepaPain001Xml({
          msgId: batchNumber,
          executionDate,
          debtorName: EAR_DEBTOR_NAME,
          debtorIban: EAR_DEBTOR_IBAN,
          debtorBic: EAR_DEBTOR_BIC,
          items: lines,
        });

        const batch = await tx.affiliatePayoutBatch.create({
          data: {
            batchNumber,
            selfInvoicePrefix: `LIQ-${year}`,
            status: 'EXPORTED',
            executionDate,
            recipientCount: xmlRes.nbOfTxs,
            totalCents: xmlRes.totalCents,
            xmlFilename,
            xmlSha256: xmlRes.sha256,
            xmlPayload: xmlRes.xml,
            createdBy: 'ADMIN',
          },
        });

        for (const line of lines) {
          // Reserva atómica: exige payoutBatchId IS NULL y status APPROVED, abortando si hubo colisión.
          const reserved = await tx.affiliateOrderAttribution.updateMany({
            where: {
              id: { in: [...line.attributionIds] },
              payoutBatchId: null,
              status: 'APPROVED',
            },
            data: { payoutBatchId: batch.id, selfInvoiceNumber: line.invoiceNum },
          });
          if (reserved.count !== line.attributionIds.length) {
            throw new SepaBatchConflictError(
              'ATTRIBUTIONS_ALREADY_RESERVED',
              'Conflicto concurrente: alguna atribución ya fue reservada en otra remesa SEPA.',
            );
          }
        }

        await tx.affiliateActivityLog.create({
          data: {
            action: 'PAYOUT_BATCH_EXPORTED',
            actor: 'ADMIN',
            traceId,
            summary: `Remesa SEPA ${batchNumber} generada (${xmlRes.nbOfTxs} pagos · ${xmlRes.totalCents} cts · sha=${xmlRes.sha256.slice(0, 12)}).`,
          },
        });

        return batch;
      },
      { isolationLevel: 'Serializable' },
    );
  } catch (err: unknown) {
    if (err instanceof SepaBatchConflictError) {
      return NextResponse.json(
        { ok: false, errorCode: err.errorCode, error: err.message, traceId },
        { status: 409 },
      );
    }
    const prismaCode =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    if (prismaCode === 'P2034') {
      return NextResponse.json(
        {
          ok: false,
          errorCode: 'BATCH_CONFLICT_RETRY',
          error: 'Conflicto de serialización en remesa SEPA concurrente. Reintenta la operación.',
          traceId,
        },
        { status: 409 },
      );
    }
    throw err;
  }

  if (!createdBatch) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'NO_ELIGIBLE_PAYOUTS',
        error: '0 afiliados cumplen simultáneamente KYC, NIF/CIF verificado, IBAN válido, sin freeze ni clawbacks y >= 50,00 €.',
        traceId,
      },
      { status: 400 },
    );
  }

  return NextResponse.json(
    {
      ok: true,
      batchId: createdBatch.id,
      recipientCount: createdBatch.recipientCount,
      totalCents: createdBatch.totalCents,
      xmlFilename: createdBatch.xmlFilename,
      traceId,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
}
