/**
 * ════════════════════════════════════════════════════════════════════════════
 * PACK CABALLO DE TROYA — ESQUEMAS ZOD & VALIDACIÓN FORMAL DE PROVEEDORES
 * ════════════════════════════════════════════════════════════════════════════
 * Ficha Universal de Proveedor (380 campos tipados con esquemas Zod).
 * Interoperabilidad garantizada con el Catálogo SSOT de campos
 * (`src/lib/providers/provider-field-catalog.ts`) y la Doctrina de Mediación Soberana.
 *
 * DOCTRINA DE SEGURIDAD Y CERO FACHADAS:
 *   · Algoritmos matemáticos canónicos: Módulo 23 para DNI/NIE y Dígito de Control
 *     para CIF societario; ISO 13616 Módulo 97 (MOD-97-10) con aritmética BigInt.
 *   · Doctrina del Contact-Gate: Números directos en DIRECTORY_UNCLAIMED se
 *     enmascaran obligatoriamente a la Centralita Oficial (+34 693 693 048).
 *   · Anti-Fraude: Aceptación obligatoria con literal estricto `true`.
 * ════════════════════════════════════════════════════════════════════════════
 */

import { z } from 'zod';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';
import {
  buildProviderFieldSet,
  type ProviderFieldCategoryKey,
  type ProviderFieldDef,
} from './provider-field-catalog';

/**
 * Las 8 categorías universales del Caballo de Troya para incorporación de proveedores.
 */
export const ProviderProfileCategoryEnum = z.enum([
  'FINCA_ALQUILER',
  'RESTAURANTE_BODA',
  'CATERING_BODA',
  'MUSICA_DIRECTO',
  'FOTOGRAFIA_VIDEO',
  'FLORISTERIA_DECORACION',
  'WEDDING_PLANNER',
  'SERVICIOS_COMPLEMENTARIOS',
]);

export type ProviderProfileCategory = z.infer<typeof ProviderProfileCategoryEnum>;

/**
 * Esquema individual de campo de ficha universal.
 * Compatible con la persistencia en PostgreSQL 16 y el catálogo de 380 campos.
 */
export const ProviderProfileFieldSchema = z.object({
  key: z.string().min(2).max(120),
  category: ProviderProfileCategoryEnum,
  publicVisible: z.boolean().default(true),
  sensitive: z.boolean().default(false),
  label: z.string().min(2).max(160),
  value: z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.array(z.string()),
  ]),
  verifiedByAdmin: z.boolean().default(false),
  updatedAt: z.string().datetime(),
});

export type ProviderProfileField = z.infer<typeof ProviderProfileFieldSchema>;

/**
 * Esquema de onboarding y sincronización soberana del Caballo de Troya.
 */
export const ProviderTrojanOnboardingSchema = z.object({
  providerSlug: z.string().regex(/^[a-z0-9-]+$/),
  businessName: z.string().min(2).max(160),
  cifNif: z.string().min(8).max(20),
  contactPhone: z.string().regex(/^\+?[0-9]{9,15}$/),
  billingIban: z.string().regex(/^[A-Z]{2}[0-9]{2}[A-Z0-9]{4,30}$/),
  membershipTier: z.enum([
    'DIRECTORY_UNCLAIMED',
    'CLAIMED_PRO',
    'SOVEREIGN_FOUNDER',
  ]),
  acceptsAntiFraudPolicy: z.literal(true),
  fields: z.array(ProviderProfileFieldSchema),
});

export type ProviderTrojanOnboarding = z.infer<typeof ProviderTrojanOnboardingSchema>;

/**
 * Mapeo canónico entre las 8 categorías del Caballo de Troya y las 12 claves del catálogo de campos.
 */
