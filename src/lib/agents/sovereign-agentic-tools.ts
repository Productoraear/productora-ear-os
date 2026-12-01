/**
 * ════════════════════════════════════════════════════════════════════════════
 * SOVEREIGN AGENTIC TOOLS — MAMPARO 1: HERRAMIENTAS MCP DETERMINISTAS
 * ════════════════════════════════════════════════════════════════════════════
 * Directiva del CEO (2026-11-29): Erradicación total de la síntesis libre
 * de texto en el canal conversacional. El modelo actúa como router de herramientas
 * tipadas y formateador final de lenguaje natural.
 *
 * Herramientas tipadas fundamentales:
 *   1. get_storefront_data(slug)
 *   2. check_calendar_availability(date, providerId)
 *   3. calculate_sovereign_quote(input)
 *   4. create_proposal_lock_draft(leadData)
 * ════════════════════════════════════════════════════════════════════════════
 */

import { createHash } from 'node:crypto';
import { z } from 'zod';
import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  HORA_FIN_HOTEL,
  LOGISTICA_EUR_PER_KM,
  LOGISTICA_KM_EXENTOS,
  SUPLEMENTO_HOTEL_EUR,
  TARIFA_BASE_SOLISTA_EUR,
  TARIFA_ESTANDAR_SOLISTA_EUR,
  WATTS_PER_PAX,
} from '@/lib/constants/ear-os-ssot';
import {
  OTZARRETA_ENTITY,
  OTZARRETA_WEDDING_MENUS,
  type OtzarretaWeddingMenu,
} from '@/lib/constants/otzarreta-entity';
import { checkDateAvailability } from '@/lib/availability/atomicDateLockEngine';
import {
  splitSovereignCents,
  valuateGroupLineup,
  type GroupFormatId,
  type GroupSoundRider,
  type SovereignCentsSplit,
} from '@/lib/pricing/group-formats';
import { resolveFichaFromUrlOrText } from '@/lib/providers/fichaProvider';

/* ─────────────────────────────────────────────────────────────────────────────
 * 1 · get_storefront_data(slug)
 * ───────────────────────────────────────────────────────────────────────────── */

export const getStorefrontDataInputSchema = z
  .object({
    slug: z.string().min(1).max(120),
  })
  .strict();

export type GetStorefrontDataInput = z.infer<typeof getStorefrontDataInputSchema>;

export interface StorefrontMenuEntry {
  readonly name: string;
  readonly priceEur: number;
  readonly note: string;
  readonly extras: readonly string[];
}

export interface StorefrontDataResult {
  readonly found: boolean;
  readonly slug: string;
  readonly commercialName: string;
  readonly legalName: string;
  readonly category: string;
  readonly municipality: string;
  readonly province: string;
  readonly fullAddress: string;
  readonly directPhone: string;
  readonly capacity: {
    readonly minPax: number;
    readonly diningRoomMaxPax: number;
    readonly totalMaxPax: number;
    readonly label: string;
  };
  readonly parkingSpaces: number;
  readonly culinarySpecialty: string;
  readonly menus: readonly StorefrontMenuEntry[];
  readonly menuRangeLabel: string;
  readonly conditions: string;
  readonly pricingTerms: {
    readonly vatFoodPct: number;
    readonly vatTechPct: number;
    readonly depositEur: number;
    readonly priceLockHours: number;
  };
}

