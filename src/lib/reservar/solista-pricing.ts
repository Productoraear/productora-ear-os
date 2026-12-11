/**
 * ════════════════════════════════════════════════════════════════════════════
 * PRESUPUESTO CANÓNICO DEL CONFIGURADOR `/reservar/solista` · CAPA PURA
 * ════════════════════════════════════════════════════════════════════════════
 * Una sola aritmética para tres consumidores que antes la repetían a mano:
 *
 *   1. `WhatsAppPriceLockGenerator.tsx` — el enlace que el CEO envía a una
 *      novia o a un ayuntamiento (antes con una tabla de precios inventada).
 *   2. `api/reservar/solista/deposit/route.ts` — el GUARD server-side:
 *      un `totalEstimado` manipulado se rechaza con HTTP 400, jamás se guarda.
 *   3. Test de contrato (`solista-deposit-contract.test.ts`).
 *
 * Reglas (INV-01 · INV-03 · INV-10):
 *   · La tarifa base sale del formato SSOT (`getArtistFormat` → `MARIACHI_FORMATS`
 *     → `PRICING_CATALOG`). Cero precios hardcodeados.
 *   · La logística es la ÚNICA implementación autorizada:
 *     `computeSovereignLogistics` (franquicia 100 km, 0,50 €/km, hotel > 200 km
 *     o fin ≥ 01:00).
 *   · Aritmética en CÉNTIMOS ENTEROS: cero floats IEEE-754 en el importe final.
 *
 * Módulo isomorfo: no importa `node:*`, Prisma ni Stripe. Seguro en cliente.
 * ════════════════════════════════════════════════════════════════════════════
 */

import { getArtistFormat, ARTIST_FORMATS, type SClassArtistFormat } from './solista-catalog';
import { computeSovereignLogistics } from '../pricing/logistics';
import type { MariachiFormatId } from '../mariachi/mariachi-formats';

/** Tolerancia de comparación: 0,01 € (un céntimo). Dos cifras que difieren en
 *  más de un céntimo NO son el mismo presupuesto y el guard las rechaza. */
export const TOLERANCIA_CENTIMOS = 1;

export interface SolistaPresupuesto {
  /** Perfil del configurador realmente aplicado (nunca `null`). */
  readonly formato: SClassArtistFormat;
  /** Tarifa base del formato, derivada del SSOT. */
  readonly tarifaBaseEur: number;
  /** Kilómetros facturables tras la franquicia. */
  readonly kmFacturables: number;
  /** Coste de desplazamiento (euros). */
  readonly desplazamientoEur: number;
  /** Suplemento hotelero aplicado (0,00 € si no procede). */
  readonly hotelEur: number;
  /** Presupuesto total canónico (euros, redondeado a céntimos). */
  readonly totalEur: number;
  /** El mismo total en céntimos enteros (fuente de verdad al comparar). */
  readonly totalCents: number;
}

export interface SolistaPresupuestoInput {
  /** Id de perfil (`edwin-solista`) o id SSOT (`gala`). */
  readonly formato: string | null | undefined;
  readonly distanciaKm: number;
  /** Hora de fin `HH:MM`. Vacío = sin dato (no fuerza hotel por hora). */
  readonly horaFin?: string;
}

/**
 * Resuelve el perfil del configurador admitiendo el id canónico del SSOT
 * (`solista` / `cuarteto` / `gala` / `monumental`), porque los enlaces
 * históricos de las landings usan ambos vocabularios.
 *
 * `null` cuando el id no pertenece al catálogo: el llamador decide si degrada
 * (preselección) o rechaza (guard de dinero).
 */
export function resolveSolistaFormat(
  formato: string | null | undefined,
): SClassArtistFormat | null {
  const directo = getArtistFormat(formato);
  if (directo) return directo;
  if (typeof formato !== 'string' || formato.trim().length === 0) return null;

  const clave = formato.trim().toLowerCase();
  const match = ARTIST_FORMATS.find(
    (candidato) => candidato.ssotFormatId !== null && candidato.ssotFormatId === clave,
  );
  return match ?? null;
}

/** ¿El id pertenece al catálogo SSOT de formatos mariachi? */
export function isFormatoSsot(formato: unknown): formato is MariachiFormatId {
  if (typeof formato !== 'string') return false;
  const clave = formato.trim().toLowerCase();
  return ARTIST_FORMATS.some((candidato) => candidato.ssotFormatId === clave);
}

/** Formato por defecto del configurador (Artista Insignia). Nunca `null`. */
export function defaultSolistaFormat(): SClassArtistFormat {
  const insignia = resolveSolistaFormat('edwin-solista');
  if (!insignia) {
    throw new Error('SOLISTA_FORMAT_CATALOG_EMPTY: el catálogo no contiene el perfil de insignia.');
  }
  return insignia;
}

/**
 * Presupuesto canónico de un formato del configurador.
 *
 * La tarifa base NUNCA se acepta del cliente: se lee del SSOT. Lo único que
 * aporta la petición es la distancia y la hora de fin, y ambas pasan por el
 * motor logístico canónico (que ya sanea NaN, negativos y distancias absurdas).
 */
