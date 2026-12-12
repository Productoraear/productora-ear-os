import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  LIMITE_SPL_DB,
  RESERVA_BLOQUEO_PCT,
  WATTS_PER_PAX,
} from '@/lib/constants/ear-os-ssot';
import { HOME_ACT_VERTICAL_LABELS, type HomeActVertical } from '@/lib/home-acts/home-acts-contract';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * 🌌 PORTALES DE VERTICAL — CANON DEL DOBLE TÚNEL COGNITIVO (DIRECTIVA CEO §3)
 * ════════════════════════════════════════════════════════════════════════════
 * Un portal por vertical (7), un motor común (`DualTunnelPortal`):
 *   · Túnel A (Neural / Conversacional) → Concierge (WhatsApp/Centralita).
 *   · Túnel B (Visual / Chips) → Ocasión + Localidad + Momento Clímax.
 *   · Diagnóstico logístico desde el Hub Méntrida (100 km exentos · 0,50 €/km).
 *   · Selector de repertorio (35 temas canónicos — sólo música).
 *   · Embudo elástico de 3 a 20 pasos asistidos.
 *   · Condición financiera soberana: 50 % reserva Stripe (Edwin Agudelo) vs
 *     100,00 € Price-Lock (terceros) · Centralita siempre presente.
 *
 * INVARIANTES:
 *   · Cifras 100 % SSOT (INV-10): depósito, split, límite SPL, W/pax.
 *   · Cero marcas de terceros en copy público (JUR-4 · AMD-2): el "rider" se
 *     describe por especificación (12 W/pax · < 75 dB SPL), no por marca.
 *   · El repertorio se interpreta con derechos de gestión colectiva (SGAE):
 *     se lista como selector comercial, nunca como titularidad (JUR-1).
 * ════════════════════════════════════════════════════════════════════════════
 */

export interface PortalChipOption {
  readonly id: string;
  readonly label: string;
}

export interface VerticalPortalContent {
  readonly verticalKey: HomeActVertical;
  readonly actNumber: string;
  readonly name: string;
  readonly heroTitle: string;
  readonly heroCopy: string;
  readonly heroImage: string;
  readonly features: readonly string[];
  readonly occasions: readonly PortalChipOption[];
  readonly localities: readonly PortalChipOption[];
  readonly climaxMoments: readonly PortalChipOption[];
  /** 35 temas canónicos — solo presente en música (Edwin Agudelo). */
  readonly repertoire: readonly string[] | null;
  /** `true` = condición soberana del 50 % de reserva en Stripe (Edwin). */
  readonly isEdwinSoloist: boolean;
  /** Pasos base del embudo elástico (crece con cada chip respondido). */
  readonly funnelStepsBase: number;
}

/** Localidades hub del Túnel B (las 52 provincias viven en el selector + API). */
const HUB_LOCALITIES: readonly PortalChipOption[] = Object.freeze([
  { id: 'madrid', label: 'Madrid' },
  { id: 'toledo', label: 'Toledo' },
  { id: 'barcelona', label: 'Barcelona' },
  { id: 'valencia', label: 'Valencia' },
  { id: 'sevilla', label: 'Sevilla' },
  { id: 'bilbao', label: 'Bilbao' },
  { id: 'zaragoza', label: 'Zaragoza' },
  { id: 'malaga', label: 'Málaga' },
]);

/** Los 35 temas canónicos del repertorio (selector comercial · SGAE). */
export const REPERTORIO_35_TEMAS: readonly string[] = Object.freeze([
  'Las Mañanitas',
  'El Rey',
  'Cielito Lindo',
  'Volver, Volver',
  'Si Nos Dejan',
  'Bésame Mucho',
  'Amor Eterno',
  'Motivos',
  'El Pastor',
  'La Bikina',
  'Cucurrucucú Paloma',
  'México Lindo y Querido',
  'El Son de la Negra',
  'Guadalajara',
  'La Malagueña',
  'El Mariachi',
  'Serenata Huasteca',
  'Huapango de Moncayo',
  'El Relámpago',
  'Camino de Guanajuato',
  'La Llorona',
  'Canción Mixteca',
  'Dios Nunca Muere',
  'Rayando el Sol',
  'Aunque No Sea Mayo',
  'El Sinaloense',
  'La Charreada',
  'El Toro Relajo',
  'El Jinete',
  'La Adelita',
  'Quince Primaveras',
  'Mi Niña Bonita',
  'De Niña a Mujer',
  'Madrecita Querida',
  'El Patas Blancas',
]);