export const TROJAN_TO_CATALOG_CATEGORY_MAP: Readonly<Record<ProviderProfileCategory, ProviderFieldCategoryKey>> = Object.freeze({
  FINCA_ALQUILER: 'finca',
  RESTAURANTE_BODA: 'catering',
  CATERING_BODA: 'catering',
  MUSICA_DIRECTO: 'musica',
  FOTOGRAFIA_VIDEO: 'foto',
  FLORISTERIA_DECORACION: 'decoracion',
  WEDDING_PLANNER: 'wedding',
  SERVICIOS_COMPLEMENTARIOS: 'servicios',
});

/**
 * Resuelve la categoría canónica de catálogo a partir de la categoría del Caballo de Troya.
 */
export function mapTrojanCategoryToCatalog(category: ProviderProfileCategory): ProviderFieldCategoryKey {
  return TROJAN_TO_CATALOG_CATEGORY_MAP[category] ?? 'servicios';
}

/**
 * Obtiene los campos completos (~380 campos) del catálogo para una categoría del Caballo de Troya o de catálogo.
 */
export function getCategoryFields(category: ProviderProfileCategory | ProviderFieldCategoryKey): readonly ProviderFieldDef[] {
  const catalogKey = category in TROJAN_TO_CATALOG_CATEGORY_MAP
    ? TROJAN_TO_CATALOG_CATEGORY_MAP[category as ProviderProfileCategory]
    : (category as ProviderFieldCategoryKey);
  return buildProviderFieldSet(catalogKey);
}

/* ─────────────────────────────────────────────────────────────────────────────
 * ALGORITMOS MATEMÁTICOS DE VALIDACIÓN FORMAL (CERO VIBE-CODING)
 * ───────────────────────────────────────────────────────────────────────────── */

const DNI_LETTERS = 'TRWAGMYFPDXBNJZSQVHLCKE';
const CIF_LETTERS = 'JABCDEFGHI';

/**
 * Validador formal de CIF, NIF y NIE según normativa tributaria española (AEAT).
 *
 * Algoritmos implementados:
 *   · DNI: Módulo 23 sobre 8 dígitos contra tabla canónica TRWAGMYFPDXBNJZSQVHLCKE.
 *   · NIE: Mapeo de prefijo (X=0, Y=1, Z=2) + 7 dígitos + módulo 23.
 *   · CIF societario: Suma ponderada de posiciones pares e impares (con reducción
 *     de dobles dígitos) + cálculo de dígito de control o letra de control según
 *     el tipo de entidad jurídica (A, B, C, D, E, F, G, H, J, N, P, Q, R, S, U, V, W).
 */
export function validateCifNif(val: string): boolean {
  if (typeof val !== 'string') return false;
  const raw = val.trim().replace(/[-\s]/g, '').toUpperCase();
  if (raw.length !== 9) return false;

  // 1. DNI: 8 dígitos + 1 letra canónica
  if (/^[0-9]{8}[A-Z]$/.test(raw)) {
    const num = parseInt(raw.slice(0, 8), 10);
    const expectedLetter = DNI_LETTERS[num % 23];
    return raw[8] === expectedLetter;
  }

  // 2. NIE: Letra inicial X, Y o Z + 7 dígitos + letra de control
  if (/^[XYZ][0-9]{7}[A-Z]$/.test(raw)) {
    const prefixMap: Record<string, string> = { X: '0', Y: '1', Z: '2' };
    const numStr = prefixMap[raw[0]] + raw.slice(1, 8);
    const num = parseInt(numStr, 10);
    const expectedLetter = DNI_LETTERS[num % 23];
    return raw[8] === expectedLetter;
  }

  // 3. CIF Societario: 1 letra de tipo + 7 dígitos centrales + 1 carácter de control (dígito o letra)
  if (/^[ABCDEFGHJNPQRSUVW][0-9]{7}[0-9A-J]$/.test(raw)) {
    const firstLetter = raw[0];
    const centralDigits = raw.slice(1, 8);
    const controlChar = raw[8];

    // Posiciones pares (índices 1, 3, 5 en 0-based): suma directa
    let evenSum = 0;
    for (let i = 1; i < 7; i += 2) {
      evenSum += parseInt(centralDigits[i], 10);
    }

    // Posiciones impares (índices 0, 2, 4, 6 en 0-based): multiplicar por 2 y sumar dígitos
    let oddSum = 0;
    for (let i = 0; i < 7; i += 2) {
      const prod = parseInt(centralDigits[i], 10) * 2;
      oddSum += Math.floor(prod / 10) + (prod % 10);
    }

    const totalSum = evenSum + oddSum;
    const controlUnit = totalSum % 10;
    const controlDigit = (10 - controlUnit) % 10;
    const controlLetter = CIF_LETTERS[controlDigit];

    // Clasificación legal de tipo de entidad:
    // P, Q, S, R, W: Estrictamente letra de control
    const strictlyLetter = ['P', 'Q', 'S', 'R', 'W'].includes(firstLetter);
    // A, B, E, H: Estrictamente número de control
    const strictlyDigit = ['A', 'B', 'E', 'H'].includes(firstLetter);

    if (strictlyLetter) {
      return controlChar === controlLetter;
    }
    if (strictlyDigit) {
      return controlChar === String(controlDigit);
    }
    // Entidades mixtas (C, D, F, G, J, N, U, V): Aceptan dígito o letra equivalente
    return controlChar === String(controlDigit) || controlChar === controlLetter;
  }

  return false;
}

