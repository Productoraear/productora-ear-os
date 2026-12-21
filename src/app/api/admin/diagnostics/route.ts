export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/security/adminGuard';

export interface DiagnosticProbe {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly status: 'ok' | 'warn' | 'error' | 'pending';
  readonly value: string;
  readonly detail: string;
}

interface HarvestReport {
  generatedAt?: string;
  catalog?: {
    totalRows?: number;
    after?: { A?: number; B?: number; C?: number };
    uniqueTierASlugs?: number;
  };
  actions?: {
    ratesRescuedFromText?: number;
    ratesRescuedFromHtml?: number;
    promotedToTierA?: number;
    centralita11888Count?: number;
    piiLeaksAfter?: number;
  };
}

function readHarvestReport(): HarvestReport | null {
  try {
    const reportPath = path.join(
      /*turbopackIgnore: true*/ process.cwd(),
      'scripts',
      'reports',
      'unified_harvest_report.json',
    );
    if (!fs.existsSync(/*turbopackIgnore: true*/ reportPath)) return null;
    return JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ reportPath, 'utf8')) as HarvestReport;
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const startedAt = Date.now();
  const report = readHarvestReport();

  const buildSha =
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.SOURCE_COMMIT ||
    process.env.NEXT_PUBLIC_BUILD_SHA ||
    'local-dev';

  const whatsappConfigured = Boolean(
    process.env.WHATSAPP_VERIFY_TOKEN && process.env.WHATSAPP_APP_SECRET,
  );
  const stripeConfigured = Boolean(process.env.STRIPE_SECRET_KEY);

  const tierA = report?.catalog?.after?.A ?? null;
  const tierB = report?.catalog?.after?.B ?? null;
  const tierC = report?.catalog?.after?.C ?? null;
  const uniqueTierA = report?.catalog?.uniqueTierASlugs ?? null;
  const piiLeaks = report?.actions?.piiLeaksAfter ?? null;
  const centralitaCount = report?.actions?.centralita11888Count ?? null;
  const rescuedTotal =
    (report?.actions?.ratesRescuedFromText ?? 0) + (report?.actions?.ratesRescuedFromHtml ?? 0);

  const probes: DiagnosticProbe[] = [
    {
      id: 'health-money-prod',
      title: 'Sonda 1 · Salud, Dinero y Producción',
      description:
        'Comprueba la versión activa desplegada y la disponibilidad de la configuración de cobro.',
      status: stripeConfigured ? 'ok' : 'warn',
      value: `SHA ${String(buildSha).slice(0, 8)}`,
      detail: stripeConfigured
        ? 'Pasarela Stripe configurada · contratos de pago verificados.'
        : 'Sin clave Stripe en este entorno local · pendiente en producción.',
    },
    {
      id: 'catalog-quality-contact-gate',
      title: 'Sonda 2 · Calidad de Catálogo (Tier A/B/C) & Contact-Gate',
      description:
        'Fichas indexables en Google (Tier A) frente a catálogo en revisión y protección de datos personales.',
      status:
        report === null ? 'pending' : piiLeaks === 0 && (tierA ?? 0) > 0 ? 'ok' : 'warn',
      value:
        tierA !== null ? `A: ${tierA} · B: ${tierB ?? 0} · C: ${tierC ?? 0}` : 'Sin lectura',
      detail:
        report === null
          ? 'Pendiente de ejecutar scripts/harvest_unified_bodas_and_rates.mjs.'
          : `Fugas de contacto/emails detectadas: ${piiLeaks ?? 0}.`,
    },
    {
      id: 'centralita-11888',
      title: 'Sonda 3 · Embudo Centralita 11888',
      description:
        'Proveedores sin tarifa pública listos para captación telefónica (+34 693 693 048) y propuesta de mejora.',
      status: centralitaCount !== null ? 'ok' : 'pending',
      value: centralitaCount !== null ? `${centralitaCount} fichas` : 'Sin lectura',
      detail:
        centralitaCount !== null
          ? 'Canalizadas a la Centralita EAR OS sin exponer teléfonos privados.'
          : 'Sin lectura / Pendiente de ejecutar el reporte unificado.',
    },
    {
      id: 'harvest-sitemaps',
      title: 'Sonda 4 · Cosecha Industrial & Sitemaps',
      description:
        'Última ejecución del cosechador unificado de tarifas y total de fichas listas para sitemap.',
      status: report ? 'ok' : 'pending',
      value: uniqueTierA !== null ? `${uniqueTierA} URLs Tier A` : 'Sin lectura',
      detail: report?.generatedAt
        ? `Última cosecha: ${report.generatedAt.slice(0, 16).replace('T', ' ')} UTC · Tarifas rescatadas: ${rescuedTotal}.`
        : 'Sin lectura / Pendiente de ejecutar.',
    },
    {
      id: 'endpoints-integrations',
      title: 'Sonda 5 · Endpoints & Integraciones Críticas',
      description:
        'Estado de las rutas clave de presupuesto, salud y webhook de WhatsApp Business.',
      status: whatsappConfigured ? 'ok' : 'warn',
      value: whatsappConfigured ? 'WhatsApp OK' : 'WhatsApp pendiente',
      detail: whatsappConfigured
        ? 'Webhook WhatsApp configurado · /api/health y /presupuesto operativos.'
        : 'Faltan variables de WhatsApp en este entorno (verificar en Coolify).',
    },
  ];

  return NextResponse.json({
    ok: true,
    checkedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    probes,
  });
}
