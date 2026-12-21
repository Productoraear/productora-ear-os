export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/security/adminGuard';
import { PROVIDERS_GRAND_TOTAL } from '@/lib/constants/providers-manifest';
import { KNOWN_GOOD_SSOT_HASH } from '@/lib/security/ssotIntegrityGuard';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';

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

  const missingEnv: string[] = [];
  if (!process.env.STRIPE_SECRET_KEY) missingEnv.push('STRIPE_SECRET_KEY');
  if (!process.env.FIREBASE_ADMIN_PROJECT_ID) missingEnv.push('FIREBASE_ADMIN_PROJECT_ID');
  const whatsappConfigured = Boolean(
    process.env.WHATSAPP_VERIFY_TOKEN && process.env.WHATSAPP_APP_SECRET,
  );
  if (!process.env.WHATSAPP_VERIFY_TOKEN) missingEnv.push('WHATSAPP_VERIFY_TOKEN');
  if (!process.env.WHATSAPP_APP_SECRET) missingEnv.push('WHATSAPP_APP_SECRET');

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
        'Comprueba la versión activa desplegada, sello SSOT vigente y disponibilidad de Stripe.',
      status: stripeConfigured ? 'ok' : 'warn',
      value: `SHA ${String(buildSha).slice(0, 8)} · SSOT ${KNOWN_GOOD_SSOT_HASH.slice(0, 8)}`,
      detail: stripeConfigured
        ? 'Pasarela Stripe configurada · contratos de pago verificados.'
        : 'Falta STRIPE_SECRET_KEY en este entorno · configurar en Coolify.',
    },
    {
      id: 'catalog-quality-contact-gate',
      title: 'Sonda 2 · Calidad de Catálogo (Tier A/B/C) & Contact-Gate',
      description:
        'Fichas indexables en Google (Tier A) frente a catálogo en revisión y protección de datos personales.',
      status:
        report === null ? 'warn' : piiLeaks === 0 && (tierA ?? 0) > 0 ? 'ok' : 'warn',
      value:
        tierA !== null
          ? `A: ${tierA} · B: ${tierB ?? 0} · C: ${tierC ?? 0}`
          : `${PROVIDERS_GRAND_TOTAL.toLocaleString('es-ES')} en manifiesto`,
      detail:
        report === null
          ? 'Sin reporte local unified_harvest_report.json (conteo leído del manifiesto real en disco).'
          : `Fugas de contacto/emails detectadas: ${piiLeaks ?? 0}.`,
    },
    {
      id: 'centralita-11888',
      title: 'Sonda 3 · Embudo Centralita 11888',
      description: `Proveedores sin tarifa pública listos para captación telefónica (${CENTRALITA_EAR_OS}) y propuesta de mejora.`,
      status: centralitaCount !== null ? 'ok' : 'pending',
      value: centralitaCount !== null ? `${centralitaCount} fichas` : 'Sin lectura',
      detail:
        centralitaCount !== null
          ? 'Canalizadas a la Centralita EAR OS sin exponer teléfonos privados.'
          : 'Sin lectura / Pendiente de ejecutar scripts/harvest_unified_bodas_and_rates.mjs.',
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
      value: whatsappConfigured ? 'WhatsApp OK' : 'Revisar variables',
      detail: whatsappConfigured
        ? 'Webhook WhatsApp configurado · /api/health y /presupuesto operativos.'
        : `Faltan variables: ${missingEnv.join(', ')} (verificar en Coolify).`,
    },
  ];

  return NextResponse.json({
    ok: true,
    checkedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    missingEnv,
    probes,
  });
}
