import crypto from 'crypto';
import { DEPOSITO_STRIPE_EUR, LOGISTICA_EUR_PER_KM } from '@/lib/constants/ear-os-ssot';

/**
 * Ventana canónica del Price-Lock: 72 horas.
 *
 * Alineada con la doctrina del escaparate (`PRICE_LOCK_HORAS = 72` en
 * `artistas/edwin-agudelo/page.tsx`) y con los Smart-Lock de Stripe del
 * catálogo. Este módulo firmaba 48 h: dos ventanas distintas para la misma
 * promesa comercial («bloqueo de fecha»), lo que rompía el relato único.
 */
export const PRICE_LOCK_HORAS = 72;

/** Variable de entorno que custodia la clave HMAC del Price-Lock. */
export const PRICE_LOCK_SECRET_ENV = 'NEXTAUTH_SECRET';

/**
 * Resuelve la clave de firma del Price-Lock.
 *
 * FAIL-CLOSED (SEC-3 · CONST-3): la versión anterior caía a
 * `'EAR_OS_PRICE_LOCK_KEY_2026'`, una clave pública escrita en el repositorio.
 * Cualquiera que leyera este fichero podía firmar tokens Price-Lock válidos y
 * congelar fechas de la agenda de la Centralita. Sin secreto no se firma: se
 * lanza y el llamador degrada a cotización manual (nunca un token falso).
 */
export function resolvePriceLockSecret(): string {
  const secret = process.env[PRICE_LOCK_SECRET_ENV];
  if (typeof secret !== 'string' || secret.trim().length < 16) {
    throw new Error(
      `PRICE_LOCK_SECRET_MISSING: define ${PRICE_LOCK_SECRET_ENV} (>= 16 caracteres). Sin secreto no se emite Price-Lock.`,
    );
  }
  return secret;
}

export interface MariachiPack {
  id: 'trio-serenata' | 'quinteto-nupcial' | 'mariachi-monumental';
  name: string;
  musiciansCount: number;
  basePrice: number; // Precio base en Euros
  depositAmount: number; // Depósito de reserva fija (100,00 €)
  durationMinutes: number;
  acousticRiderWatts: number; // 12 W/pax homologado
  maxSplLimitDb: number; // Límite legal < 75 dB SPL
  description: string;
  includedFeatures: string[];
  recommendedPax: string;
}

/**
 * Pack comercial de la Centralita.
 *
 * Los `basePrice` (450 / 750 / 1.300) son escalones de CATÁLOGO, no del SSOT
 * sellado: el SSOT sólo sella el suelo solista (`TARIFA_BASE_SOLISTA_EUR`), el
 * techo B2G y el split. Este fichero es su origen único y está exento en
 * `npm run audit:no-magic-money` con ese motivo escrito.
 */
export const MARIACHI_PACKS: Record<string, MariachiPack> = {
  'trio-serenata': {
    id: 'trio-serenata',
    name: 'Trío Serenata Íntima',
    musiciansCount: 3,
    basePrice: 450,
    depositAmount: DEPOSITO_STRIPE_EUR,
    durationMinutes: 45,
    acousticRiderWatts: 480, // Bose S1 Pro (hasta 40 pax)
    maxSplLimitDb: 74,
    description: 'Formato acústico cálido para cócteles, entradas nupciales y aniversarios.',
    includedFeatures: [
      '3 Músicos solistas (Guitarrón, Vihuela, Trompeta/Voz)',
      'Repertorio tradicional mexicano y baladas',
      'Sonido portátil Bose S1 Pro (<75 dB)',
      'Precio cerrado sin comisiones ocultas'
    ],
    recommendedPax: 'Hasta 40 personas'
  },
  'quinteto-nupcial': {
    id: 'quinteto-nupcial',
    name: 'Quinteto Imperial Nupcial (S-Class)',
    musiciansCount: 5,
    basePrice: 750,
    depositAmount: DEPOSITO_STRIPE_EUR,
    durationMinutes: 60,
    acousticRiderWatts: 1200, // Bose F1 812
    maxSplLimitDb: 74.8,
    description: 'La formación estrella para bodas y fincas de lujo. Potencia vocal y balance acústico homologado.',
    includedFeatures: [
      '5 Músicos de gala (2 Trompetas, Guitarrón, Vihuela, Violín/Voz)',
      'Llegada sorpresa y serenata nupcial',
      'Microfonía Shure Beta 87A y PA Bose F1',
      'Certificado acústico de cumplimiento <75 dB para la finca'
    ],
    recommendedPax: '40 a 120 personas'
  },
  'mariachi-monumental': {
    id: 'mariachi-monumental',
    name: 'Mariachi Monumental de Gala',
    musiciansCount: 8,
    basePrice: 1300,
    depositAmount: DEPOSITO_STRIPE_EUR,
    durationMinutes: 90,
    acousticRiderWatts: 2400,
    maxSplLimitDb: 74.9,
    description: 'Espectáculo escénico total para grandes fincas y celebraciones de alto impacto.',
    includedFeatures: [
      '8 Músicos en escena (Sección completa de cuerdas y metales)',
      'Show interactivo con invitados y novios',
      'Técnico de sonido en vivo dedicado',
      'Seguro de responsabilidad civil y homologación B2B'
    ],
    recommendedPax: 'Más de 120 personas'
  }
};

/**
 * Genera un token Price-Lock SHA-256 inmutable válido `PRICE_LOCK_HORAS` (72 h).
 *
 * Lanza `PRICE_LOCK_SECRET_MISSING` si no hay secreto configurado (fail-closed):
 * el llamador debe degradar a cotización manual, nunca emitir un bloqueo con
 * una clave conocida.
 */
export function generatePriceLockToken(packId: string, eventDate: string, clientPhone: string): {
  token: string;
  expiresAt: string;
  depositRequired: number;
} {
  const secret = resolvePriceLockSecret();
  const expiresAt = new Date(Date.now() + PRICE_LOCK_HORAS * 60 * 60 * 1000).toISOString();

  const payload = `${packId}:${eventDate}:${clientPhone}:${expiresAt}:${secret}`;
  const token = crypto.createHash('sha256').update(payload).digest('hex');

  return {
    token,
    expiresAt,
    depositRequired: DEPOSITO_STRIPE_EUR // Depósito inmutable de 100,00 € en Stripe
  };
}

/**
 * Tarifa de desplazamiento de los packs (0,50 €/km del SSOT sellado).
 * Se expone para que ninguna landing de mariachi vuelva a escribirla a mano.
 */
export const MARIACHI_KM_RATE_EUR: number = LOGISTICA_EUR_PER_KM;