export function computeSolistaPresupuesto(input: SolistaPresupuestoInput): SolistaPresupuesto {
  const formato = resolveSolistaFormat(input.formato) ?? defaultSolistaFormat();
  const logistica = computeSovereignLogistics(input.distanciaKm, input.horaFin);

  const baseCents = Math.round(formato.baseRate * 100);
  const desplazamientoCents = Math.round(logistica.travelCost * 100);
  const hotelCents = Math.round(logistica.hotelSupplement * 100);
  const totalCents = baseCents + desplazamientoCents + hotelCents;

  return {
    formato,
    tarifaBaseEur: baseCents / 100,
    kmFacturables: logistica.billableKm,
    desplazamientoEur: desplazamientoCents / 100,
    hotelEur: hotelCents / 100,
    totalEur: totalCents / 100,
    totalCents,
  };
}

export type PresupuestoMismatchReason =
  | 'FORMATO_DESCONOCIDO'
  | 'TOTAL_ESTIMADO_AUSENTE'
  | 'TOTAL_ESTIMADO_NO_FINITO'
  | 'TOTAL_ESTIMADO_NO_COINCIDE';

export interface PresupuestoVerification {
  readonly ok: boolean;
  readonly reason: PresupuestoMismatchReason | null;
  /** Total que el cliente declaró (céntimos), `null` si no era un número. */
  readonly declaradoCents: number | null;
  /** Total canónico (céntimos), `null` si el formato no era resoluble. */
  readonly canonicoCents: number | null;
  readonly presupuesto: SolistaPresupuesto | null;
}

/**
 * GUARD de dinero: compara el importe declarado por el cliente con el cálculo
 * canónico del formato y la distancia.
 *
 * `ok:false` ⇒ la ruta de depósito responde HTTP 400 con `errorCode` y NO
 * toca la base de datos. Un presupuesto manipulado (350 € enviados para un
 * ensamble de 1.300 €) deja de convertirse en una reserva real.
 */
export function verifySolistaPresupuesto(input: {
  readonly formato: string | null | undefined;
  readonly distanciaKm: number;
  readonly horaFin?: string;
  readonly totalEstimado: unknown;
}): PresupuestoVerification {
  const formato = resolveSolistaFormat(input.formato);
  if (!formato) {
    return {
      ok: false,
      reason: 'FORMATO_DESCONOCIDO',
      declaradoCents: null,
      canonicoCents: null,
      presupuesto: null,
    };
  }

  const presupuesto = computeSolistaPresupuesto({
    formato: formato.id,
    distanciaKm: input.distanciaKm,
    horaFin: input.horaFin,
  });

  if (
    input.totalEstimado === undefined ||
    input.totalEstimado === null ||
    input.totalEstimado === ''
  ) {
    return {
      ok: false,
      reason: 'TOTAL_ESTIMADO_AUSENTE',
      declaradoCents: null,
      canonicoCents: presupuesto.totalCents,
      presupuesto,
    };
  }

  const numeric =
    typeof input.totalEstimado === 'number' ? input.totalEstimado : Number(input.totalEstimado);

  if (!Number.isFinite(numeric)) {
    return {
      ok: false,
      reason: 'TOTAL_ESTIMADO_NO_FINITO',
      declaradoCents: null,
      canonicoCents: presupuesto.totalCents,
      presupuesto,
    };
  }

  const declaradoCents = Math.round(numeric * 100);
  const coincide = Math.abs(declaradoCents - presupuesto.totalCents) <= TOLERANCIA_CENTIMOS;

  return {
    ok: coincide,
    reason: coincide ? null : 'TOTAL_ESTIMADO_NO_COINCIDE',
    declaradoCents,
    canonicoCents: presupuesto.totalCents,
    presupuesto,
  };
}

/** Código de máquina del rechazo (viaja en el cuerpo HTTP 400). */
export const SOLISTA_PRESUPUESTO_ERROR_CODE = 'PRESUPUESTO_NO_COINCIDE_CON_CALCULO_CANONICO';

/**
 * Mensaje humano del rechazo: dice las dos cifras exactas para que quien
 * depure no tenga que abrir la base de datos.
 */
export function describePresupuestoMismatch(result: PresupuestoVerification): string {
  const canonico =
    result.canonicoCents === null ? 'N/D' : (result.canonicoCents / 100).toFixed(2);
  const declarado =
    result.declaradoCents === null ? 'N/D' : (result.declaradoCents / 100).toFixed(2);

  switch (result.reason) {
    case 'FORMATO_DESCONOCIDO':
      return 'El formato solicitado no existe en el catálogo canónico. Selecciona un formato válido antes del bloqueo.';
    case 'TOTAL_ESTIMADO_AUSENTE':
      return `Falta el presupuesto total de la reserva. El cálculo canónico para este formato es ${canonico} €.`;
    case 'TOTAL_ESTIMADO_NO_FINITO':
      return 'El presupuesto total no es un número válido. Recalcula la reserva antes de bloquear la fecha.';
    default:
      return `El presupuesto declarado (${declarado} €) no coincide con el cálculo canónico (${canonico} €). Recalcula la reserva: el importe no puede fijarse desde el navegador.`;
  }
}

export type { SClassArtistFormat };