/**
 * Validador bancario internacional de IBAN conforme a la norma ISO 13616.
 *
 * Emplea aritmética de enteros gigantes (BigInt) para computar el MOD-97-10
 * exacto sin sufrir pérdida de precisión por punto flotante de IEEE 754.
 * En España (ES) exige exactamente 24 caracteres alfanuméricos.
 */
export function validateIbanIso13616(val: string): boolean {
  if (typeof val !== 'string') return false;
  const raw = val.trim().replace(/[-\s]/g, '').toUpperCase();

  // Validación de longitud estructural según ISO 13616 (15 a 34 caracteres)
  if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$/.test(raw)) {
    return false;
  }

  // Cláusula territorial para España: exactamente 24 caracteres numéricos tras el país
  if (raw.startsWith('ES') && (!/^ES[0-9]{22}$/.test(raw) || raw.length !== 24)) {
    return false;
  }

  // Reorganización ISO 13616: Mover los 4 primeros caracteres al final
  const rearranged = raw.slice(4) + raw.slice(0, 4);

  // Conversión alfabética: A = 10, B = 11, ..., Z = 35
  let numericString = '';
  for (let i = 0; i < rearranged.length; i++) {
    const code = rearranged.charCodeAt(i);
    if (code >= 65 && code <= 90) {
      numericString += String(code - 55);
    } else if (code >= 48 && code <= 57) {
      numericString += rearranged[i];
    } else {
      return false;
    }
  }

  // Verificación aritmética formal: numericString % 97 === 1
  try {
    const ibanBigInt = BigInt(numericString);
    return ibanBigInt % 97n === 1n;
  } catch {
    return false;
  }
}

/**
 * Formateador y guardián de la Doctrina del Contact-Gate.
 *
 * Para cuentas 'DIRECTORY_UNCLAIMED', el teléfono NUNCA se expone públicamente;
 * se canaliza obligatoriamente hacia la Centralita Oficial de EAR OS (+34 693 693 048).
 * En cuentas verificadas de pago ('CLAIMED_PRO', 'SOVEREIGN_FOUNDER'), se devuelve
 * el teléfono operativo formateado con código de país.
 */
