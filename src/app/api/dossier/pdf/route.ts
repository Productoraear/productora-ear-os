import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import type Stripe from 'stripe';
import { STRIPE_MASTER_CATALOG } from '@/config/stripe-products';
import { PriceLockEngine } from '@/features/finance/services/PriceLockEngine';
import { getStripe } from '@/lib/payments';
import { CENTRALITA } from '@/lib/phone-constants';
import { prisma } from '@/lib/prisma';
import {
  PresupuestoApiErrorSchema,
  type PresupuestoErrorCode,
} from '@/lib/schemas/presupuesto-contract';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const SMOKE_TEST_AMOUNT_CENTS = STRIPE_MASTER_CATALOG.ARTIST_VERIFICATION.unitAmountCents;

function paymentError(
  status: 401 | 403 | 503,
  errorCode: PresupuestoErrorCode,
  error: string,
  traceId: string
): NextResponse {
  const payload = PresupuestoApiErrorSchema.parse({
    ok: false,
    errorCode,
    error,
    traceId,
  });
  return NextResponse.json(payload, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

function isIsolatedSmokeTest(session: Stripe.Checkout.Session, amountCents: number): boolean {
  const metadata = session.metadata ?? {};
  const declaresSmokeTest =
    metadata.mode === 'SMOKE_TEST' || metadata.tipo === 'SMOKE_TEST_LOCK';
  if (!declaresSmokeTest) return false;
  if (session.livemode) return false;
  return amountCents === SMOKE_TEST_AMOUNT_CENTS;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function purgeInternalJargon(text: string): string {
  return text
    .replace(/s-class/gi, 'Oficial')
    .replace(/12\s*w\s*\/\s*pax/gi, 'potencia acústica homologada')
    .replace(/w\s*\/\s*pax/gi, 'potencia acústica')
    .replace(/\bsplit\s+soberano\b/gi, 'remuneración regularizada')
    .replace(/\bsplit\b/gi, 'reparto')
    .replace(/caja\s+negra/gi, 'configuración guiada')
    .replace(/hub\s+m[eé]ntrida/gi, 'base operativa')
    .replace(/pending_ack/gi, 'pendiente de confirmación')
    .replace(/\bssot\b/gi, 'tarifa oficial')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function safeDisplay(raw: string): string {
  return escapeHtml(purgeInternalJargon(raw));
}

interface VerifiedDossierSource {
  service: string;
  location: string;
  eventDate: string;
  baseEur: number;
  vatEur: number;
  totalEur: number;
  depositEur: number;
  pax: number;
  clientName: string;
  cpv: string;
  dir3: string;
  isB2G: boolean;
  isSigned: boolean;
  signer: string;
  sigId: string;
  sigDate: string;
  hashOverride?: string;
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const traceId = randomUUID();
  const { searchParams } = new URL(req.url);

  const token = (searchParams.get('token') ?? '').trim();
  const sessionId = (
    searchParams.get('session_id') ??
    searchParams.get('sessionId') ??
    ''
  ).trim();
  const sigId = (searchParams.get('sigId') ?? '').trim();
  const signedParam = searchParams.get('signed') === 'true';

  if (!token && !sessionId && !(sigId && signedParam)) {
    return paymentError(
      401,
      'PAYMENT_REQUIRED',
      'La descarga del dossier oficial requiere una reserva pagada y aprobada o un contrato firmado.',
      traceId
    );
  }

  const rawService =
    searchParams.get('service') ||
    searchParams.get('objeto') ||
    'Producción Técnica Audiovisual y Actuación Musical';
  const rawLocation =
    searchParams.get('location') || searchParams.get('municipio') || 'Madrid';
  const rawDate =
    searchParams.get('date') ||
    new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];
  const rawTotal = Number(searchParams.get('total') || searchParams.get('presupuesto')) || 1240;
  const rawPax = Number(searchParams.get('pax')) || 150;
  const rawClientName =
    searchParams.get('client') || searchParams.get('municipio') || 'Dirección de Contratación';
  const rawCpv =
    searchParams.get('cpv') || '92300000-4 (Servicios de Espectáculos y Técnicos)';
  const rawDir3 = searchParams.get('dir3') || 'L01451688';
  const rawIsB2G =
    searchParams.get('b2g') === 'true' ||
    Boolean(searchParams.get('municipio')) ||
    Boolean(searchParams.get('cpv'));
  const rawSigner = searchParams.get('signer') || '';
  const rawSigDate = searchParams.get('sigDate') || '';

  let verifiedSource: VerifiedDossierSource | null = null;

  try {
    if (token) {
      const proposal = await prisma.proposal.findUnique({
        where: { token },
        include: { lines: { orderBy: { order: 'asc' } } },
      });

      if (!proposal) {
        return paymentError(
          401,
          'PAYMENT_REQUIRED',
          'El enlace del presupuesto no corresponde a ninguna reserva verificada.',
          traceId
        );
      }

      if (proposal.status !== 'pagado_aprobado') {
        return paymentError(
          403,
          'PAYMENT_REQUIRED',
          'La descarga del dossier con marca Productora EAR permanece bloqueada hasta confirmar el pago y aprobación.',
          traceId
        );
      }

      let metaPax = rawPax;
      let metaIsB2g = rawIsB2G;
      let metaDir3 = rawDir3;
      let metaHash = proposal.token;
      if (proposal.replyText) {
        try {
          const meta = JSON.parse(proposal.replyText) as Record<string, unknown>;
          if (typeof meta.pax === 'number' && Number.isFinite(meta.pax)) {
            metaPax = Math.max(1, Math.round(meta.pax));
          }
          if (meta.roleContext === 'b2g') {
            metaIsB2g = true;
          }
          if (meta.b2g && typeof meta.b2g === 'object') {
            const b2gObj = meta.b2g as Record<string, unknown>;
            if (typeof b2gObj.dir3Code === 'string' && b2gObj.dir3Code.trim().length > 0) {
              metaDir3 = b2gObj.dir3Code.trim();
            }
          }
          if (
            typeof meta.linkedPriceLockHash === 'string' &&
            meta.linkedPriceLockHash.trim().length > 0
          ) {
            metaHash = meta.linkedPriceLockHash.trim();
          }
        } catch {
          // Ignore malformed replyText
        }
      }

      const lineSummary =
        proposal.lines.length > 0
          ? proposal.lines.map((l) => l.description).join(' · ')
          : proposal.title;

      verifiedSource = {
        service: lineSummary,
        location: proposal.location,
        eventDate: proposal.eventDate.toISOString().slice(0, 10),
        baseEur: Math.round(proposal.baseCents) / 100,
        vatEur: Math.round(proposal.taxCents) / 100,
        totalEur: Math.round(proposal.totalCents) / 100,
        depositEur: Math.round(proposal.costCents) / 100,
        pax: metaPax,
        clientName: metaIsB2g ? `Entidad Contratante (${proposal.location})` : 'Cliente Confirmado',
        cpv: rawCpv,
        dir3: metaDir3,
        isB2G: metaIsB2g,
        isSigned: signedParam,
        signer: rawSigner,
        sigId,
        sigDate: rawSigDate,
        hashOverride: metaHash,
      };
    } else if (sessionId) {
      const ledger = await prisma.commissionLedger.findUnique({
        where: { reference: sessionId },
        select: { status: true, amount: true, description: true },
      });

      if (ledger && ledger.status === 'PAID') {
        verifiedSource = {
          service: rawService,
          location: rawLocation,
          eventDate: rawDate,
          baseEur: rawTotal,
          vatEur: Math.round(rawTotal * 0.21 * 100) / 100,
          totalEur: Math.round(rawTotal * 1.21 * 100) / 100,
          depositEur: 100,
          pax: rawPax,
          clientName: rawClientName,
          cpv: rawCpv,
          dir3: rawDir3,
          isB2G: rawIsB2G,
          isSigned: signedParam,
          signer: rawSigner,
          sigId,
          sigDate: rawSigDate,
          hashOverride: sessionId,
        };
      } else {
        let stripeSession: Stripe.Checkout.Session | null = null;
        try {
          stripeSession = await getStripe().checkout.sessions.retrieve(sessionId);
        } catch {
          stripeSession = null;
        }

        if (!stripeSession) {
          return paymentError(
            403,
            'PAYMENT_REQUIRED',
            'No se pudo verificar el pago de la sesión indicada.',
            traceId
          );
        }

        const paidCents = stripeSession.amount_total ?? 0;
        if (
          stripeSession.payment_status !== 'paid' ||
          isIsolatedSmokeTest(stripeSession, paidCents)
        ) {
          return paymentError(
            403,
            'PAYMENT_REQUIRED',
            'La sesión de pago no consta como liquidada y confirmada.',
            traceId
          );
        }

        verifiedSource = {
          service: rawService,
          location: stripeSession.metadata?.municipio || rawLocation,
          eventDate: stripeSession.metadata?.fecha || stripeSession.metadata?.eventDate || rawDate,
          baseEur: rawTotal,
          vatEur: Math.round(rawTotal * 0.21 * 100) / 100,
          totalEur: Math.round(rawTotal * 1.21 * 100) / 100,
          depositEur: Math.round(paidCents) / 100,
          pax: rawPax,
          clientName: rawClientName,
          cpv: rawCpv,
          dir3: rawDir3,
          isB2G: rawIsB2G,
          isSigned: signedParam,
          signer: rawSigner,
          sigId,
          sigDate: rawSigDate,
          hashOverride: stripeSession.metadata?.priceLockHash || stripeSession.id,
        };
      }
    } else if (sigId && signedParam) {
      const contract = await prisma.smartContract.findFirst({
        where: {
          stripeSessionId: sigId,
          status: 'SIGNED_AND_SEALED',
        },
        select: { id: true, title: true, deposit: true, signedAt: true },
      });

      if (!contract) {
        return paymentError(
          403,
          'PAYMENT_REQUIRED',
          'La firma electrónica indicada no consta sellada en el registro oficial.',
          traceId
        );
      }

      verifiedSource = {
        service: contract.title || rawService,
        location: rawLocation,
        eventDate: rawDate,
        baseEur: rawTotal,
        vatEur: Math.round(rawTotal * 0.21 * 100) / 100,
        totalEur: Math.round(rawTotal * 1.21 * 100) / 100,
        depositEur: typeof contract.deposit === 'number' ? contract.deposit : 100,
        pax: rawPax,
        clientName: rawClientName,
        cpv: rawCpv,
        dir3: rawDir3,
        isB2G: rawIsB2G,
        isSigned: true,
        signer: rawSigner || 'Entidad Firmante Verificada',
        sigId,
        sigDate: contract.signedAt?.toISOString() ?? rawSigDate,
        hashOverride: sigId,
      };
    }
  } catch (dbErr: unknown) {
    console.error(
      '[DOSSIER_PDF_GATE]',
      traceId,
      dbErr instanceof Error ? dbErr.message : 'UNKNOWN'
    );
    return paymentError(
      503,
      'SERVICE_UNAVAILABLE',
      'No se pudo validar la credencial del dossier en este momento.',
      traceId
    );
  }

  if (!verifiedSource) {
    return paymentError(
      401,
      'PAYMENT_REQUIRED',
      'Credencial insuficiente para descargar el dossier oficial.',
      traceId
    );
  }

  let quote: ReturnType<typeof PriceLockEngine.generateQuote>;
  try {
    quote = PriceLockEngine.generateQuote({
      serviceName: purgeInternalJargon(verifiedSource.service),
      location: verifiedSource.location,
      eventDate: verifiedSource.eventDate,
      baseAmount: verifiedSource.baseEur,
      depositAmount: verifiedSource.depositEur > 0 ? verifiedSource.depositEur : undefined,
      pax: verifiedSource.pax,
      clientName: verifiedSource.clientName,
      isB2G: verifiedSource.isB2G,
    });
  } catch (error: unknown) {
    console.error(
      'DOSSIER_PDF_ERROR:',
      traceId,
      error instanceof Error ? error.message : 'UNKNOWN'
    );
    return paymentError(
      503,
      'SERVICE_UNAVAILABLE',
      'No se pudo generar el dossier oficial.',
      traceId
    );
  }

  const displaySubtotal = token ? verifiedSource.baseEur : quote.pricing.subtotal;
  const displayVat = token ? verifiedSource.vatEur : quote.pricing.vatAmount;
  const displayTotal = token ? verifiedSource.totalEur : quote.pricing.totalAmount;
  const displayDeposit =
    verifiedSource.depositEur > 0 ? verifiedSource.depositEur : quote.pricing.depositRequired;
  const sealHash = verifiedSource.hashOverride || quote.hash;

  const html = `
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>Dossier ${verifiedSource.isB2G ? 'Técnico LCSP Art. 118' : 'Oficial Confirmado'} | Productora EAR</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Montserrat:wght@300;400;600;800;900&family=JetBrains+Mono:wght@400;700&display=swap');

    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    body {
      font-family: 'Montserrat', sans-serif;
      background-color: #050505;
      color: #ffffff;
      padding: 40px;
      line-height: 1.5;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .container {
      max-width: 820px;
      margin: 0 auto;
      border: 2px solid #FFEEC8;
      border-radius: 24px;
      padding: 40px;
      background: linear-gradient(180deg, #0d0d0d 0%, #050505 100%);
      box-shadow: 0 0 50px rgba(236, 182, 19, 0.15);
      position: relative;
    }

    .watermark {
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%) rotate(-30deg);
      font-size: 90px;
      font-weight: 900;
      color: rgba(236, 182, 19, 0.03);
      pointer-events: none;
      z-index: 0;
      text-transform: uppercase;
      white-space: nowrap;
    }

    header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid rgba(236, 182, 19, 0.3);
      padding-bottom: 25px;
      margin-bottom: 30px;
      position: relative;
      z-index: 1;
    }

    .brand h1 {
      font-size: 24px;
      font-weight: 900;
      color: #FFEEC8;
      letter-spacing: 2px;
      text-transform: uppercase;
    }

    .brand p {
      font-size: 11px;
      color: #888888;
      font-family: 'JetBrains Mono', monospace;
    }

    .badge {
      background: rgba(236, 182, 19, 0.1);
      border: 1px solid #FFEEC8;
      color: #FFEEC8;
      padding: 6px 14px;
      border-radius: 100px;
      font-size: 10px;
      font-family: 'JetBrains Mono', monospace;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 1px;
    }

    .section-title {
      font-size: 12px;
      color: #FFEEC8;
      font-family: 'JetBrains Mono', monospace;
      text-transform: uppercase;
      letter-spacing: 1.5px;
      margin-bottom: 12px;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 16px;
      margin-bottom: 25px;
      position: relative;
      z-index: 1;
    }

    .card {
      background: rgba(255, 255, 255, 0.02);
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 16px;
      padding: 16px;
    }

    .card h3 {
      font-size: 10px;
      color: #777;
      text-transform: uppercase;
      margin-bottom: 6px;
      font-family: 'JetBrains Mono', monospace;
    }

    .card p {
      font-size: 14px;
      font-weight: 700;
      color: #fff;
    }

    .table-container {
      margin-bottom: 25px;
      position: relative;
      z-index: 1;
    }

    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
    }

    th {
      text-align: left;
      padding: 10px 14px;
      background: rgba(236, 182, 19, 0.08);
      color: #FFEEC8;
      font-family: 'JetBrains Mono', monospace;
      font-weight: 700;
      text-transform: uppercase;
      font-size: 10px;
    }

    td {
      padding: 12px 14px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.05);
      color: #ccc;
    }

    .total-row {
      font-size: 14px;
      font-weight: 800;
      color: #FFEEC8;
      background: rgba(236, 182, 19, 0.05);
    }

    .ods-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
      margin-bottom: 25px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 10px;
    }

    .ods-card {
      padding: 10px;
      border-radius: 10px;
      background: rgba(255, 255, 255, 0.02);
      border: 1px solid rgba(255, 255, 255, 0.05);
      color: #bbb;
    }
    .ods-card strong {
      color: #FFEEC8;
      display: block;
      margin-bottom: 4px;
    }

    .signatures {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 30px;
      margin-top: 30px;
      padding-top: 20px;
      border-top: 1px dashed rgba(255, 255, 255, 0.15);
      position: relative;
      z-index: 1;
    }

    .signature-box {
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 12px;
      padding: 15px;
      min-height: 90px;
      background: rgba(0, 0, 0, 0.4);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }

    .signature-box span {
      font-size: 10px;
      color: #666;
      font-family: 'JetBrains Mono', monospace;
      text-transform: uppercase;
    }

    .hash-seal {
      margin-top: 20px;
      padding: 12px;
      background: rgba(0, 0, 0, 0.6);
      border: 1px solid rgba(236, 182, 19, 0.3);
      border-radius: 12px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 10px;
      color: #FFEEC8;
      text-align: center;
      position: relative;
      z-index: 1;
    }

    .no-print {
      margin-top: 30px;
      text-align: center;
    }

    .btn-print {
      background: #FFEEC8;
      color: #000;
      border: none;
      padding: 12px 28px;
      font-weight: 800;
      font-size: 12px;
      border-radius: 12px;
      cursor: pointer;
      font-family: 'Montserrat', sans-serif;
      text-transform: uppercase;
      letter-spacing: 1px;
    }

    @media print {
      body {
        background: #000;
        padding: 0;
      }
      .no-print {
        display: none;
      }
      .container {
        border: none;
        box-shadow: none;
        padding: 20px;
      }
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="watermark">${verifiedSource.isB2G ? 'LCSP ART. 118' : 'PRODUCTORA EAR'}</div>

    <header>
      <div class="brand">
        <h1>PRODUCTORA EAR</h1>
        <p>QUALITY VIP SOLUTIONS, SL · NIF: B87910311 · ROLECE Inscrito</p>
        <p>Central de Producción y Despacho: ${CENTRALITA.display}</p>
      </div>
      <div class="badge">
        ${verifiedSource.isB2G ? 'Adjudicación Directa Art. 118 LCSP' : 'Reserva Confirmada · Price-Lock SHA-256'}
      </div>
    </header>

    <div class="section-title">01. Identificación y Parámetros del Expediente</div>
    <div class="grid">
      <div class="card">
        <h3>${verifiedSource.isB2G ? 'Órgano de Contratación / Municipio' : 'Cliente / Entidad'}</h3>
        <p>${safeDisplay(quote.client.name)}</p>
      </div>
      <div class="card">
        <h3>Ubicación / Sede</h3>
        <p>${safeDisplay(quote.client.location)}</p>
      </div>
      <div class="card">
        <h3>Fecha de Ejecución Prevista</h3>
        <p>${safeDisplay(quote.client.eventDate)}</p>
      </div>
      <div class="card">
        <h3>${verifiedSource.isB2G ? 'Código CPV Oficial' : 'Aforo y Potencia Acústica Recomendada'}</h3>
        <p>${verifiedSource.isB2G ? safeDisplay(verifiedSource.cpv) : `${quote.technicalSpecs.pax} PAX · ${quote.technicalSpecs.acousticWatts} W RMS orientativos`}</p>
      </div>
    </div>

    ${verifiedSource.isB2G ? `
    <div class="section-title">02. Marco Legal &amp; Alineación ODS Agenda 2030</div>
    <div class="ods-grid">
      <div class="ods-card">
        <strong>ODS 3: Salud y Bienestar</strong>
        Protocolo VIMUME de estimulación neuroacústica (&lt;75 dB) para residencias y mayores.
      </div>
      <div class="ods-card">
        <strong>ODS 8: Trabajo Decente</strong>
        Contratación directa 100% regularizada en Régimen de Artistas y liquidación transparente.
      </div>
      <div class="ods-card">
        <strong>ODS 11: Ciudades Sostenibles</strong>
        Dinamización cultural territorial y vertebración rural en municipios.
      </div>
    </div>
    ` : ''}

    <div class="section-title">${verifiedSource.isB2G ? '03' : '02'}. Configuración Técnica &amp; Rider Homologado</div>
    <div class="card" style="margin-bottom: 25px;">
      <h3>Equipamiento Audiovisual &amp; Póliza de Cobertura</h3>
      <p style="font-size: 13px; font-weight: 500; color: #ddd; margin-bottom: 8px;">
        ${safeDisplay(quote.technicalSpecs.riderSummary)}
      </p>
      <p style="font-size: 11px; color: #FFEEC8; font-family: 'JetBrains Mono', monospace;">
        ✓ ${safeDisplay(quote.technicalSpecs.warranty)}
      </p>
    </div>

    <div class="section-title">${verifiedSource.isB2G ? '04' : '03'}. Liquidación Económica &amp; Memoria Justificativa</div>
    <div class="table-container card" style="padding: 0; overflow: hidden;">
      <table>
        <thead>
          <tr>
            <th>Objeto del Servicio</th>
            <th>Base Imponible</th>
            <th>IVA (21%)</th>
            <th>Total Liquidable (€)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>${safeDisplay(verifiedSource.service)}</td>
            <td>${displaySubtotal.toFixed(2)} €</td>
            <td>${displayVat.toFixed(2)} €</td>
            <td>${displayTotal.toFixed(2)} €</td>
          </tr>
          <tr class="total-row">
            <td colspan="3">${verifiedSource.isB2G ? 'IMPORTE TOTAL CONTRATO MENOR (ART. 118 LCSP)' : 'DEPÓSITO DE BLOQUEO DE FECHA CONFIRMADO'}</td>
            <td>${verifiedSource.isB2G ? `${displayTotal.toFixed(2)} €` : `${displayDeposit.toFixed(2)} €`}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="hash-seal">
      SELLO CRIPTOGRÁFICO: ${safeDisplay(sealHash)}<br>
      TRAZA: ${traceId} · ${verifiedSource.isB2G ? `EXPEDIENTE DIR3: ${safeDisplay(verifiedSource.dir3)}` : 'VERIFICACIÓN OFICIAL DE RESERVA'}
    </div>

    <div class="signatures">
      <div class="signature-box">
        <span>Por la Dirección Técnica (Productora EAR):</span>
        <div style="font-size: 11px; font-weight: 700; color: #FFEEC8;">
          Edwin Agudelo · Dirección General<br>
          <span style="font-size: 9px; color: #888;">Certificado Digital Emitido / FacturaE FACe</span>
        </div>
      </div>
      <div class="signature-box" style="${verifiedSource.isSigned ? 'border-color: #10b981; background: rgba(16, 185, 129, 0.08);' : ''}">
        <span>Por la Entidad ${verifiedSource.isB2G ? 'Municipal' : 'Contratante'} / Firma Digital:</span>
        ${verifiedSource.isSigned ? `
          <div style="font-size: 11px; font-weight: 700; color: #10b981;">
            ✓ FIRMADO DIGITALMENTE: ${safeDisplay(verifiedSource.signer)}<br>
            <span style="font-size: 9px; color: #aaa; font-family: 'JetBrains Mono', monospace;">
              Ref: ${safeDisplay(verifiedSource.sigId)} · ${new Date(verifiedSource.sigDate || Date.now()).toLocaleString('es-ES')}<br>
              eIDAS (Reglamento UE 910/2014) · Verificado
            </span>
          </div>
        ` : `
          <div style="font-size: 11px; color: #aaa; border-bottom: 1px solid #333; padding-bottom: 4px;">
            Reserva Abonada y Aprobada · Dossier Oficial
          </div>
        `}
      </div>
    </div>

    <div class="no-print">
      <button class="btn-print" onclick="window.print()">Descargar e Imprimir Dossier Oficial</button>
    </div>
  </div>
</body>
</html>
  `;

  return new NextResponse(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-store',
    },
  });
}