/** Canon de los 7 portales (una entrada por vertical, 0 duplicación). */
export const VERTICAL_PORTALS: Record<HomeActVertical, VerticalPortalContent> = {
  musica: {
    verticalKey: 'musica',
    actNumber: 'ACTO I',
    name: HOME_ACT_VERTICAL_LABELS.musica,
    heroTitle: 'Música & Espectáculos de Gala',
    heroCopy:
      'Edwin Agudelo, voz lírica de gala con Mariachi Imperial y formación clásica. Repertorio acordado de antemano, rider acústico homologado y 45 minutos de margen de montaje.',
    heroImage: '/images/banana/mariachi_gala_sunset.jpg',
    features: [
      `Reserva de agenda al ${Math.round(RESERVA_BLOQUEO_PCT * 100)}% en Stripe (bloqueo atómico)`,
      `Suelo canónico ${DEPOSITO_STRIPE_EUR.toFixed(0)},00 € → ${Math.round(RESERVA_BLOQUEO_PCT * 100)}% de reserva (Paciente Cero)`,
      '45 min de margen acústico y equipo autónomo de alta gama',
      `Selector de repertorio con ${REPERTORIO_35_TEMAS.length} temas canónicos`,
    ],
    occasions: [
      { id: 'boda', label: 'Boda' },
      { id: 'serenata', label: 'Serenata' },
      { id: 'cumpleanos', label: 'Cumpleaños' },
      { id: 'aniversario', label: 'Aniversario' },
      { id: 'corporativo', label: 'Corporativo' },
      { id: 'patronales', label: 'Fiestas patronales' },
      { id: 'vimume', label: 'Residencia VIMUME' },
    ],
    localities: HUB_LOCALITIES,
    climaxMoments: [
      { id: 'entrada-sorpresa', label: 'Entrada sorpresa' },
      { id: 'balcon', label: 'Balcón' },
      { id: 'brindis', label: 'Brindis' },
      { id: 'fiesta', label: 'Fiesta' },
      { id: 'homenaje', label: 'Homenaje' },
      { id: 'primer-baile', label: 'Primer baile' },
    ],
    repertoire: REPERTORIO_35_TEMAS,
    isEdwinSoloist: true,
    funnelStepsBase: 4,
  },
  fincas: {
    verticalKey: 'fincas',
    actNumber: 'ACTO II',
    name: HOME_ACT_VERTICAL_LABELS.fincas,
    heroTitle: 'Asadores, Caseríos & Espacios Ancestrales',
    heroCopy:
      'Restaurante Otzarreta, bodegas y fincas homologadas con menús de temporada 2026. Bloquea el sábado con la fianza 100 % deducible de la liquidación final.',
    heroImage: '/images/cinematic/acto-01-sala.webp',
    features: [
      `Depósito precio garantizado de ${DEPOSITO_STRIPE_EUR.toFixed(0)},00 € · 100 % deducible`,
      'Menús de temporada 2026 blindados por ficha (Otzarreta · Ezkertza Berria)',
      'Red Soberana de 52 provincias con teléfono verificable',
      'Cerradura de agenda en el instante en que se paga la fianza',
    ],
    occasions: [
      { id: 'boda', label: 'Boda' },
      { id: 'banquete', label: 'Banquete' },
      { id: 'comunion', label: 'Comunión' },
      { id: 'empresa', label: 'Evento de empresa' },
      { id: 'bautizo', label: 'Bautizo' },
    ],
    localities: HUB_LOCALITIES,
    climaxMoments: [
      { id: 'primer-baile', label: 'Primer baile' },
      { id: 'brindis', label: 'Brindis' },
      { id: 'ceremonia', label: 'Ceremonia' },
      { id: 'noche', label: 'Noche' },
    ],
    repertoire: null,
    isEdwinSoloist: false,
    funnelStepsBase: 3,
  },
  catering: {
    verticalKey: 'catering',
    actNumber: 'ACTO III',
    name: HOME_ACT_VERTICAL_LABELS.catering,
    heroTitle: 'Catering & Gastronomía en Directo',
    heroCopy:
      'Parrilla ancestral, cortadores de jamón y show-cooking a pie de evento. La gastronomía se convierte en espectáculo con trazabilidad de menú y alérgenos.',
    heroImage: '/images/banana/catering_minimal.jpg',
    features: [
      `Peaje de reserva precio garantizado ${DEPOSITO_STRIPE_EUR.toFixed(0)},00 € deducible`,
      'Cortadores de jamón y parrilla en vivo (show-cooking)',
      'Protocolo de alérgenos y aforos con el Seating Planner',
      'Contratación directa transparente en cada liquidación',
    ],
    occasions: [
      { id: 'boda', label: 'Boda' },
      { id: 'degustacion', label: 'Degustación' },
      { id: 'empresa', label: 'Evento de empresa' },
      { id: 'patronales', label: 'Fiestas patronales' },
    ],
    localities: HUB_LOCALITIES,
    climaxMoments: [
      { id: 'brindis', label: 'Brindis' },
      { id: 'entrada', label: 'Entrada de plato estrella' },
      { id: 'postre', label: 'Postre espectáculo' },
    ],
    repertoire: null,
    isEdwinSoloist: false,
    funnelStepsBase: 3,
  },
  sonido: {
    verticalKey: 'sonido',
    actNumber: 'ACTO IV',
    name: HOME_ACT_VERTICAL_LABELS.sonido,
    heroTitle: 'Ingeniería Acústica & Iluminación',
    heroCopy: `Rider acústico de ${WATTS_PER_PAX} calibrado bajo el límite legal de ${LIMITE_SPL_DB} dB SPL (Ley 37/2003), line array autónomo y microfonía de gala con 45 minutos de margen de montaje.`,
    heroImage: '/images/banana/bose_sound_gala.jpg',
    features: [
      `${WATTS_PER_PAX} calibrado · límite < ${LIMITE_SPL_DB} dB SPL homologado (Ley 37/2003)`,
      'Equipo autónomo de alta gama (sin marcas de terceros en copy público, JUR-4)',
      '45 min de margen de montaje garantizado',
      'Cobertura de truss y microfonía para gala y plaza pública',
    ],
    occasions: [
      { id: 'boda', label: 'Boda' },
      { id: 'concierto', label: 'Concierto' },
      { id: 'plaza', label: 'Plaza pública' },
      { id: 'corporativo', label: 'Corporativo' },
    ],
    localities: HUB_LOCALITIES,
    climaxMoments: [
      { id: 'entrada', label: 'Entrada' },
      { id: 'fiesta', label: 'Fiesta' },
      { id: 'brindis', label: 'Brindis' },
    ],
    repertoire: null,
    isEdwinSoloist: false,
    funnelStepsBase: 3,
  },
  decoracion_cad: {
    verticalKey: 'decoracion_cad',
    actNumber: 'ACTO V',
    name: HOME_ACT_VERTICAL_LABELS.decoracion_cad,
    heroTitle: 'Arquitectura Efímera & Seating Planner CAD 2D',
    heroCopy:
      'Estudio espacial interactivo: plano de mesas en 2D/3D, aforos cerrados y distribución a prueba de imprevistos. El Maître Digital confirma en un clic y deja la huella registrada.',
    heroImage: '/images/cinematic/acto-03-planner.webp',
    features: [
      'Plano de mesas en 2D/3D con aforos cerrados',
      'Maître Digital: confirmación en un clic con trazabilidad',
      'De cortesía con la reserva del evento',
      'Coordinación con protocolo de alérgenos y accesibilidad',
    ],
    occasions: [
      { id: 'boda', label: 'Boda' },
      { id: 'gala', label: 'Gala' },
      { id: 'congreso', label: 'Congreso' },
      { id: 'cena', label: 'Cena de empresa' },
    ],
    localities: HUB_LOCALITIES,
    climaxMoments: [
      { id: 'apertura', label: 'Apertura de puertas' },
      { id: 'brindis', label: 'Brindis' },
      { id: 'discoteca', label: 'Discoteca' },
    ],
    repertoire: null,
    isEdwinSoloist: false,
    funnelStepsBase: 3,
  },
  ecuestre: {
    verticalKey: 'ecuestre',
    actNumber: 'ACTO VI',
    name: HOME_ACT_VERTICAL_LABELS.ecuestre,
    heroTitle: 'Alta Escuela Ecuestre',
    heroCopy:
      'Doma clásica y cante a caballo para recepciones de gala. Un número ecuestre que convierte el brindis en una escena inolvidable.',
    heroImage: '/images/banana/finca_luxury_gala.jpg',
    features: [
      'Doma clásica y cante a caballo en directo',
      'Número exclusivo para recepciones de gala',
      `Peaje de reserva precio garantizado ${DEPOSITO_STRIPE_EUR.toFixed(0)},00 € deducible`,
      'Coordinación de accesos y seguridad del recinto',
    ],
    occasions: [
      { id: 'boda', label: 'Boda' },
      { id: 'gala', label: 'Gala benéfica' },
      { id: 'feria', label: 'Feria' },
      { id: 'patronales', label: 'Fiestas patronales' },
    ],
    localities: HUB_LOCALITIES,
    climaxMoments: [
      { id: 'entrada', label: 'Entrada a caballo' },
      { id: 'brindis', label: 'Brindis' },
      { id: 'espectaculo', label: 'Espectáculo central' },
    ],
    repertoire: null,
    isEdwinSoloist: false,
    funnelStepsBase: 3,
  },
  vimume: {
    verticalKey: 'vimume',
    actNumber: 'ACTO VII',
    name: HOME_ACT_VERTICAL_LABELS.vimume,
    heroTitle: 'VIMUME & Neuroacústica',
    heroCopy:
      'Silver Economy: protocolo de estimulación neuroacústica a 40 Hz con impacto social medible y marco de mecenazgo Ley 49/2002. No es un tratamiento médico.',
    heroImage: '/images/banana/vimume_minimal.jpg',
    features: [
      'Protocolo de estimulación neuroacústica a 40 Hz (VIMUME)',
      'Marco de mecenazgo Ley 49/2002 · SROI 4.85x',
      'Impacto social medible (Silver Economy)',
      'HITL estricto: 5 % máximo de automatización clínica',
    ],
    occasions: [
      { id: 'residencia', label: 'Residencia de mayores' },
      { id: 'centro-dia', label: 'Centro de día' },
      { id: 'fundacion', label: 'Fundación' },
      { id: 'ayuntamiento', label: 'Ayuntamiento' },
    ],
    localities: HUB_LOCALITIES,
    climaxMoments: [
      { id: 'sesion', label: 'Sesión de 40 Hz' },
      { id: 'homenaje', label: 'Homenaje' },
      { id: 'concierto', label: 'Concierto terapéutico' },
    ],
    repertoire: null,
    isEdwinSoloist: false,
    funnelStepsBase: 3,
  },
};

/** Centralita oficial (SSOT) para el contact-gate de los portales. */
export const PORTAL_CENTRALITA: string = CENTRALITA_EAR_OS;

/** Formato numérico del 50 % de reserva Edwin (SSOT). */
export const RESERVA_EDWIN_PCT: number = Math.round(RESERVA_BLOQUEO_PCT * 100);

/** Depósito terceros formateado (SSOT). */
export const DEPOSITO_TERCEROS_EUR: number = DEPOSITO_STRIPE_EUR;

export function getVerticalPortal(key: string): VerticalPortalContent | null {
  return key in VERTICAL_PORTALS ? VERTICAL_PORTALS[key as HomeActVertical] : null;
}

