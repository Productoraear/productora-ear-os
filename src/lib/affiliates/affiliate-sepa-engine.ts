import { createHash } from 'node:crypto';
import { z } from 'zod';
import { MIN_PAYOUT_CENTS, validatePayoutIban } from './affiliate-pro-contracts';
import { evaluateIbanFreeze72h } from './affiliate-pro-engine';
import { isPayoutBlockedByClawback } from './affiliate-clawback-engine';

/**
 * RFC-005 · Bloque 8C.3 — Motor SEPA XML ISO 20022 (`pain.001.001.03`),
 * Gate Fiscal NIF/CIF/VAT y Autofacturación correlativa (`LIQ-YYYY-NNNNNN`).
 *
 * Invariantes:
 *  - Cero dependencias externas, cero `any`, céntimos enteros (`Math.round`).
 *  - Escapado XML estricto (`&`, `<`, `>`, `"`, `'`) anti-XML Injection.
 *  - HITL 0%: solo genera el fichero bancario y registra estado `EXPORTED` -> `PAID`.
 *    Ningún código ejecuta transferencias autónomas.
 */

export const CreatePayoutBatchSchema = z
  .object({
    schemaVersion: z.literal(1),
    mode: z.enum(['PREVIEW', 'GENERATE_SEPA_XML', 'MARK_PAID']),
    batchId: z.string().trim().min(3).max(64).optional(),
    executionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .strict();

export type CreatePayoutBatchInput = z.infer<typeof CreatePayoutBatchSchema>;

const NIF_LETTERS = 'TRWAGMYFPDXBNJZSQVHLCKE';
const CIF_LETTERS = 'JABCDEFGHI';

export function normalizeTaxId(raw: string): string {
  return raw.replace(/[\s.\-/]/g, '').toUpperCase();
}

/**
 * Valida DNI/NIE/CIF español (módulo 23 / algoritmo fiscal) o VAT intracomunitario EU básico.
 */
export function isValidTaxId(raw: string | null | undefined, country = 'ES'): boolean {
  if (!raw) return false;
  const doc = normalizeTaxId(raw);
  if (doc.length < 8 || doc.length > 15) return false;

  if (country.toUpperCase() === 'ES' || /^[0-9XYZABCDEFGHJNPQRSUVW]/.test(doc)) {
    if (/^\d{8}[A-Z]$/.test(doc)) {
      return doc[8] === NIF_LETTERS[Number(doc.slice(0, 8)) % 23];
    }
    if (/^[XYZ]\d{7}[A-Z]$/.test(doc)) {
      const prefixed = `${'XYZ'.indexOf(doc[0])}${doc.slice(1, 8)}`;
      return doc[8] === NIF_LETTERS[Number(prefixed) % 23];
    }
    if (/^[ABCDEFGHJNPQRSUVW]\d{7}[0-9A-J]$/.test(doc)) {
      const digits = doc.slice(1, 8).split('').map((c) => Number(c));
      let sum = 0;
      digits.forEach((d, idx) => {
        if (idx % 2 === 0) {
          const dbl = d * 2;
          sum += Math.floor(dbl / 10) + (dbl % 10);
        } else {
          sum += d;
        }
      });
      const control = (10 - (sum % 10)) % 10;
      const cc = doc[8];
      return cc === String(control) || cc === CIF_LETTERS[control];
    }
  }

  // VAT UE genérico (2 letras país + 6..12 alfanuméricos)
  return /^[A-Z]{2}[A-Z0-9]{6,12}$/.test(doc);
}

/** Escapado estricto XML 1.0 (anti-XML Injection). */
export function escapeXml(raw: string | null | undefined): string {
  const s = raw ?? '';
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Escapado estricto HTML para autofactura imprimible. */
export function escapeHtml(raw: string | null | undefined): string {
  return escapeXml(raw);
}

/** Formato correlativo `LIQ-YYYY-NNNNNN`. */
export function formatSelfInvoiceNumber(year: number, seq: number): string {
  const safeSeq = Math.max(1, Math.round(seq));
  return `LIQ-${year}-${String(safeSeq).padStart(6, '0')}`;
}

export interface SepaBatchCandidate {
  readonly affiliateId: string;
  readonly affiliateCode: string;
  readonly legalName: string;
  readonly taxId: string | null;
  readonly taxCountry: string;
  readonly taxIdVerified: boolean;
  readonly kycVerified: boolean;
  readonly ibanRaw: string;
  readonly bic: string;
  readonly ibanChangedAt: Date | null;
  readonly holdUntil: Date | null;
  readonly clawbackBalanceCents: number;
  readonly amountCents: number;
  readonly attributionIds: readonly string[];
}

export interface SepaEligibilityResult {
  readonly eligible: readonly SepaBatchCandidate[];
  readonly rejected: readonly { readonly affiliateCode: string; readonly reasons: readonly string[] }[];
}

/**
 * Aplica TODOS los candados de elegibilidad Nivel 5 antes de emitir remesa SEPA:
 * KYC + taxIdVerified + NIF/CIF/VAT válido + IBAN ISO 13616 + IBAN_FREEZE > 72h
 * + Escrow > 48h + clawbackBalanceCents === 0 (8C.1) + neto >= 5000 céntimos.
 */
export function filterEligibleSepaCandidates(
  candidates: readonly SepaBatchCandidate[],
  now: Date = new Date(),
): SepaEligibilityResult {
  const eligible: SepaBatchCandidate[] = [];
  const rejected: { affiliateCode: string; reasons: string[] }[] = [];

  for (const c of candidates) {
    const reasons: string[] = [];
    if (!c.kycVerified) reasons.push('KYC_PENDING');
    if (!c.taxIdVerified || !isValidTaxId(c.taxId, c.taxCountry)) reasons.push('TAX_ID_UNVERIFIED_OR_INVALID');
    if (!validatePayoutIban(c.ibanRaw).valid) reasons.push('INVALID_IBAN');
    if (evaluateIbanFreeze72h(c.ibanChangedAt, now).frozen) reasons.push('IBAN_FREEZE_72H');
    if (c.holdUntil && now.getTime() < c.holdUntil.getTime()) reasons.push('ESCROW_HOLD_ACTIVE');
    if (isPayoutBlockedByClawback(c.clawbackBalanceCents)) reasons.push('CLAWBACK_DEBT_ACTIVE');
    if (!Number.isInteger(c.amountCents) || c.amountCents < MIN_PAYOUT_CENTS) {
      reasons.push('BELOW_MIN_PAYOUT_50_EUR');
    }

    if (reasons.length === 0) {
      eligible.push(c);
    } else {
      rejected.push({ affiliateCode: c.affiliateCode, reasons });
    }
  }

  return { eligible, rejected };
}

export interface SepaLineItem {
  readonly endToEndId: string;
  readonly creditorName: string;
  readonly creditorIban: string;
  readonly creditorBic: string;
  readonly amountCents: number;
  readonly remittanceInfo: string;
}

export interface BuildSepaXmlResult {
  readonly xml: string;
  readonly sha256: string;
  readonly nbOfTxs: number;
  readonly totalCents: number;
  readonly ctrlSumEur: string;
}

function centsToEurFixed2(cents: number): string {
  return (Math.round(cents) / 100).toFixed(2);
}

/**
 * Genera XML ISO 20022 `pain.001.001.03` válido y determinista para banca europea.
 * `<NbOfTxs>` coincide exactamente con el número de `<CdtTrfTxInf>` y
 * `<CtrlSum>` coincide al céntimo con la suma de los `<InstdAmt>`.
 */
export function buildSepaPain001Xml(params: {
  readonly msgId: string;
  readonly executionDate: string; // YYYY-MM-DD
  readonly debtorName: string;
  readonly debtorIban: string;
  readonly debtorBic: string;
  readonly items: readonly SepaLineItem[];
  readonly createdAtIso?: string;
}): BuildSepaXmlResult {
  const nbOfTxs = params.items.length;
  const totalCents = params.items.reduce((sum, item) => sum + Math.round(item.amountCents), 0);
  const ctrlSumEur = centsToEurFixed2(totalCents);
  const creDtTm = (params.createdAtIso ?? new Date().toISOString()).replace(/\.\d{3}Z$/, 'Z');
  const safeDebtorIban = params.debtorIban.replace(/\s+/g, '').toUpperCase();
  const safeDebtorBic = params.debtorBic.replace(/\s+/g, '').toUpperCase();

  const txBlocks = params.items
    .map((item) => {
      const iban = item.creditorIban.replace(/\s+/g, '').toUpperCase();
      const bic = (item.creditorBic || 'NOTPROVIDED').replace(/\s+/g, '').toUpperCase();
      const amt = centsToEurFixed2(item.amountCents);
      return [
        '      <CdtTrfTxInf>',
        '        <PmtId>',
        `          <EndToEndId>${escapeXml(item.endToEndId.slice(0, 35))}</EndToEndId>`,
        '        </PmtId>',
        '        <Amt>',
        `          <InstdAmt Ccy="EUR">${amt}</InstdAmt>`,
        '        </Amt>',
        '        <CdtrAgt>',
        '          <FinInstnId>',
        `            <BIC>${escapeXml(bic)}</BIC>`,
        '          </FinInstnId>',
        '        </CdtrAgt>',
        '        <Cdtr>',
        `          <Nm>${escapeXml(item.creditorName.slice(0, 70))}</Nm>`,
        '        </Cdtr>',
        '        <CdtrAcct>',
        '          <Id>',
        `            <IBAN>${escapeXml(iban)}</IBAN>`,
        '          </Id>',
        '        </CdtrAcct>',
        '        <RmtInf>',
        `          <Ustrd>${escapeXml(item.remittanceInfo.slice(0, 140))}</Ustrd>`,
        '        </RmtInf>',
        '      </CdtTrfTxInf>',
      ].join('\n');
    })
    .join('\n');

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pain.001.001.03">',
    '  <CstmrCdtTrfInitn>',
    '    <GrpHdr>',
    `      <MsgId>${escapeXml(params.msgId.slice(0, 35))}</MsgId>`,
    `      <CreDtTm>${escapeXml(creDtTm)}</CreDtTm>`,
    `      <NbOfTxs>${nbOfTxs}</NbOfTxs>`,
    `      <CtrlSum>${ctrlSumEur}</CtrlSum>`,
    '      <InitgPty>',
    `        <Nm>${escapeXml(params.debtorName.slice(0, 70))}</Nm>`,
    '      </InitgPty>',
    '    </GrpHdr>',
    '    <PmtInf>',
    `      <PmtInfId>${escapeXml(`${params.msgId}-P1`.slice(0, 35))}</PmtInfId>`,
    '      <PmtMtd>TRF</PmtMtd>',
    '      <BtchBookg>true</BtchBookg>',
    `      <NbOfTxs>${nbOfTxs}</NbOfTxs>`,
    `      <CtrlSum>${ctrlSumEur}</CtrlSum>`,
    '      <PmtTpInf>',
    '        <SvcLvl>',
    '          <Cd>SEPA</Cd>',
    '        </SvcLvl>',
    '      </PmtTpInf>',
    `      <ReqdExctnDt>${escapeXml(params.executionDate)}</ReqdExctnDt>`,
    '      <Dbtr>',
    `        <Nm>${escapeXml(params.debtorName.slice(0, 70))}</Nm>`,
    '      </Dbtr>',
    '      <DbtrAcct>',
    '        <Id>',
    `          <IBAN>${escapeXml(safeDebtorIban)}</IBAN>`,
    '        </Id>',
    '      </DbtrAcct>',
    '      <DbtrAgt>',
    '        <FinInstnId>',
    `          <BIC>${escapeXml(safeDebtorBic)}</BIC>`,
    '        </FinInstnId>',
    '      </DbtrAgt>',
    '      <ChrgBr>SLEV</ChrgBr>',
    txBlocks,
    '    </PmtInf>',
    '  </CstmrCdtTrfInitn>',
    '</Document>',
  ].join('\n');

  const sha256 = createHash('sha256').update(xml).digest('hex');
  return { xml, sha256, nbOfTxs, totalCents, ctrlSumEur };
}

export function renderSelfBillingInvoiceHtml(params: {
  readonly batchNumber: string;
  readonly selfInvoiceNumber: string;
  readonly executionDate: string;
  readonly status: string;
  readonly issuerName: string;
  readonly recipientLegalName: string;
  readonly recipientTaxIdMasked: string;
  readonly lines: readonly { readonly orderId: string; readonly amountCents: number }[];
}): string {
  const totalCents = params.lines.reduce((s, l) => s + l.amountCents, 0);
  const rows = params.lines
    .map(
      (l) =>
        `<tr><td>${escapeHtml(l.orderId)}</td><td style="text-align:right">${escapeHtml(centsToEurFixed2(l.amountCents))} €</td></tr>`,
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Autofactura ${escapeHtml(params.selfInvoiceNumber)}</title>
  <style>
    body{font-family:system-ui,sans-serif;background:#fff;color:#111;max-width:760px;margin:32px auto;padding:24px}
    h1{font-size:20px;margin:0 0 8px}
    .meta{font-size:12px;color:#444;margin-bottom:20px}
    table{width:100%;border-collapse:collapse;margin-top:16px}
    th,td{border-bottom:1px solid #ddd;padding:8px;font-size:13px;text-align:left}
    .total{font-weight:700;font-size:15px}
  </style>
</head>
<body>
  <h1>Liquidación / Autofactura ${escapeHtml(params.selfInvoiceNumber)}</h1>
  <div class="meta">
    Lote SEPA: <strong>${escapeHtml(params.batchNumber)}</strong> · Fecha ejecución: ${escapeHtml(params.executionDate)} · Estado: ${escapeHtml(params.status)}<br/>
    Emisor: ${escapeHtml(params.issuerName)}<br/>
    Beneficiario: ${escapeHtml(params.recipientLegalName)} (${escapeHtml(params.recipientTaxIdMasked)})
  </div>
  <table>
    <thead><tr><th>Referencia de Pedido</th><th style="text-align:right">Comisión (EUR)</th></tr></thead>
    <tbody>${rows}</tbody>
    <tfoot><tr class="total"><td>Total liquidado</td><td style="text-align:right">${escapeHtml(centsToEurFixed2(totalCents))} €</td></tr></tfoot>
  </table>
</body>
</html>`;
}