export function formatContactGatePhone(phone: string, tier: string): string {
  if (tier === 'DIRECTORY_UNCLAIMED') {
    return CENTRALITA_EAR_OS;
  }

  if (typeof phone !== 'string') return CENTRALITA_EAR_OS;
  const cleaned = phone.trim().replace(/[\s-]/g, '');

  if (!/^\+?[0-9]{9,15}$/.test(cleaned)) {
    return CENTRALITA_EAR_OS;
  }

  // Formato español estándar si son 9 dígitos o empieza con +34
  if (/^[6789][0-9]{8}$/.test(cleaned)) {
    return `+34 ${cleaned.slice(0, 3)} ${cleaned.slice(3, 6)} ${cleaned.slice(6, 9)}`;
  }
  if (/^\+34[6789][0-9]{8}$/.test(cleaned)) {
    const local = cleaned.slice(3);
    return `+34 ${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6, 9)}`;
  }

  return cleaned;
}

/* ─────────────────────────────────────────────────────────────────────────────
 * EXTENSIÓN CABALLO DE TROYA TOTAL — OLEADA 1 (380 + 397 CAMPOS UNIFICADOS)
 * ───────────────────────────────────────────────────────────────────────────── */

export const CanonicalVerticalEnum = z.enum([
  'FINCAS_Y_ESPACIOS',
  'MUSICA_Y_ESPECTACULOS',
  'CATERING_Y_GASTRONOMIA',
  'FOTO_Y_VIDEO',
  'SONIDO_E_ILUMINACION',
  'SERVICIOS_COMPLEMENTARIOS',
]);

export type CanonicalVertical = z.infer<typeof CanonicalVerticalEnum>;

export const CANONICAL_VERTICAL_LABELS: Readonly<Record<CanonicalVertical, string>> = Object.freeze({
  FINCAS_Y_ESPACIOS: 'Fincas y Espacios',
  MUSICA_Y_ESPECTACULOS: 'Música y Espectáculos',
  CATERING_Y_GASTRONOMIA: 'Catering y Gastronomía',
  FOTO_Y_VIDEO: 'Foto y Vídeo',
  SONIDO_E_ILUMINACION: 'Sonido e Iluminación',
  SERVICIOS_COMPLEMENTARIOS: 'Servicios Complementarios',
});

