import { CENTRALITA_EAR_OS, LIMITE_B2G_LCSP_EUR } from '@/lib/constants/ear-os-ssot';

export const HIGH_TICKET_THRESHOLD_EUR: number = LIMITE_B2G_LCSP_EUR;
export const HIGH_TICKET_THRESHOLD_CENTS: number = Math.round(LIMITE_B2G_LCSP_EUR * 100);

const BALEARES_RE = /\b(baleares|illes\s*balears|islas\s*baleares|mallorca|menorca|ibiza|eivissa|formentera|palma)\b/i;
const CANARIAS_RE = /\b(canarias|las\s*palmas|gran\s*canaria|lanzarote|fuerteventura|tenerife|santa\s*cruz\s*de\s*tenerife|la\s*palma|gomera|el\s*hierro)\b/i;

export interface IslandTerritoryEvaluation {
  readonly isIslandTerritory: boolean;
  readonly archipelago: 'Baleares' | 'Canarias' | null;
  readonly instantCheckoutBlocked: boolean;
  readonly headline: string;
  readonly message: string;
  readonly centralitaPhone: string;
  readonly centralitaWaUrl: string;
}

/**
 * Regla automática de Islas (Baleares y Canarias):
 * desactiva reserva instantánea en pasarela y activa flujo de Consulta previa
 * de logística y traslado hacia la Centralita oficial.
 */
export function evaluateIslandTerritory(provinceOrLocation: string | null | undefined): IslandTerritoryEvaluation {
  const raw = String(provinceOrLocation ?? '').trim();
  const isBaleares = BALEARES_RE.test(raw);
  const isCanarias = CANARIAS_RE.test(raw);
  const archipelago = isBaleares ? 'Baleares' : isCanarias ? 'Canarias' : null;
  const centralitaWaUrl = `https://wa.me/${CENTRALITA_EAR_OS.replace(/\D/g, '')}?text=${encodeURIComponent(
    `Hola Productora EAR, necesito consulta previa de logística y traslado en ${raw || 'Islas'} para mi evento.`
  )}`;

  if (!archipelago) {
    return {
      isIslandTerritory: false,
      archipelago: null,
      instantCheckoutBlocked: false,
      headline: 'Cobertura peninsular',
      message: 'Cobertura estándar operativa en España peninsular.',
      centralitaPhone: CENTRALITA_EAR_OS,
      centralitaWaUrl,
    };
  }

  return {
    isIslandTerritory: true,
    archipelago,
    instantCheckoutBlocked: true,
    headline: `Consulta previa de logística y traslado (${archipelago})`,
    message: `En ${archipelago} desactivamos el cobro instantáneo en pasarela para validar previamente vuelos, transporte técnico y equipo local. Contacta con Centralita (${CENTRALITA_EAR_OS}).`,
    centralitaPhone: CENTRALITA_EAR_OS,
    centralitaWaUrl,
  };
}

export interface HighTicketProtocolEvaluation {
  readonly isHighTicket: boolean;
  readonly thresholdCents: number;
  readonly requiresHumanProducerReview: boolean;
  readonly blindAutoCheckoutBlocked: boolean;
  readonly reason: string | null;
  readonly centralitaPhone: string;
}

/**
 * Protocolo High-Ticket (> 15.000,00 € o producción técnica compleja):
 * bloquea cierre automático ciego y exige revisión humana de productor (HITL).
 */
export function evaluateHighTicketProtocol(
  totalCents: number,
  options: { readonly complexTechnicalProduction?: boolean } = {},
): HighTicketProtocolEvaluation {
  const safeTotalCents = Math.max(0, Math.round(totalCents));
  const exceedsBudget = safeTotalCents > HIGH_TICKET_THRESHOLD_CENTS;
  const isComplex = options.complexTechnicalProduction === true;
  const isHighTicket = exceedsBudget || isComplex;

  if (!isHighTicket) {
    return {
      isHighTicket: false,
      thresholdCents: HIGH_TICKET_THRESHOLD_CENTS,
      requiresHumanProducerReview: false,
      blindAutoCheckoutBlocked: false,
      reason: null,
      centralitaPhone: CENTRALITA_EAR_OS,
    };
  }

  return {
    isHighTicket: true,
    thresholdCents: HIGH_TICKET_THRESHOLD_CENTS,
    requiresHumanProducerReview: true,
    blindAutoCheckoutBlocked: true,
    reason: exceedsBudget
      ? `Proyecto superior a ${HIGH_TICKET_THRESHOLD_EUR.toLocaleString('es-ES')} €: protocolo High-Ticket activo con revisión obligatoria de Productor en 2 pasos (${CENTRALITA_EAR_OS}).`
      : `Producción técnica compleja: validación obligatoria con Dirección de Producción antes del cobro (${CENTRALITA_EAR_OS}).`,
    centralitaPhone: CENTRALITA_EAR_OS,
  };
}
