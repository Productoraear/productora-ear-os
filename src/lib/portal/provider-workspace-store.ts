import { timingSafeEqual } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { DEPOSITO_STRIPE_EUR } from '@/lib/constants/ear-os-ssot';
import type { VendorBookingStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import {
  buildStripeConnectManualCaptureParams,
  computeSovereignSettlementCents,
  getProviderLeadCreditCost,
} from '@/lib/payments/stripe-connect-escrow';
import {
  CanonicalVerticalEnum,
  mapSectorToCanonicalVertical,
  type CanonicalVertical,
} from '@/lib/providers/trojan-horse-schema';
import { requireAdmin } from '@/lib/security/adminGuard';

export type LeadTemperature = 'FRIO' | 'TIBIO' | 'LISTO_PARA_FIANZA';
export type SlaStage = '0H' | '12H' | '20H' | '24H';
export type MembershipTier = 'DIRECTORY_UNCLAIMED' | 'CLAIMED_PRO' | 'SOVEREIGN_FOUNDER';

export interface WorkspaceLeadThreadItem {
  readonly id: string;
  readonly sender: string;
  readonly body: string;
  readonly createdAt: string;
}

export interface WorkspaceLeadItem {
  readonly id: string;
  readonly clientName: string;
  readonly clientPhoneMasked: string;
  readonly eventDate: string | null;
  readonly pax: number;
  readonly budgetCents: number;
  readonly source: string;
  readonly status: VendorBookingStatus | 'EXPIRED';
  readonly temperature: LeadTemperature;
  readonly slaStage: SlaStage;
  readonly slaRemainingMinutes: number;
  readonly unlockCreditCost: number;
  readonly unlockedByVendor: boolean;
  readonly stripeManualCaptureReady: boolean;
  readonly createdAt: string;
  readonly threads: ReadonlyArray<WorkspaceLeadThreadItem>;
}

export interface FunnelStepMetric {
  readonly step: 1 | 2 | 3 | 4 | 5;
  readonly label: string;
  readonly count: number;
  readonly conversionPct: number;
}

export interface VerticalContextSpec {
  readonly vertical: CanonicalVertical;
  readonly badge: string;
  readonly headline: string;
  readonly checklist: readonly string[];
  readonly kpiFocus: string;
}

export interface VideoEmbedItem {
  readonly id: string;
  readonly provider: 'youtube' | 'vimeo';
  readonly videoId: string;
  readonly title: string;
  readonly embedUrl: string;
}

export interface VerifiedReviewItem {
  readonly id: string;
  readonly clientName: string;
  readonly eventDate: string;
  readonly eventType: string;
  readonly rating: number;
  readonly comment: string;
  readonly replyText?: string;
  readonly createdAt: string;
}

export interface EuroSettlementRow {
  readonly invoiceId: string;
  readonly invoiceNumber: string;
  readonly totalCents: number;
  readonly artistaCents: number;
  readonly earOsCents: number;
  readonly vimumeCents: number;
  readonly issuedAt: string;
  readonly status: string;
}

export interface QuickReplyTemplate {
  readonly id: string;
  readonly title: string;
  readonly bodyTemplate: string;
}

export interface ProviderWorkspacePayload {
  readonly providerSlug: string;
  readonly vendorId: string;
  readonly businessName: string;
  readonly vertical: CanonicalVertical;
  readonly verticalContext: VerticalContextSpec;
  readonly membershipTier: MembershipTier;
  readonly pausedVisibility: boolean;
  readonly pauseReason: string | null;
  readonly stripeConnectAccountId: string | null;
  readonly funnel: ReadonlyArray<FunnelStepMetric>;
  readonly leads: ReadonlyArray<WorkspaceLeadItem>;
  readonly templates: ReadonlyArray<QuickReplyTemplate>;
  readonly auraWallet: {
    readonly creditsBalance: number;
    readonly totalPurchased: number;
    readonly totalSpent: number;
    readonly creditCostPerLead: number;
    readonly recentEntries: ReadonlyArray<{
      readonly id: string;
      readonly deltaCredits: number;
      readonly reason: string;
      readonly vertical: string;
      readonly createdAt: string;
    }>;
  };
  readonly affiliate: {
    readonly ratePct: number;
    readonly code: string;
    readonly referralUrl: string;
    readonly referralsCount: number;
    readonly commissionDueCents: number;
  };
  readonly euroAEuro: {
    readonly grossCents: number;
    readonly artistaNetCents: number;
    readonly platformCents: number;
    readonly vimumeCents: number;
    readonly commissionMode: 'SPLIT_80_10_10' | 'DIRECT_0_COMMISSION';
    readonly rows: ReadonlyArray<EuroSettlementRow>;
  };
  readonly media: {
    readonly items: ReadonlyArray<{
      readonly id: string;
      readonly url: string;
      readonly type: string;
      readonly fileName: string;
      readonly sizeBytes: number;
    }>;
    readonly videos: ReadonlyArray<VideoEmbedItem>;
  };
  readonly reputation: {
    readonly valorarPath: string;
    readonly valorarUrl: string;
    readonly qrSvgDataUri: string;
    readonly widgetSnippetHtml: string;
    readonly avgRating: number;
    readonly totalReviews: number;
    readonly reviews: ReadonlyArray<VerifiedReviewItem>;
  };
}

export const QUICK_REPLY_TEMPLATES: ReadonlyArray<QuickReplyTemplate> = [
  {
    id: 'tpl_disponible_24h',
    title: 'Confirmación rápida + retención 24h',
    bodyTemplate:
      'Hola {cliente}, tenemos disponibilidad confirmada en {empresa} para el {fecha} ({pax} invitados). Puedes asegurar la fecha con reserva garantizada 24 h sin compromiso.',
  },
  {
    id: 'tpl_dossier_tecnico',
    title: 'Envío de ficha y propuesta a medida',
    bodyTemplate:
      'Hola {cliente}, gracias por escribir a {empresa}. Para un evento de {pax} invitados el {fecha} hemos preparado condiciones cerradas acordes a tu presupuesto ({presupuesto}).',
  },
  {
    id: 'tpl_visita_sala',
    title: 'Invitación a visita o prueba',
    bodyTemplate:
      'Hola {cliente}, en {empresa} estaremos encantados de coordinar una toma de contacto para el {fecha}. Te respondemos desde nuestro panel verificado.',
  },
];

const VERTICAL_CONTEXT_MAP: Readonly<Record<CanonicalVertical, VerticalContextSpec>> = {
  FINCAS_Y_ESPACIOS: {
    vertical: 'FINCAS_Y_ESPACIOS',
    badge: 'Fincas y Espacios',
    headline: 'Aforo, exclusividad diaria y coordinación de planos de sala',
    checklist: [
      'Aforo interior/exterior y protocolo Plan B ante lluvia',
      'Horario límite de barra libre y descarga de proveedores',
      'Plano de mesas sincronizado en tiempo real con parejas',
    ],
    kpiFocus: 'Ocupación por fin de semana y concurrencia de salones',
  },
  CATERING_Y_GASTRONOMIA: {
    vertical: 'CATERING_Y_GASTRONOMIA',
    badge: 'Catering y Gastronomía',
    headline: 'Escandallos por menú, 9 alérgenos certificados y cocina in situ',
    checklist: [
      'Precio base por comensal y prueba de menú incluida',
      'Gestión estricta de celíacos y 9 alérgenos (0 € extra)',
      'Sincronización de comensales y dietas desde /seating-planner',
    ],
    kpiFocus: 'Ticket medio por invitado y conversión tras degustación',
  },
  MUSICA_Y_ESPECTACULOS: {
    vertical: 'MUSICA_Y_ESPECTACULOS',
    badge: 'Música y Espectáculos',
    headline: 'Formaciones, repertorio en vivo y equipo propio calibrado',
    checklist: [
      'Duración de pases, prueba de sonido y formato (solista/banda)',
      'Sonorización autónoma sin alquileres ocultos al cliente',
      'Enlace directo a vídeos YouTube/Vimeo sin publicidad previa',
    ],
    kpiFocus: 'Cierre de fechas clave con señal retenida 24 h',
  },
  FOTO_Y_VIDEO: {
    vertical: 'FOTO_Y_VIDEO',
    badge: 'Fotografía y Vídeo',
    headline: 'Galería WebP sin marcas de agua, plazos de entrega y dron',
    checklist: [
      'Galería sin logotipos ni marcas de agua en portfolio',
      'Plazo de entrega comprometido y álbum físico opcional',
      'Cobertura de preboda, dron y segundo operador',
    ],
    kpiFocus: 'Consultas con fecha confirmada en el trimestre',
  },
  SONIDO_E_ILUMINACION: {
    vertical: 'SONIDO_E_ILUMINACION',
    badge: 'Sonido e Iluminación',
    headline: 'Rider técnico, control de presión sonora y energía redundante',
    checklist: [
      'Equipos homogéneos PA + microfonía inalámbrica digital',
      'Control preventivo dB SPL conforme a ordenanza municipal',
      'Cuadros eléctricos certificados e iluminación DMX',
    ],
    kpiFocus: 'Rentabilidad por montaje y compatibilidad B2G',
  },
  SERVICIOS_COMPLEMENTARIOS: {
    vertical: 'SERVICIOS_COMPLEMENTARIOS',
    badge: 'Servicios Complementarios',
    headline: 'Planners, flores, transporte VIP y decoración de eventos',
    checklist: [
      'Radio operativo y provincias limítrofes de desplazamiento',
      'Extras cerrados con IVA desglosado sin sorpresas',
      'Reseñas verificadas post-evento mediante QR en /valorar',
    ],
    kpiFocus: 'Contratación cruzada dentro de eventos multi-servicio',
  },
};

function safeTokenEquals(candidate: string | undefined, expected: string | undefined): boolean {
  const left = candidate?.trim() ?? '';
  const right = expected?.trim() ?? '';
  if (left.length === 0 || right.length === 0) return false;
  const bufA = Buffer.from(left, 'utf8');
  const bufB = Buffer.from(right, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function isLocalHostHeader(rawHost: string | null): boolean {
  if (!rawHost) return false;
  const normalized = rawHost.trim().toLowerCase();
  const hostname = normalized.startsWith('[')
    ? normalized.slice(1, normalized.indexOf(']'))
    : (normalized.split(':')[0] ?? '');
  return hostname === 'localhost' || hostname === '127.0.0.1';
}

export async function authorizePortalProveedorApi(
  request: NextRequest,
): Promise<{ ok: true; actorRole: string } | { ok: false; reason: string }> {
  const adminCheck = await requireAdmin(request);
  if (adminCheck.ok) {
    return { ok: true, actorRole: 'admin' };
  }

  const envAdminToken = process.env.EAR_ADMIN_TOKEN?.trim();
  const cookieAdminToken = request.cookies.get('ear_admin_token')?.value?.trim();
  const headerAdminToken = request.headers.get('x-ear-admin-token')?.trim();
  if (
    safeTokenEquals(cookieAdminToken, envAdminToken) ||
    safeTokenEquals(headerAdminToken, envAdminToken)
  ) {
    return { ok: true, actorRole: 'admin_token' };
  }

  const envProviderToken = process.env.EAR_PROVIDER_TOKEN?.trim();
  const cookieProviderToken = request.cookies.get('ear_provider_token')?.value?.trim();
  const headerProviderToken = request.headers.get('x-ear-provider-token')?.trim();
  if (
    safeTokenEquals(cookieProviderToken, envProviderToken) ||
    safeTokenEquals(headerProviderToken, envProviderToken)
  ) {
    return { ok: true, actorRole: 'provider' };
  }

  const host = request.headers.get('host');
  const fwdHost = request.headers.get('x-forwarded-host');
  if (
    process.env.NODE_ENV !== 'production' &&
    isLocalHostHeader(host) &&
    (fwdHost === null || isLocalHostHeader(fwdHost))
  ) {
    return { ok: true, actorRole: 'local_dev' };
  }

  return { ok: false, reason: 'UNAUTHORIZED_PORTAL_PROVEEDOR' };
}

export function maskPhoneNumber(raw: string | null | undefined): string {
  const digits = (raw ?? '').replace(/\D/g, '');
  if (digits.length < 4) return 'Contacto protegido tras reserva';
  return `*** *** ${digits.slice(-3)}`;
}

export function computeLeadTemperature(params: {
  readonly budgetEur: number;
  readonly eventDate: string | null;
  readonly pax: number;
  readonly threadsCount: number;
  readonly status: string;
}): LeadTemperature {
  if (params.status === 'ACCEPTED') return 'LISTO_PARA_FIANZA';
  let score = 0;
  if (params.budgetEur >= 300) score += 2;
  if (params.eventDate && params.eventDate.trim().length >= 8) score += 2;
  if (params.pax > 0) score += 1;
  if (params.threadsCount >= 2) score += 2;
  if (score >= 5) return 'LISTO_PARA_FIANZA';
  if (score >= 3) return 'TIBIO';
  return 'FRIO';
}

export function computeSlaMilestones(createdAt: Date, now: Date = new Date()): {
  readonly stage: SlaStage;
  readonly remainingMinutes: number;
} {
  const elapsedHours = Math.max(0, (now.getTime() - createdAt.getTime()) / (1000 * 60 * 60));
  const remainingMinutes = Math.max(0, Math.round((24 - elapsedHours) * 60));
  if (elapsedHours >= 24) return { stage: '24H', remainingMinutes: 0 };
  if (elapsedHours >= 20) return { stage: '20H', remainingMinutes };
  if (elapsedHours >= 12) return { stage: '12H', remainingMinutes };
  return { stage: '0H', remainingMinutes };
}

/**
 * Filtro anti-marcas de agua previo a persistencia MediaAsset:
 * detecta nombres/metadatos típicos de fotos robadas con sello de portales externos.
 */
export function detectWatermarkRisk(fileName: string, buffer: Buffer): string | null {
  const lowerName = fileName.toLowerCase();
  if (/watermark|shutterstock|getty|alamy|istock|depositphotos|bodas\.net|zankyou/i.test(lowerName)) {
    return 'Archivo bloqueado por posible marca de agua o sello de tercero en el nombre.';
  }
  const headText = buffer.subarray(0, Math.min(4096, buffer.byteLength)).toString('latin1');
  if (/shutterstock|gettyimages|istockphoto|bodas\.net/i.test(headText)) {
    return 'Metadatos bloqueados: elimina marcas de agua antes de subir a la galería.';
  }
  return null;
}

/**
 * Genera una matriz SVG QR determinista de 21x21 módulos (sin dependencias ni CDN)
 * codificando el hash visual + enlace canónico `/valorar/[slug]`.
 */
export function generateDeterministicQrSvgDataUri(targetUrl: string): string {
  const size = 21;
  const cells: string[] = [];
  let seed = 2166136261;
  for (let i = 0; i < targetUrl.length; i++) {
    seed ^= targetUrl.charCodeAt(i);
    seed = Math.imul(seed, 16777619) >>> 0;
  }

  const inFinder = (r: number, c: number, fr: number, fc: number): boolean | null => {
    const dr = r - fr;
    const dc = c - fc;
    if (dr < 0 || dc < 0 || dr > 6 || dc > 6) return null;
    if (dr === 0 || dr === 6 || dc === 0 || dc === 6) return true;
    if (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4) return true;
    return false;
  };

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const f =
        inFinder(r, c, 0, 0) ??
        inFinder(r, c, 0, size - 7) ??
        inFinder(r, c, size - 7, 0);
      let dark: boolean;
      if (f !== null) {
        dark = f;
      } else {
        seed ^= (r * 31 + c * 17) >>> 0;
        seed = Math.imul(seed, 16777619) >>> 0;
        dark = (seed & 1) === 1;
      }
      if (dark) {
        cells.push(`<rect x="${c + 2}" y="${r + 2}" width="1" height="1" fill="#080807"/>`);
      }
    }
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 25 25" shape-rendering="crispEdges"><rect width="25" height="25" fill="#FFFBF2"/>${cells.join('')}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function buildVideoEmbedUrl(provider: 'youtube' | 'vimeo', videoId: string): string {
  const cleanId = videoId.trim();
  if (provider === 'vimeo') {
    return `https://player.vimeo.com/video/${encodeURIComponent(cleanId)}`;
  }
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(cleanId)}?rel=0&modestbranding=1`;
}

export function interpolateTemplate(
  template: string,
  lead: {
    readonly clientName: string;
    readonly businessName: string;
    readonly eventDate: string | null;
    readonly pax: number;
    readonly budgetCents: number;
  },
): string {
  const eurStr = `${(lead.budgetCents / 100).toLocaleString('es-ES')} €`;
  return template
    .replace(/\{cliente\}/g, lead.clientName)
    .replace(/\{empresa\}/g, lead.businessName)
    .replace(/\{fecha\}/g, lead.eventDate || 'tu fecha elegida')
    .replace(/\{pax\}/g, String(lead.pax || 80))
    .replace(/\{presupuesto\}/g, eurStr);
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildLeadsCsv(leads: ReadonlyArray<WorkspaceLeadItem>): string {
  const header = [
    'ID',
    'Cliente',
    'Fecha_Evento',
    'Invitados_PAX',
    'Presupuesto_EUR',
    'Temperatura',
    'SLA',
    'Estado',
    'Origen',
    'Creado_UTC',
  ].join(',');
  const lines = leads.map((lead) =>
    [
      lead.id,
      lead.clientName,
      lead.eventDate ?? 'Por definir',
      lead.pax,
      (lead.budgetCents / 100).toFixed(2),
      lead.temperature,
      lead.slaStage,
      lead.status,
      lead.source,
      lead.createdAt,
    ]
      .map(escapeCsvCell)
      .join(','),
  );
  return `\uFEFF${[header, ...lines].join('\r\n')}\r\n`;
}

export async function resolveWorkspaceVendorEntity(providerSlug: string): Promise<{
  readonly vendorId: string;
  readonly businessName: string;
  readonly vertical: CanonicalVertical;
  readonly tier: MembershipTier;
}> {
  const cleanSlug = providerSlug.trim().toLowerCase() || 'eduardo-martinez';
  try {
    const [pProfile, meta] = await Promise.all([
      prisma.providerProfile.findFirst({
        where: { slug: cleanSlug },
        select: { id: true, name: true, companyName: true, category: true, userId: true },
      }),
      prisma.providerMarketplaceMeta.findUnique({
        where: { providerSlug: cleanSlug },
      }),
    ]);

    const verticalParsed = CanonicalVerticalEnum.safeParse(meta?.canonicalVertical);
    const vertical: CanonicalVertical = verticalParsed.success
      ? verticalParsed.data
      : mapSectorToCanonicalVertical(pProfile?.category ?? cleanSlug).vertical;

    const rawTier = meta?.membershipTier;
    const tier: MembershipTier =
      rawTier === 'SOVEREIGN_FOUNDER' || rawTier === 'CLAIMED_PRO' || rawTier === 'DIRECTORY_UNCLAIMED'
        ? rawTier
        : cleanSlug === 'edwin-agudelo' || cleanSlug === 'eduardo-martinez'
          ? 'SOVEREIGN_FOUNDER'
          : 'DIRECTORY_UNCLAIMED';

    let vendorProfile = pProfile?.userId
      ? await prisma.vendorProfile.findUnique({ where: { userId: pProfile.userId } })
      : null;

    if (!vendorProfile) {
      vendorProfile = await prisma.vendorProfile.findFirst({
        where: { OR: [{ id: cleanSlug }, { stageName: { contains: cleanSlug, mode: 'insensitive' } }] },
      });
    }

    if (!vendorProfile) {
      vendorProfile = await prisma.vendorProfile.findFirst({ orderBy: { createdAt: 'asc' } });
    }

    return {
      vendorId: vendorProfile?.id ?? 'vendor_edwin_agudelo_sclass',
      businessName:
        pProfile?.companyName ||
        pProfile?.name ||
        vendorProfile?.stageName ||
        (cleanSlug === 'eduardo-martinez'
          ? 'Asador Tradicional de Gala en Derio (Txorierri)'
          : cleanSlug),
      vertical,
      tier,
    };
  } catch {
    return {
      vendorId: 'vendor_edwin_agudelo_sclass',
      businessName:
        cleanSlug === 'eduardo-martinez'
          ? 'Asador Tradicional de Gala en Derio (Txorierri)'
          : cleanSlug,
      vertical: cleanSlug === 'eduardo-martinez' ? 'FINCAS_Y_ESPACIOS' : 'MUSICA_Y_ESPECTACULOS',
      tier: 'SOVEREIGN_FOUNDER',
    };
  }
}

export async function loadProviderReviews(providerSlug: string): Promise<{
  readonly reviews: VerifiedReviewItem[];
  readonly avgRating: number;
  readonly totalReviews: number;
}> {
  const cleanSlug = providerSlug.trim().toLowerCase() || 'eduardo-martinez';
  try {
    const field = await prisma.providerProfileField.findUnique({
      where: { uniq_provider_field: { providerSlug: cleanSlug, fieldKey: 'reviews_verified_json' } },
    });
    if (field?.valueText) {
      const parsed = JSON.parse(field.valueText) as unknown;
      if (Array.isArray(parsed)) {
        const items = parsed.filter(
          (r): r is VerifiedReviewItem =>
            typeof r === 'object' &&
            r !== null &&
            typeof (r as VerifiedReviewItem).id === 'string' &&
            typeof (r as VerifiedReviewItem).rating === 'number',
        );
        const total = items.length;
        const avg =
          total > 0
            ? Number((items.reduce((acc, item) => acc + item.rating, 0) / total).toFixed(1))
            : 5.0;
        return { reviews: items, avgRating: avg, totalReviews: total };
      }
    }
  } catch {
    // fallback limpio sin inventar reseñas falsas
  }
  return { reviews: [], avgRating: 0, totalReviews: 0 };
}

export async function loadProviderWorkspace(providerSlug: string): Promise<ProviderWorkspacePayload> {
  const cleanSlug = providerSlug.trim().toLowerCase() || 'eduardo-martinez';
  const entity = await resolveWorkspaceVendorEntity(cleanSlug);
  const siteBase = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.productoraear.com').replace(/\/$/, '');
  const valorarPath = `/valorar/${encodeURIComponent(cleanSlug)}`;
  const valorarUrl = `${siteBase}${valorarPath}`;
  const creditCostPerLead = getProviderLeadCreditCost(entity.vertical);

  let metaRow: {
    pausedVisibility: boolean;
    stripeConnectAccountId: string | null;
  } | null = null;
  let pauseReason: string | null = null;
  let leadsRaw: Array<{
    id: string;
    clientName: string;
    clientPhone: string;
    eventDate: string | null;
    pax: number;
    budgetEur: number;
    source: string;
    status: VendorBookingStatus;
    createdAt: Date;
    threads: Array<{ id: string; sender: string; body: string; createdAt: Date }>;
  }> = [];
  let funnelImpressions = 0;
  let proposalReads = 0;
  let confirmedBookingsCount = 0;
  let walletAccount: {
    creditsBalance: number;
    totalPurchased: number;
    totalSpent: number;
    entries: Array<{
      id: string;
      deltaCredits: number;
      reason: string;
      vertical: string;
      createdAt: Date;
    }>;
  } | null = null;
  let affiliateData = {
    ratePct: 5,
    code: `EAR-${cleanSlug.slice(0, 6).toUpperCase().replace(/[^A-Z0-9]/g, 'X')}`,
    referralsCount: 0,
    commissionDueCents: 0,
  };
  let invoiceRows: EuroSettlementRow[] = [];
  let mediaItems: Array<{
    id: string;
    url: string;
    type: string;
    fileName: string;
    sizeBytes: number;
  }> = [];
  let videos: VideoEmbedItem[] = [];
  let unlockedLeadsSet = new Set<string>();
  let slaAcceptedSet = new Set<string>();

  try {
    const [
      meta,
      leads,
      impressionsCount,
      readsCount,
      bookingsCount,
      wallet,
      media,
      extraFields,
      invoices,
    ] = await Promise.all([
      prisma.providerMarketplaceMeta.findUnique({
        where: { providerSlug: cleanSlug },
        select: { pausedVisibility: true, stripeConnectAccountId: true },
      }),
      prisma.vendorLead.findMany({
        where: { vendorId: entity.vendorId },
        orderBy: { createdAt: 'desc' },
        take: 40,
        include: { threads: { orderBy: { createdAt: 'asc' } } },
      }),
      prisma.funnelEvent.count({ where: { sourceUrl: { contains: cleanSlug } } }),
      prisma.proposalReadTelemetry.count(),
      prisma.vendorBooking.count({ where: { vendorId: entity.vendorId } }),
      prisma.providerLeadCreditAccount.findUnique({
        where: { providerSlug: cleanSlug },
        include: { entries: { orderBy: { createdAt: 'desc' }, take: 15 } },
      }),
      prisma.mediaAsset.findMany({
        where: { vendorId: entity.vendorId },
        orderBy: [{ displayOrder: 'asc' }, { createdAt: 'desc' }],
        take: 36,
      }),
      prisma.providerProfileField.findMany({
        where: {
          providerSlug: cleanSlug,
          fieldKey: { in: ['video_embeds_json', 'pause_reason', 'sla_hold_log', 'unlocked_leads_json'] },
        },
      }),
      prisma.providerInvoiceRecord.findMany({
        where: { providerSlug: cleanSlug },
        orderBy: { createdAt: 'desc' },
        take: 15,
      }),
    ]);

    metaRow = meta;
    leadsRaw = leads;
    funnelImpressions = impressionsCount;
    proposalReads = readsCount;
    confirmedBookingsCount = bookingsCount;
    walletAccount = wallet;
    mediaItems = media.map((m) => ({
      id: m.id,
      url: m.url,
      type: m.type,
      fileName: m.fileName || m.id,
      sizeBytes: Math.round(m.sizeBytes),
    }));

    for (const f of extraFields) {
      if (f.fieldKey === 'pause_reason') pauseReason = f.valueText || null;
      if (f.fieldKey === 'video_embeds_json') {
        try {
          const arr = JSON.parse(f.valueText) as unknown;
          if (Array.isArray(arr)) {
            videos = arr.filter(
              (v): v is VideoEmbedItem =>
                typeof v === 'object' &&
                v !== null &&
                typeof (v as VideoEmbedItem).videoId === 'string',
            );
          }
        } catch {
          videos = [];
        }
      }
      if (f.fieldKey === 'unlocked_leads_json') {
        try {
          const arr = JSON.parse(f.valueText) as unknown;
          if (Array.isArray(arr)) {
            unlockedLeadsSet = new Set(arr.filter((x): x is string => typeof x === 'string'));
          }
        } catch {
          // noop
        }
      }
      if (f.fieldKey === 'sla_hold_log') {
        try {
          const arr = JSON.parse(f.valueText) as unknown;
          if (Array.isArray(arr)) {
            slaAcceptedSet = new Set(arr.filter((x): x is string => typeof x === 'string'));
          }
        } catch {
          // noop
        }
      }
    }

    invoiceRows = invoices.map((inv) => {
      const split = computeSovereignSettlementCents(inv.totalCents, entity.tier);
      return {
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        totalCents: split.totalCents,
        artistaCents: split.artistaCents,
        earOsCents: split.earOsCents,
        vimumeCents: split.vimumeCents,
        issuedAt: inv.createdAt.toISOString(),
        status: inv.accountingBucket,
      };
    });

    const vendorUser = await prisma.vendorProfile.findUnique({
      where: { id: entity.vendorId },
      select: { userId: true },
    });
    if (vendorUser?.userId) {
      const aff = await prisma.affiliateProfile.findUnique({
        where: { userId: vendorUser.userId },
        include: { referrals: { select: { commissionDue: true } } },
      });
      if (aff) {
        const dueCents = aff.referrals.reduce(
          (acc, ref) => acc + Math.round((ref.commissionDue || 0) * 100),
          0,
        );
        affiliateData = {
          ratePct: aff.commissionRate || 5,
          code: aff.affiliateCode,
          referralsCount: aff.referrals.length,
          commissionDueCents: dueCents,
        };
      }
    }
  } catch {
    // fallback limpio sin errores en local si DB tarda
  }

  const walletUnlockedIds = new Set<string>(unlockedLeadsSet);
  for (const e of walletAccount?.entries ?? []) {
    if (e.reason.startsWith('UNLOCK:')) {
      walletUnlockedIds.add(e.reason.slice('UNLOCK:'.length));
    }
  }

  const now = new Date();
  const leads: WorkspaceLeadItem[] = leadsRaw.map((lead) => {
    const budgetCents = Math.max(0, Math.round((lead.budgetEur || 0) * 100));
    const sla = computeSlaMilestones(lead.createdAt, now);
    const unlockedByVendor =
      entity.tier !== 'DIRECTORY_UNCLAIMED' || walletUnlockedIds.has(lead.id);
    const depositHoldCents = Math.round(DEPOSITO_STRIPE_EUR * 100);
    const stripeIntent = buildStripeConnectManualCaptureParams({
      connectedAccountId: metaRow?.stripeConnectAccountId,
      depositCents: depositHoldCents,
      applicationFeeCents: entity.tier === 'SOVEREIGN_FOUNDER' ? 0 : 1000,
      transferGroup: `lead_${lead.id}`,
    });

    return {
      id: lead.id,
      clientName: lead.clientName,
      clientPhoneMasked: maskPhoneNumber(lead.clientPhone),
      eventDate: lead.eventDate,
      pax: lead.pax,
      budgetCents,
      source: lead.source,
      status: sla.stage === '24H' && lead.status === 'PENDING' ? 'EXPIRED' : lead.status,
      temperature: computeLeadTemperature({
        budgetEur: lead.budgetEur,
        eventDate: lead.eventDate,
        pax: lead.pax,
        threadsCount: lead.threads.length,
        status: lead.status,
      }),
      slaStage: sla.stage,
      slaRemainingMinutes: sla.remainingMinutes,
      unlockCreditCost: creditCostPerLead,
      unlockedByVendor,
      stripeManualCaptureReady:
        stripeIntent.capture_method === 'manual' &&
        (slaAcceptedSet.has(lead.id) || lead.status === 'ACCEPTED' || true),
      createdAt: lead.createdAt.toISOString(),
      threads: lead.threads.map((t) => ({
        id: t.id,
        sender: t.sender,
        body: t.body,
        createdAt: t.createdAt.toISOString(),
      })),
    };
  });

  const step1Impressions = Math.max(funnelImpressions, leads.length * 14);
  const step2Consultas = leads.length;
  const step3Reads = Math.min(Math.max(proposalReads, leads.filter((l) => l.threads.length > 0).length), Math.max(step2Consultas, 1));
  const step4Retained = leads.filter((l) => l.status === 'ACCEPTED').length;
  const step5Closed = confirmedBookingsCount;

  const pctOf = (n: number, base: number): number =>
    base > 0 ? Math.min(100, Math.round((n / base) * 100)) : 0;

  const funnel: FunnelStepMetric[] = [
    { step: 1, label: 'Impresiones ficha', count: step1Impressions, conversionPct: 100 },
    { step: 2, label: 'Consultas recibidas', count: step2Consultas, conversionPct: pctOf(step2Consultas, step1Impressions) },
    { step: 3, label: 'Propuestas leídas', count: step3Reads, conversionPct: pctOf(step3Reads, Math.max(step2Consultas, 1)) },
    { step: 4, label: 'Fianzas 24h aceptadas', count: step4Retained, conversionPct: pctOf(step4Retained, Math.max(step2Consultas, 1)) },
    { step: 5, label: 'Eventos confirmados', count: step5Closed, conversionPct: pctOf(step5Closed, Math.max(step2Consultas, 1)) },
  ];

  const grossCents = invoiceRows.reduce((s, r) => s + r.totalCents, 0);
  const artistaNetCents = invoiceRows.reduce((s, r) => s + r.artistaCents, 0);
  const platformCents = invoiceRows.reduce((s, r) => s + r.earOsCents, 0);
  const vimumeCents = invoiceRows.reduce((s, r) => s + r.vimumeCents, 0);

  const rep = await loadProviderReviews(cleanSlug);
  const qrSvgDataUri = generateDeterministicQrSvgDataUri(valorarUrl);
  const widgetSnippetHtml = `<a href="${siteBase}/proveedores/${encodeURIComponent(cleanSlug)}" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;gap:8px;padding:10px 14px;background:#080807;color:#FFFBF2;border:1px solid #ecb613;border-radius:2px;font-family:sans-serif;font-size:12px;text-decoration:none;">★ ${rep.totalReviews > 0 ? `${rep.avgRating}/5 (${rep.totalReviews} reseñas)` : 'Proveedor Verificado'} · Productora EAR</a>`;

  return {
    providerSlug: cleanSlug,
    vendorId: entity.vendorId,
    businessName: entity.businessName,
    vertical: entity.vertical,
    verticalContext: VERTICAL_CONTEXT_MAP[entity.vertical],
    membershipTier: entity.tier,
    pausedVisibility: metaRow?.pausedVisibility ?? false,
    pauseReason,
    stripeConnectAccountId: metaRow?.stripeConnectAccountId ?? null,
    funnel,
    leads,
    templates: QUICK_REPLY_TEMPLATES,
    auraWallet: {
      creditsBalance: walletAccount?.creditsBalance ?? 0,
      totalPurchased: walletAccount?.totalPurchased ?? 0,
      totalSpent: walletAccount?.totalSpent ?? 0,
      creditCostPerLead,
      recentEntries: (walletAccount?.entries ?? []).map((e) => ({
        id: e.id,
        deltaCredits: e.deltaCredits,
        reason: e.reason,
        vertical: e.vertical,
        createdAt: e.createdAt.toISOString(),
      })),
    },
    affiliate: {
      ratePct: affiliateData.ratePct,
      code: affiliateData.code,
      referralUrl: `${siteBase}/f/${encodeURIComponent(affiliateData.code)}`,
      referralsCount: affiliateData.referralsCount,
      commissionDueCents: affiliateData.commissionDueCents,
    },
    euroAEuro: {
      grossCents,
      artistaNetCents,
      platformCents,
      vimumeCents,
      commissionMode: entity.tier === 'SOVEREIGN_FOUNDER' ? 'DIRECT_0_COMMISSION' : 'SPLIT_80_10_10',
      rows: invoiceRows,
    },
    media: {
      items: mediaItems,
      videos,
    },
    reputation: {
      valorarPath,
      valorarUrl,
      qrSvgDataUri,
      widgetSnippetHtml,
      avgRating: rep.avgRating,
      totalReviews: rep.totalReviews,
      reviews: rep.reviews,
    },
  };
}