export const SECTOR_TO_VERTICAL_MAP: Readonly<Record<string, CanonicalVertical>> = Object.freeze({
  finca: 'FINCAS_Y_ESPACIOS',
  fincas: 'FINCAS_Y_ESPACIOS',
  finca_alquiler: 'FINCAS_Y_ESPACIOS',
  masia: 'FINCAS_Y_ESPACIOS',
  masias: 'FINCAS_Y_ESPACIOS',
  cortijo: 'FINCAS_Y_ESPACIOS',
  hacienda: 'FINCAS_Y_ESPACIOS',
  palacio: 'FINCAS_Y_ESPACIOS',
  castillo: 'FINCAS_Y_ESPACIOS',
  hotel: 'FINCAS_Y_ESPACIOS',
  hoteles: 'FINCAS_Y_ESPACIOS',
  salon: 'FINCAS_Y_ESPACIOS',
  restaurante: 'FINCAS_Y_ESPACIOS',
  restaurante_boda: 'FINCAS_Y_ESPACIOS',
  bodega: 'FINCAS_Y_ESPACIOS',
  espacio_corporativo: 'FINCAS_Y_ESPACIOS',
  espacios: 'FINCAS_Y_ESPACIOS',
  carpa: 'FINCAS_Y_ESPACIOS',
  catering: 'CATERING_Y_GASTRONOMIA',
  catering_boda: 'CATERING_Y_GASTRONOMIA',
  banquetes: 'CATERING_Y_GASTRONOMIA',
  foodtruck: 'CATERING_Y_GASTRONOMIA',
  tartas: 'CATERING_Y_GASTRONOMIA',
  reposteria: 'CATERING_Y_GASTRONOMIA',
  mesa_dulce: 'CATERING_Y_GASTRONOMIA',
  cortador_jamon: 'CATERING_Y_GASTRONOMIA',
  cocteleria: 'CATERING_Y_GASTRONOMIA',
  musica: 'MUSICA_Y_ESPECTACULOS',
  musica_directo: 'MUSICA_Y_ESPECTACULOS',
  mariachi: 'MUSICA_Y_ESPECTACULOS',
  mariachis: 'MUSICA_Y_ESPECTACULOS',
  solista: 'MUSICA_Y_ESPECTACULOS',
  orquesta: 'MUSICA_Y_ESPECTACULOS',
  banda: 'MUSICA_Y_ESPECTACULOS',
  cuarteto: 'MUSICA_Y_ESPECTACULOS',
  flamenco: 'MUSICA_Y_ESPECTACULOS',
  gospel: 'MUSICA_Y_ESPECTACULOS',
  animacion: 'MUSICA_Y_ESPECTACULOS',
  espectaculos: 'MUSICA_Y_ESPECTACULOS',
  shows_ecuestres: 'MUSICA_Y_ESPECTACULOS',
  senior_care: 'MUSICA_Y_ESPECTACULOS',
  dj: 'SONIDO_E_ILUMINACION',
  discomovil: 'SONIDO_E_ILUMINACION',
  sonido: 'SONIDO_E_ILUMINACION',
  iluminacion: 'SONIDO_E_ILUMINACION',
  produccion_tecnica: 'SONIDO_E_ILUMINACION',
  escenarios: 'SONIDO_E_ILUMINACION',
  led: 'SONIDO_E_ILUMINACION',
  foto: 'FOTO_Y_VIDEO',
  fotografia: 'FOTO_Y_VIDEO',
  video: 'FOTO_Y_VIDEO',
  fotografia_video: 'FOTO_Y_VIDEO',
  fotomaton: 'FOTO_Y_VIDEO',
  videomaton: 'FOTO_Y_VIDEO',
  dron: 'FOTO_Y_VIDEO',
  floristeria: 'SERVICIOS_COMPLEMENTARIOS',
  decoracion: 'SERVICIOS_COMPLEMENTARIOS',
  floristeria_decoracion: 'SERVICIOS_COMPLEMENTARIOS',
  wedding: 'SERVICIOS_COMPLEMENTARIOS',
  wedding_planner: 'SERVICIOS_COMPLEMENTARIOS',
  moda: 'SERVICIOS_COMPLEMENTARIOS',
  joyeria: 'SERVICIOS_COMPLEMENTARIOS',
  transporte: 'SERVICIOS_COMPLEMENTARIOS',
  autobus: 'SERVICIOS_COMPLEMENTARIOS',
  coches: 'SERVICIOS_COMPLEMENTARIOS',
  invitaciones: 'SERVICIOS_COMPLEMENTARIOS',
  detalles: 'SERVICIOS_COMPLEMENTARIOS',
  servicios: 'SERVICIOS_COMPLEMENTARIOS',
  servicios_complementarios: 'SERVICIOS_COMPLEMENTARIOS',
});

export function mapSectorToCanonicalVertical(rawCategory: string | null | undefined): {
  vertical: CanonicalVertical;
  subsector: string;
} {
  const normalized = String(rawCategory ?? 'servicios')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  if (normalized in SECTOR_TO_VERTICAL_MAP) {
    return {
      vertical: SECTOR_TO_VERTICAL_MAP[normalized],
      subsector: normalized,
    };
  }
  for (const [key, vertical] of Object.entries(SECTOR_TO_VERTICAL_MAP)) {
    if (normalized.includes(key)) {
      return { vertical, subsector: normalized || 'servicios' };
    }
  }
  return {
    vertical: 'SERVICIOS_COMPLEMENTARIOS',
    subsector: normalized || 'servicios',
  };
}

export const CancellationPolicyEnum = z.enum(['FLEXIBLE', 'MODERATE', 'STRICT']);
export type CancellationPolicyType = z.infer<typeof CancellationPolicyEnum>;

