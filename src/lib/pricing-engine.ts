// src/lib/pricing-engine.ts
import { PRICING_CATALOG } from './constants/pricing-catalog';
import {
  DEPOSITO_STRIPE_EUR,
  LOGISTICA_EUR_PER_KM,
  LOGISTICA_KM_EXENTOS,
  LOGISTICA_KM_HOTEL,
  SUPLEMENTO_HOTEL_EUR,
  VAT_RATE,
  WATTS_PER_PAX,
} from './constants/ear-os-ssot';

export interface EventParams {
  formatId: string;
  pax: number;
  distanceKm: number;
  urgency: 'STANDARD' | 'PRIORITY' | 'EXPRESS';
}

export interface SClassQuote {
  basePrice: number;
  acousticSurcharge: number;
  logisticCost: number;
  urgencyMultiplier: number;
  finalTotal: number;
  depositAmount: number;
  split: {
    artist: number;
    platform: number;
    vimume: number;
  };
  technicalSpecs: string[];
  sha256Token: string;
}

export class SClassPricingEngine {
  // Fórmula SSOT: 12 Watts por persona y 0,50 €/km a partir de 100 km exentos
  private static readonly WATTS_PER_PAX = WATTS_PER_PAX;
  private static readonly COST_PER_KM = LOGISTICA_EUR_PER_KM;

  public static async generateQuote(params: EventParams): Promise<SClassQuote> {
    const format = PRICING_CATALOG[params.formatId];
    if (!format) throw new Error("Formato no reconocido en el catálogo maestro.");

    const basePrice = format.basePrice;
    let acousticSurcharge = 0;
    const technicalSpecs = [
      `Formación S-Class: ${format.members} integrantes`,
      `Duración: ${format.duration}`
    ];

    // 1. Cálculo Acústico (Reconocimiento Matemático de Libertad)
    const requiredWatts = params.pax * this.WATTS_PER_PAX;
    technicalSpecs.push(`Presión Sonora Auditada: ${requiredWatts}W Requeridos`);

    if (requiredWatts > 3000) {
      acousticSurcharge = 450; // Inyección de Subgraves 18" + Ingeniero de RF
      technicalSpecs.push(`+ Upgrade Automático: Subwoofers 18" y Shure Axient RF (Aforo > 250 pax)`);
    } else {
      technicalSpecs.push(`+ Infraestructura: Line Array Bose F1 Model 812 (Redundancia N+1)`);
    }

    // 2. Logística Forense (SSOT: primeros 100 km exentos desde Hub Méntrida, 0,50 €/km adicional)
    const logisticCost =
      params.distanceKm > LOGISTICA_KM_EXENTOS
        ? Math.round((params.distanceKm - LOGISTICA_KM_EXENTOS) * this.COST_PER_KM * 100) / 100
        : 0;

    // 3. Multiplicador de Urgencia (sincronizado con UI: Estándar 1x, Prioritaria +10%, Express +25%)
    const urgencyRates = { STANDARD: 1, PRIORITY: 1.10, EXPRESS: 1.25 } as const;
    const multiplier = urgencyRates[params.urgency];

    // 4. Liquidación Total en céntimos enteros (cero floats IEEE-754)
    const baseCents = Math.round(basePrice * 100);
    const acousticCents = Math.round(acousticSurcharge * 100);
    const logisticCents = Math.round(logisticCost * 100);
    const subtotalCents = baseCents + acousticCents + logisticCents;
    const totalCents = Math.round(subtotalCents * multiplier);
    const finalTotal = totalCents / 100;

    // 5. Split Soberano (80/10/10) exacto al céntimo (Hare-Niemeyer: suma === totalCents)
    const platformCents = Math.round(totalCents * 0.10);
    const vimumeCents = Math.round(totalCents * 0.10);
    const artistCents = totalCents - platformCents - vimumeCents;
    const split = {
      artist: artistCents / 100,
      platform: platformCents / 100,
      vimume: vimumeCents / 100,
    };

    // 6. Firma Criptográfica SHA-256 (Generada en cliente/edge vía Web Crypto API)
    const rawString = `${format.id}-${finalTotal}-${Date.now()}-EAROS`;
    const encoder = new TextEncoder();
    const data = encoder.encode(rawString);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const sha256Token = hashArray.map(b => b.toString(16).padStart(2, '0')).join('').substring(0, 16).toUpperCase();

    return {
      basePrice,
      acousticSurcharge,
      logisticCost,
      urgencyMultiplier: multiplier,
      finalTotal: parseFloat(finalTotal.toFixed(2)),
      depositAmount: DEPOSITO_STRIPE_EUR, // Depósito Stripe S-Class reembolsable con Price-Lock SHA-256 (100 €)
      split,
      technicalSpecs,
      sha256Token
    };
  }
}

// --- LEGACY EXPORTS FOR BOOKING CALCULATOR COMPATIBILITY ---
export interface BookingParams {
  distanciaKm: number;
  horaFin: number;
  esPremium: boolean;
  evento?: string;
  pax?: number;
  tipoEspacio?: 'Interior' | 'Exterior';
  formatoId?: string;
}

export interface RateDetails {
  subtotal: number;
  iva: number;
  total: number;
  detalles: {
    tarifaBase: number;
    kmExtra: number;
    hotel: number;
    margenBrutoEstimado: number;
  };
}

export function calculateMariachiRate(params: BookingParams): RateDetails & { acousticPower?: number, isBodaSClass?: boolean, formatName?: string } {
  let tarifaBase = params.esPremium ? 350 : 250;
  let formatName = 'Solista de Gala';

  if (params.formatoId && PRICING_CATALOG[params.formatoId]) {
    const catalogItem = PRICING_CATALOG[params.formatoId];
    tarifaBase = catalogItem.basePrice;
    formatName = catalogItem.name;
  }

  const kmExtra =
    params.distanciaKm > LOGISTICA_KM_EXENTOS
      ? Math.round((params.distanciaKm - LOGISTICA_KM_EXENTOS) * LOGISTICA_EUR_PER_KM * 100) / 100
      : 0;
  const hotel = params.horaFin >= 1 || params.distanciaKm > LOGISTICA_KM_HOTEL ? SUPLEMENTO_HOTEL_EUR : 0;
  let subtotal = tarifaBase + kmExtra + hotel;

  let acousticPower = 0;
  let isBodaSClass = false;

  if (params.formatoId === 'boda-diamond') {
    isBodaSClass = true;
    const wPax = params.tipoEspacio === 'Exterior' ? 18 : 12;
    acousticPower = (params.pax || 100) * wPax;

    // Ticket suelo inmutable de 3800€ para Producción Integral Boda Diamond 360
    if (subtotal < 3800) {
      tarifaBase = 3800 - kmExtra - hotel;
      subtotal = 3800;
    }
  } else {
    const wPax = params.tipoEspacio === 'Exterior' ? 18 : 12;
    acousticPower = (params.pax || 50) * wPax;
  }

  const iva = subtotal * VAT_RATE;
  const total = subtotal + iva;
  const costesDirectos = (kmExtra * 0.4) + (hotel > 0 ? 60 : 0) + (subtotal * 0.25);
  const margenBrutoEstimado = Math.max(0.58, Number(((subtotal - costesDirectos) / subtotal).toFixed(2)));

  return {
    subtotal,
    iva,
    total,
    detalles: {
      tarifaBase,
      kmExtra,
      hotel,
      margenBrutoEstimado
    },
    acousticPower,
    isBodaSClass,
    formatName
  };
}