export function getStorefrontData(slug: string): StorefrontDataResult {
  const normSlug = slug.toLowerCase().trim();

  // Caso Canónico 1: Restaurante Otzarreta / Ezkertza Berria (Derio · Bizkaia)
  if (
    normSlug.includes('otzarreta') ||
    normSlug.includes('ezkertza') ||
    normSlug.includes('eduardo-martinez')
  ) {
    const menus: StorefrontMenuEntry[] = OTZARRETA_WEDDING_MENUS.map((m: OtzarretaWeddingMenu) => ({
      name: m.name,
      priceEur: m.priceEur ?? 145,
      note: m.note,
      extras: m.extras,
    }));

    return {
      found: true,
      slug: OTZARRETA_ENTITY.slug,
      commercialName: OTZARRETA_ENTITY.commercialName,
      legalName: OTZARRETA_ENTITY.legalName,
      category: 'Fincas & Catering',
      municipality: OTZARRETA_ENTITY.municipality,
      province: OTZARRETA_ENTITY.province,
      fullAddress: OTZARRETA_ENTITY.fullAddress,
      directPhone: OTZARRETA_ENTITY.primaryPhone,
      capacity: {
        minPax: 50,
        diningRoomMaxPax: 200,
        totalMaxPax: OTZARRETA_ENTITY.capacityPax,
        label: 'Comedor acristalado 50–200 comensales; hasta 350 comensales en carpa y jardines',
      },
      parkingSpaces: OTZARRETA_ENTITY.parkingSpaces,
      culinarySpecialty:
        'Alta brasa al carbón de encina y sarmiento bajo la dirección gastronómica de Eduardo Martínez. Parrilla tradicional vasca y cocina de temporada.',
      menus,
      menuRangeLabel: '145,00 € a 185,00 € (+ 10% IVA)',
      conditions:
        'Banquetes nupciales y de gala con aparcamiento cerrado de 120 plazas. Fianza de 100,00 € Stripe Price-Lock 72h. Visita técnica con la Dirección de Sala antes de formalizar.',
      pricingTerms: {
        vatFoodPct: 10,
        vatTechPct: 21,
        depositEur: DEPOSITO_STRIPE_EUR,
        priceLockHours: 72,
      },
    };
  }

  // Caso Canónico 2: Edwin Agudelo — Solista de Gala / Paciente Cero (Méntrida · Toledo)
  if (
    normSlug.includes('edwin') ||
    normSlug.includes('agudelo') ||
    normSlug.includes('solista') ||
    normSlug.includes('e78903')
  ) {
    return {
      found: true,
      slug: 'edwin-agudelo',
      commercialName: 'Edwin Agudelo — Solista de Gala & Tenor Lírico',
      legalName: 'Edwin Agudelo (EAR OS e78903)',
      category: 'Música en Vivo / Gala',
      municipality: 'Méntrida',
      province: 'Toledo',
      fullAddress: 'Hub Logístico Méntrida (Toledo)',
      directPhone: CENTRALITA_EAR_OS,
      capacity: {
        minPax: 1,
        diningRoomMaxPax: 500,
        totalMaxPax: 1500,
        label: 'Desde ceremonias íntimas hasta recitales de gala de 1.500 pax',
      },
      parkingSpaces: 0,
      culinarySpecialty: 'N/A (Producción Artística y Acústica)',
      menus: [
        {
          name: 'Tarifa Suelo Base Solista',
          priceEur: TARIFA_BASE_SOLISTA_EUR,
          note: 'Tarifa suelo canónica (350,00 €)',
          extras: ['Voz y guitarra acústica', 'PA personal'],
        },
        {
          name: 'Tarifa Estándar Gala',
          priceEur: TARIFA_ESTANDAR_SOLISTA_EUR,
          note: 'Tarifa de catálogo estándar (550,00 € con 100 km exentos desde Méntrida)',
          extras: [
            'Sonorización Bose F1 Line Array (12 W/pax)',
            'Microfonía inalámbrica Shure Axient',
            '100 km de transporte incluidos',
          ],
        },
      ],
      menuRangeLabel: '350,00 € (suelo) a 550,00 € (estándar con 100 km incluidos)',
      conditions:
        'Logística: 100 km exentos desde Méntrida; 0,50 €/km adicional. Pernocta +80 € si finaliza a partir de las 01:00 AM.',
      pricingTerms: {
        vatFoodPct: 10,
        vatTechPct: 21,
        depositEur: DEPOSITO_STRIPE_EUR,
        priceLockHours: 72,
      },
    };
  }

  // Fallback Ficha Proveedor
  const ficha = resolveFichaFromUrlOrText(slug);
  if (ficha) {
    return {
      found: true,
      slug: ficha.slug || slug,
      commercialName: ficha.name,
      legalName: ficha.name,
      category: ficha.category || 'Servicios para Eventos',
      municipality: ficha.municipality || 'N/A',
      province: ficha.province || 'N/A',
      fullAddress: `${ficha.municipality || ''} ${ficha.province || ''}`.trim(),
      directPhone: CENTRALITA_EAR_OS,
      capacity: {
        minPax: 1,
        diningRoomMaxPax: 300,
        totalMaxPax: 500,
        label: 'Aforo estándar según catálogo',
      },
      parkingSpaces: 0,
      culinarySpecialty: ficha.category,
      menus: [],
      menuRangeLabel: 'Tarifa según catálogo verificado',
      conditions: 'Reserva centralizada con fianza soberana de 100,00 €.',
      pricingTerms: {
        vatFoodPct: 10,
        vatTechPct: 21,
        depositEur: DEPOSITO_STRIPE_EUR,
        priceLockHours: 72,
      },
    };
  }

  return {
    found: false,
    slug,
    commercialName: 'Escaparate no localizado',
    legalName: 'N/A',
    category: 'N/A',
    municipality: 'N/A',
    province: 'N/A',
    fullAddress: 'N/A',
    directPhone: CENTRALITA_EAR_OS,
    capacity: { minPax: 0, diningRoomMaxPax: 0, totalMaxPax: 0, label: 'N/A' },
    parkingSpaces: 0,
    culinarySpecialty: 'N/A',
    menus: [],
    menuRangeLabel: 'N/A',
    conditions: 'N/A',
    pricingTerms: {
      vatFoodPct: 10,
      vatTechPct: 21,
      depositEur: DEPOSITO_STRIPE_EUR,
      priceLockHours: 72,
    },
  };
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 2 · check_calendar_availability(date, providerId)
 * ───────────────────────────────────────────────────────────────────────────── */

export const checkCalendarAvailabilityInputSchema = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato YYYY-MM-DD requerido'),
    providerId: z.string().optional(),
    timeSlot: z.string().optional(),
  })
  .strict();