export const CANCELLATION_POLICY_DESCRIPTIONS: Readonly<Record<CancellationPolicyType, string>> = Object.freeze({
  FLEXIBLE: 'Flexible: reembolso del 100 % de la señal cancelando hasta 14 días antes del evento.',
  MODERATE: 'Moderada: reembolso del 100 % de la señal cancelando hasta 30 días antes del evento.',
  STRICT: 'Estricta: señal no reembolsable salvo causa de fuerza mayor acreditada.',
});

export const STANDARD_72_FAQ_KEYS: readonly string[] = Object.freeze([
  'exclusividad_un_evento_dia',
  'aforo_minimo_pax',
  'aforo_maximo_banquete_pax',
  'aforo_maximo_coctel_pax',
  'plan_lluvia_carpa_o_salon_alternativo',
  'hora_limite_evento',
  'ampliacion_horario_disponible',
  'precio_hora_extra_eur',
  'sonido_propio_incluido',
  'limitador_acustico_db',
  'musica_en_directo_exterior_permitida',
  'horario_musica_exterior',
  'canon_sgae_incluido',
  'cocina_propia',
  'admite_catering_externo',
  'canon_catering_externo_eur',
  'menus_desde_eur_pax',
  'prueba_menu_incluida',
  'personas_incluidas_prueba_menu',
  'adaptacion_celiacos_sin_coste',
  'menus_veganos_vegetarianos',
  'menus_halal_kosher',
  'gestion_alergenos_9_categorias',
  'barra_libre_duracion_horas',
  'recena_disponible',
  'espacio_ceremonia_civil',
  'alojamiento_en_finca',
  'habitaciones_disponibles',
  'suite_nupcial_incluida',
  'aparcamiento_privado',
  'plazas_aparcamiento',
  'acceso_autocar_grande',
  'accesibilidad_movilidad_reducida',
  'aseos_adaptados',
  'zona_infantil_o_animacion',
  'cuidador_infantil_disponible',
  'admite_mascotas_en_ceremonia',
  'permite_fuegos_frios_o_chispas',
  'permite_confeti_biodegradable',
  'hora_montaje_proveedores',
  'hora_desmontaje_limite',
  'toma_corriente_trifasica',
  'grupo_electrogeno_respaldo',
  'potencia_acustica_maxima_watts',
  'microfonia_inalambrica_incluida',
  'tecnico_sonido_en_sala',
  'iluminacion_arquitectonica_incluida',
  'iluminacion_dmx_pista_baile',
  'proyector_o_pantalla_led',
  'desplazamiento_km_incluidos',
  'coste_km_adicional_eur',
  'cobertura_provincias_limitrofes',
  'capacidad_eventos_simultaneos_dia',
  'seguro_rc_vigente_1m',
  'contrato_por_escrito',
  'politica_cancelacion',
  'anticipo_reserva_porcentaje_o_fijo',
  'segundo_pago_antes_evento',
  'iva_incluido_o_desglosado',
  'tipo_iva_aplicable_porcentaje',
  'idiomas_atencion_es_en',
  'coordinador_dia_evento_incluido',
  'seating_planner_compatible',
  'mesas_rango_comensales',
  'manteleria_mobiliario_incluido',
  'iluminacion_emergencia_y_salida',
  'dron_permitido_en_recinto',
  'hora_entrega_galeria_fotos_dias',
  'video_4k_o_resumen_incluido',
  'equipo_tecnico_repuesto_in_situ',
  'atencion_b2b_empresas_factura',
  'admisibilidad_contrato_menor_b2g',
]);

export const ProviderFaqMapSchema = z.record(
  z.string().min(2).max(120),
  z.union([z.boolean(), z.number(), z.string().max(400), z.enum(['si', 'no', 'consultar'])]),
);

export const FieldSourceOriginEnum = z.enum([
  'PORTAL_PROVEEDOR',
  'VERIFICADO_ADMIN',
  'HTML_COSECHADO',
]);
export type FieldSourceOrigin = z.infer<typeof FieldSourceOriginEnum>;

const FIELD_SOURCE_PRIORITY: Readonly<Record<FieldSourceOrigin, number>> = {
  HTML_COSECHADO: 1,
  VERIFICADO_ADMIN: 2,
  PORTAL_PROVEEDOR: 3,
};

