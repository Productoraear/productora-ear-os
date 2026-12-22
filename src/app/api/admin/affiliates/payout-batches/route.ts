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

async function loadGroupedCandidates(): Promise<SepaBatchCandidate[]> {
  const attrs = await prisma.affiliateOrderAttribution.findMany({
    where: { status: 'APPROVED', payoutBatchId: null },
    take: 2000,
  });

  const affiliateIds = [...new Set(attrs.map((a) => a.affiliateId).filter((id): id is string => Boolean(id)))];
  if (affiliateIds.length === 0) return [];

  const profiles = await prisma.affiliateProfile.findMany({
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

    const existing = await prisma.affiliatePayoutBatch.findUnique({
      where: { id: input.batchId },
      select: { id: true, status: true, batchNumber: true, totalCents: true, recipientCount: true },
    });
    if (!existing) {
      return NextResponse.json(
        { ok: false, errorCode: 'NO_ELIGIBLE_PAYOUTS', error: 'Lote no encontrado.', traceId },
        { status: 400 },
      );
    }
    if (existing.status === 'PAID') {
      return NextResponse.json(
        { ok: false, errorCode: 'BATCH_ALREADY_PAID', error: 'El lote ya estaba marcado como PAID.', traceId },
        { status: 409 },
      );
    }

    await prisma.$transaction([
      prisma.affiliatePayoutBatch.update({
        where: { id: existing.id },
        data: { status: 'PAID', paidAt: new Date(), paidBy: 'ADMIN' },
      }),
      prisma.affiliateOrderAttribution.updateMany({
        where: { payoutBatchId: existing.id },
        data: { status: 'PAID_LOCKED', lockedAt: new Date(), lockedBy: 'ADMIN' },
      }),
      prisma.affiliateActivityLog.create({
        data: {
          action: 'PAYOUT_BATCH_PAID',
          actor: 'ADMIN',
          traceId,
          summary: `Lote ${existing.batchNumber} confirmado PAID (${existing.totalCents} cts · ${existing.recipientCount} beneficiarios).`,
        },
      }),
    ]);

    return NextResponse.json(
      {
        ok: true,
        batchId: existing.id,
        recipientCount: existing.recipientCount,
        totalCents: existing.totalCents,
        traceId,
      },
      { status: 200 },
    );
  }

  let candidates: SepaBatchCandidate[] = [];
  try {
    candidates = await loadGroupedCandidates();
  } catch {
    candidates = [];
  }

  const { eligible, rejected } = filterEligibleSepaCandidates(candidates);
  const totalEligibleCents = eligible.reduce((s, c) => s + c.amountCents, 0);

  if (input.mode === 'PREVIEW') {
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

  if (eligible.length === 0) {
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

  const year = Number(executionDate.slice(0, 4));
  const countThisYear = await prisma.affiliatePayoutBatch.count();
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

  const created = await prisma.$transaction(
    async (tx) => {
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
        await tx.affiliateOrderAttribution.updateMany({
          where: { id: { in: [...line.attributionIds] } },
          data: { payoutBatchId: batch.id, selfInvoiceNumber: line.invoiceNum },
        });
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

  return NextResponse.json(
    {
      ok: true,
      batchId: created.id,
      recipientCount: created.recipientCount,
      totalCents: created.totalCents,
      xmlFilename: created.xmlFilename,
      traceId,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
}