export type CheckCalendarAvailabilityInput = z.infer<typeof checkCalendarAvailabilityInputSchema>;

export interface CalendarAvailabilityResult {
  readonly available: boolean;
  readonly date: string;
  readonly providerId: string;
  readonly reason: string;
  readonly alternativeDates: readonly string[];
  readonly storageMode: string;
}

export async function checkCalendarAvailability(
  input: CheckCalendarAvailabilityInput,
): Promise<CalendarAvailabilityResult> {
  const providerSlug = input.providerId || 'sovereign-master';
  const result = await checkDateAvailability({
    date: input.date,
    entitySlug: providerSlug,
    timeSlot: input.timeSlot,
  });

  const alternativeDates: string[] = [];
  if (!result.available) {
    // Proponer 3 fechas contiguas (+1 día, -1 día, +7 días)
    const baseEpoch = Date.parse(`${input.date}T12:00:00Z`);
    const offsets = [1, -1, 7, -7];
    for (const offset of offsets) {
      if (alternativeDates.length >= 3) break;
      const candidateIso = new Date(baseEpoch + offset * 86_400_000).toISOString().slice(0, 10);
      const probe = await checkDateAvailability({
        date: candidateIso,
        entitySlug: providerSlug,
      });
      if (probe.available) {
        alternativeDates.push(candidateIso);
      }
    }
  }

  return {
    available: result.available,
    date: result.normalizedDate || input.date,
    providerId: providerSlug,
    reason: result.reason,
    alternativeDates,
    storageMode: result.storageMode || 'PRIMARY_POSTGRES',
  };
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 3 · calculate_sovereign_quote(input)
 * ───────────────────────────────────────────────────────────────────────────── */

export const calculateSovereignQuoteInputSchema = z
  .object({
    serviceType: z.enum(['solista', 'agrupacion', 'catering_banquete', 'evento_integral']),
    pax: z.number().int().min(1).max(5000),
    distanceKm: z.number().min(0).max(5000).optional().default(0),
    endHour: z.number().min(0).max(24).optional().default(23),
    format: z.enum(['solista', 'duo', 'trio', 'cuarteto', 'agrupacion']).optional(),
    musicians: z.number().int().min(1).max(20).optional(),
    soundRider: z.enum(['standard', 'bose_f1_elite', 'line_array']).optional(),
    eventDate: z.string().optional(),
    menuPriceEur: z.number().min(0).optional(),
    extraServicesCents: z.number().int().min(0).optional().default(0),
    closedTotalCents: z.number().int().min(0).optional(),
  })
  .strict();

export type CalculateSovereignQuoteInput = z.input<typeof calculateSovereignQuoteInputSchema>;

export interface SovereignQuoteBreakdown {
  readonly subtotalCents: number;
  readonly vatFoodCents: number;
  readonly vatTechCents: number;
  readonly vatTotalCents: number;
  readonly totalCents: number;
  readonly totalEur: number;
  readonly depositCents: number;
  readonly depositEur: number;
  readonly remainderCents: number;
  readonly split: SovereignCentsSplit;
  readonly lines: readonly {
    readonly label: string;
    readonly amountCents: number;
    readonly vatPct: number;
  }[];
  readonly warnings: readonly string[];
  readonly quoteSha256: string;
}

export function calculateSovereignQuote(
  rawInput: CalculateSovereignQuoteInput,
): SovereignQuoteBreakdown {
  const input = calculateSovereignQuoteInputSchema.parse(rawInput);
  const lines: { label: string; amountCents: number; vatPct: number }[] = [];
  const warnings: string[] = [];

  // ── CASO A: SOLISTA DE GALA (Edwin Agudelo) ──
  if (input.serviceType === 'solista' || input.format === 'solista') {
    const baseCents = TARIFA_BASE_SOLISTA_EUR * 100;
    lines.push({
      label: 'Actuación Solista de Gala (Suelo canónico)',
      amountCents: baseCents,
      vatPct: 21,
    });

    // Franquicia 100 km desde Méntrida
    const billableKm = Math.max(0, input.distanceKm - LOGISTICA_KM_EXENTOS);
    const travelCents = Math.round(billableKm * LOGISTICA_EUR_PER_KM * 100);
    if (travelCents > 0) {
      lines.push({
        label: `Logística vial (${billableKm} km netos tras ${LOGISTICA_KM_EXENTOS} km exentos a ${LOGISTICA_EUR_PER_KM} €/km)`,
        amountCents: travelCents,
        vatPct: 21,
      });
    }

    // Suplemento nocturno / hotel
    if (input.endHour >= HORA_FIN_HOTEL && input.endHour < 12) {
      const hotelCents = SUPLEMENTO_HOTEL_EUR * 100;
      lines.push({
        label: `Suplemento hotelero pernocta post-01:00 (${SUPLEMENTO_HOTEL_EUR} €)`,
        amountCents: hotelCents,
        vatPct: 21,
      });
    }

    let subtotalCents = lines.reduce((acc, l) => acc + l.amountCents, 0);
    let vatTechCents = Math.round(subtotalCents * 0.21);
    let totalCents = subtotalCents + vatTechCents;

    // Si se pasa un presupuesto cerrado específico (ej. 350 o 550 netos sin IVA o con IVA)
    if (input.closedTotalCents !== undefined && input.closedTotalCents > 0) {
      const delta = input.closedTotalCents - totalCents;
      lines.push({
        label: 'Ajuste de presupuesto cerrado canónico',
        amountCents: delta,
        vatPct: 21,
      });
      totalCents = input.closedTotalCents;
      subtotalCents = Math.round(totalCents / 1.21);
      vatTechCents = totalCents - subtotalCents;
    }

    const split = splitSovereignCents(totalCents);
    const depositCents = DEPOSITO_STRIPE_EUR * 100;

    const hashPayload = JSON.stringify({ input, lines, totalCents, split });
    const quoteSha256 = createHash('sha256').update(hashPayload).digest('hex');

    return {
      subtotalCents,
      vatFoodCents: 0,
      vatTechCents,
      vatTotalCents: vatTechCents,
      totalCents,
      totalEur: totalCents / 100,
      depositCents,
      depositEur: DEPOSITO_STRIPE_EUR,
      remainderCents: Math.max(0, totalCents - depositCents),
      split,
      lines,
      warnings,
      quoteSha256,
    };
  }

  // ── CASO B: AGRUPACIÓN / MARIACHI (5 a 20 Músicos) ──
  if (input.serviceType === 'agrupacion' || (input.musicians && input.musicians >= 5)) {
    const musicians = input.musicians ?? 13;
    const soundRider: GroupSoundRider = input.soundRider ?? 'line_array';

    const valuation = valuateGroupLineup({
      format: 'agrupacion',
      musicians,
      soundRider,
      distanceKm: input.distanceKm,
      endHour: input.endHour,
      eventDate: input.eventDate,
      closedTotalCents: input.closedTotalCents,
    });

    for (const line of valuation.lines) {
      lines.push({
        label: line.label,
        amountCents: line.amountCents,
        vatPct: 21,
      });
    }

    const totalCents = valuation.totalCents;
    const subtotalCents = Math.round(totalCents / 1.21);
    const vatTechCents = totalCents - subtotalCents;
    const split = valuation.split;
    const depositCents = DEPOSITO_STRIPE_EUR * 100;

    const hashPayload = JSON.stringify({ input, lines, totalCents, split });
    const quoteSha256 = createHash('sha256').update(hashPayload).digest('hex');

    return {
      subtotalCents,
      vatFoodCents: 0,
      vatTechCents,
      vatTotalCents: vatTechCents,
      totalCents,
      totalEur: totalCents / 100,
      depositCents,
      depositEur: DEPOSITO_STRIPE_EUR,
      remainderCents: Math.max(0, totalCents - depositCents),
      split,
      lines,
      warnings: [...valuation.warnings],
      quoteSha256,
    };
  }

  // ── CASO C: BANQUETE / CATERING (ej. Otzarreta 140-150 pax a 155 €) ──
  const menuPriceEur = input.menuPriceEur ?? 155;
  const foodBaseCents = Math.round(input.pax * menuPriceEur * 100);
  lines.push({
    label: `Banquete gastronómico (${input.pax} comensales × ${menuPriceEur.toFixed(2)} €/pax)`,
    amountCents: foodBaseCents,
    vatPct: 10, // 10% IVA restauración
  });

  if (input.extraServicesCents > 0) {
    lines.push({
      label: 'Extras técnicos de producción y sonorización',
      amountCents: input.extraServicesCents,
      vatPct: 21,
    });
  }

  const vatFoodCents = Math.round(foodBaseCents * 0.10);
  const vatTechCents = Math.round(input.extraServicesCents * 0.21);
  const subtotalCents = foodBaseCents + input.extraServicesCents;
  const vatTotalCents = vatFoodCents + vatTechCents;
  let totalCents = subtotalCents + vatTotalCents;

  if (input.closedTotalCents !== undefined && input.closedTotalCents > 0) {
    const delta = input.closedTotalCents - totalCents;
    lines.push({
      label: 'Ajuste de presupuesto global pactado',
      amountCents: delta,
      vatPct: 10,
    });
    totalCents = input.closedTotalCents;
  }

  const split = splitSovereignCents(totalCents);
  const depositCents = DEPOSITO_STRIPE_EUR * 100;

  const hashPayload = JSON.stringify({ input, lines, totalCents, split });
  const quoteSha256 = createHash('sha256').update(hashPayload).digest('hex');

  return {
    subtotalCents,
    vatFoodCents,
    vatTechCents,
    vatTotalCents,
    totalCents,
    totalEur: totalCents / 100,
    depositCents,
    depositEur: DEPOSITO_STRIPE_EUR,
    remainderCents: Math.max(0, totalCents - depositCents),
    split,
    lines,
    warnings,
    quoteSha256,
  };
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 4 · create_proposal_lock_draft(leadData)
 * ───────────────────────────────────────────────────────────────────────────── */

export const createProposalLockDraftInputSchema = z
  .object({
    clientName: z.string().min(2).max(120),
    eventType: z.string().min(2).max(80),
    eventDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato YYYY-MM-DD'),
    pax: z.number().int().min(1).max(5000),
    venue: z.string().min(2).max(120),
    menuOrFormat: z.string().min(2).max(120),
    totalEur: z.number().positive().max(1_000_000),
    depositEur: z.number().positive().default(DEPOSITO_STRIPE_EUR),
    providerSlug: z.string().min(2).max(80),
  })
  .strict();

export type CreateProposalLockDraftInput = z.infer<typeof createProposalLockDraftInputSchema>;

export interface ProposalLockDraftResult {
  readonly draftId: string;
  readonly priceLockSha256: string;
  readonly expiresAt: string;
  readonly status: 'PENDING_PROVIDER_HITL_CONFIRMATION';
  readonly proposalSummary: string;
  readonly checkoutHoldHref: string;
  readonly depositEur: number;
  readonly hitlPayload: {
    readonly ref: string;
    readonly clientName: string;
    readonly eventDate: string;
    readonly pax: number;
    readonly menuOrFormat: string;
    readonly totalEur: number;
    readonly depositEur: number;
    readonly providerSlug: string;
  };
}

export function createProposalLockDraft(
  input: CreateProposalLockDraftInput,
): ProposalLockDraftResult {
  const expiresAt = new Date(Date.now() + 72 * 3600 * 1000).toISOString();
  const ref = `EAR-${createHash('md5').update(`${input.clientName}-${input.eventDate}-${input.totalEur}`).digest('hex').slice(0, 6).toUpperCase()}`;

  const canonicalPayload = {
    ref,
    clientName: input.clientName,
    eventType: input.eventType,
    eventDate: input.eventDate,
    pax: input.pax,
    venue: input.venue,
    menuOrFormat: input.menuOrFormat,
    totalEur: input.totalEur,
    depositEur: input.depositEur,
    expiresAt,
  };

  const priceLockSha256 = createHash('sha256')
    .update(JSON.stringify(canonicalPayload))
    .digest('hex');

  const checkoutHoldHref =
    `/checkout/presupuesto?venue=${encodeURIComponent(input.venue)}` +
    `&format=${encodeURIComponent(input.menuOrFormat)}` +
    `&base=${input.totalEur.toFixed(2)}` +
    `&deposit=${input.depositEur.toFixed(2)}` +
    `&lock=${priceLockSha256.slice(0, 16)}` +
    `&ref=${ref}`;

  const proposalSummary =
    `🔔 PROPUESTA GENERADA [Ref: #${ref}]\n` +
    `Cliente: ${input.clientName} | Fecha: ${input.eventDate} | Aforo: ${input.pax} pax\n` +
    `Menú/Formato: [${input.menuOrFormat}]\n` +
    `Total: [${input.totalEur.toLocaleString('es-ES', { minimumFractionDigits: 2 })} €] (Fianza a retener: ${input.depositEur.toFixed(2)} €)\n` +
    `👉 Pulsa [CONFIRMAR FECHA] para emitir contrato y cobrar la fianza al cliente.`;

  return {
    draftId: ref,
    priceLockSha256,
    expiresAt,
    status: 'PENDING_PROVIDER_HITL_CONFIRMATION',
    proposalSummary,
    checkoutHoldHref,
    depositEur: input.depositEur,
    hitlPayload: {
      ref,
      clientName: input.clientName,
      eventDate: input.eventDate,
      pax: input.pax,
      menuOrFormat: input.menuOrFormat,
      totalEur: input.totalEur,
      depositEur: input.depositEur,
      providerSlug: input.providerSlug,
    },
  };
}