export function canOverwriteFieldByPrecedence(
  existingSource: FieldSourceOrigin | null | undefined,
  incomingSource: FieldSourceOrigin,
): boolean {
  if (!existingSource) return true;
  return FIELD_SOURCE_PRIORITY[incomingSource] >= FIELD_SOURCE_PRIORITY[existingSource];
}

export const ProviderCompletionInputSchema = z.object({
  realPhotosCount: z.number().int().min(0),
  hasStructuredRates: z.boolean(),
  answeredFaqsCount: z.number().int().min(0),
  hasActiveCalendar: z.boolean(),
  hasVerifiedIdentityAndPhone: z.boolean(),
});

export type ProviderCompletionInput = z.infer<typeof ProviderCompletionInputSchema>;

export interface ProviderCompletionResult {
  readonly completionPct: number;
  readonly matchmakerEligible: boolean;
  readonly breakdown: {
    readonly photosPts: number;
    readonly ratesPts: number;
    readonly faqsPts: number;
    readonly calendarPts: number;
    readonly identityPts: number;
  };
}

/**
 * Fórmula ponderada oficial (0–100 %):
 * Fotos reales >= 6 (25 %), Tarifas estructuradas (25 %), FAQs >= 15 (20 %),
 * Calendario activo (15 %), Verificación fiscal/identidad (15 %).
 */
export function computeWeightedCompletionPct(
  input: ProviderCompletionInput,
): ProviderCompletionResult {
  const photosPts =
    input.realPhotosCount >= 6
      ? 25
      : Math.round((Math.max(0, input.realPhotosCount) / 6) * 25);
  const ratesPts = input.hasStructuredRates ? 25 : 0;
  const faqsPts =
    input.answeredFaqsCount >= 15
      ? 20
      : Math.round((Math.max(0, input.answeredFaqsCount) / 15) * 20);
  const calendarPts = input.hasActiveCalendar ? 15 : 0;
  const identityPts = input.hasVerifiedIdentityAndPhone ? 15 : 0;
  const completionPct = Math.max(
    0,
    Math.min(100, photosPts + ratesPts + faqsPts + calendarPts + identityPts),
  );
  return {
    completionPct,
    matchmakerEligible: completionPct >= 70 && input.hasVerifiedIdentityAndPhone,
    breakdown: {
      photosPts,
      ratesPts,
      faqsPts,
      calendarPts,
      identityPts,
    },
  };
}

export const ProviderTrojanUnifiedProfileSchema = ProviderTrojanOnboardingSchema.extend({
  canonicalVertical: CanonicalVerticalEnum,
  subsector: z.string().trim().min(2).max(80),
  additionalProvinces: z.array(z.string().trim().min(2).max(80)).max(52).default([]),
  serviceRadiusKm: z.number().int().min(0).max(1500).default(100),
  dailyConcurrentCapacity: z.number().int().min(1).max(50).default(1),
  cancellationPolicy: CancellationPolicyEnum.default('MODERATE'),
  vatRateBps: z.union([z.literal(2100), z.literal(1000), z.literal(0)]).default(2100),
  faqMap: ProviderFaqMapSchema.default({}),
  completionPct: z.number().int().min(0).max(100).default(0),
});

export type ProviderTrojanUnifiedProfile = z.infer<typeof ProviderTrojanUnifiedProfileSchema>;

/** Validación estricta de capacidad simultánea por fecha (`confirmedBookingsOnDate < dailyConcurrentCapacity`). */
export function hasDailyConcurrentAvailability(
  confirmedBookingsOnDate: number,
  dailyConcurrentCapacity: number,
): boolean {
  const safeCap = Math.max(1, Math.round(dailyConcurrentCapacity));
  const safeBooked = Math.max(0, Math.round(confirmedBookingsOnDate));
  return safeBooked < safeCap;
}
