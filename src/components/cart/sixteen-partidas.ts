/**
 * ════════════════════════════════════════════════════════════════════════════
 * CATÁLOGO CANÓNICO DE LAS 16 PARTIDAS DE BODA (CARRITO RESILIENTE)
 * ════════════════════════════════════════════════════════════════════════════
 * Directiva del CEO (2026-11-29): el carrito debe sostener 16 servicios
 * concurrentes de 16 proveedores distintos sin perder un céntimo ni un ítem.
 *
 * Por qué este módulo existe separado del componente:
 *  · El `CartProvider` persiste en `localStorage` bajo `ear_sovereign_cart`
 *    (contrato propio de la app). Este catálogo produce EXACTAMENTE el payload
 *    que ese contrato entiende, así que el arnés E2E puede hidratar el carrito
 *    REAL del navegador (su propio código, su propia aritmética) con las 16
 *    partidas: no se simula el motor, se alimenta el que ya existe.
 *  · Los precios viven aquí y sólo aquí (una cifra, un sitio). El subtotal en
 *    céntimos se DERIVA de la lista, nunca se re-teclea.
 *
 * Cero `Date`, cero aleatorio: mismo catálogo ⇒ mismo subtotal.
 * ════════════════════════════════════════════════════════════════════════════
 */

import type { EventServiceCategory } from '@/components/checkout/CartContext';
import { PRICING_CATALOG } from '@/lib/constants/pricing-catalog';

/**
 * Escalones del catálogo de artistas que este carrito reutiliza. Se DERIVAN del
 * catálogo canónico (`PRICING_CATALOG`) para que exista una sola fuente del
 * importe: si el CEO mueve el escalón, la partida se mueve con él (INV-10).
 */
const PARTIDA_MUSICA_CEREMONIA_EUR = PRICING_CATALOG['grupo-6-mariachi']?.basePrice ?? 600;
const PARTIDA_PIROTECNIA_EUR = PRICING_CATALOG['quinteto-750-mariachi']?.basePrice ?? 750;

/** Ítem del carrito en el formato que entiende `ear_sovereign_cart`. */
export interface SixteenPartidaPayload {
  readonly id: string;
  readonly name: string;
  readonly category: EventServiceCategory;
  readonly providerId: string;
  readonly providerName: string;
  readonly unitPriceEur: number;
  readonly priceEur: number;
  readonly priceCents: number;
  readonly quantity: number;
  readonly description: string;
  readonly badge: string;
}

/** Partida del catálogo con su precio de tarifa declarado (euros enteros). */
export interface SixteenPartida {
  readonly id: string;
  readonly name: string;
  readonly category: EventServiceCategory;
  readonly providerName: string;
  readonly unitPriceEur: number;
  readonly description: string;
  readonly badge: string;
}

/**
 * Las 16 partidas exactas de la directiva. `category` usa el vocabulario de
 * `EventServiceCategory` (`src/components/checkout/CartContext.tsx`) para que el
 * desglose por proveedor del BuyBox sepa clasificar cada línea.
 */
export const SIXTEEN_PARTIDAS: readonly SixteenPartida[] = Object.freeze([
  {
    id: 'partida-01-espacio-banquete',
    name: 'Espacio y banquete · 120 pax',
    category: 'finca',
    providerName: 'Finca Otzarreta (Eduardo Martínez)',
    unitPriceEur: 3900,
    description: 'Salón acristalado 200 pax y menú de temporada 2026 cerrado con la finca.',
    badge: 'Paciente Cero',
  },
  {
    id: 'partida-02-fotografia',
    name: 'Fotografía de boda · 8 h',
    category: 'fotografia_video',
    providerName: 'Estudio Fotográfico S-Class',
    unitPriceEur: 1450,
    description: 'Cobertura completa, edición de 400 imágenes y galería privada.',
    badge: 'Proveedor verificado',
  },
  {
    id: 'partida-03-video',
    name: 'Vídeo 4K + drone',
    category: 'fotografia_video',
    providerName: 'Filmmakers EAR OS',
    unitPriceEur: 1650,
    description: 'Reportaje 4K, teaser de 90 s y grabación aérea con operador habilitado.',
    badge: 'Proveedor verificado',
  },
  {
    id: 'partida-04-dj-sonido',
    name: 'DJ y sonorización de pista',
    category: 'sonido_audiovisual',
    providerName: 'Sonido Méntrida Pro',
    unitPriceEur: 890,
    description: 'Cabina, microfonía inalámbrica y limitador telemático por debajo de 75 dB SPL.',
    badge: 'Ley 37/2003',
  },
  {
    id: 'partida-05-iluminacion',
    name: 'Iluminación arquitectónica',
    category: 'sonido_audiovisual',
    providerName: 'Lumen EAR OS',
    unitPriceEur: 640,
    description: 'Bañado perimetral, luz de baile y control DMX con operador.',
    badge: 'Proveedor verificado',
  },
  {
    id: 'partida-06-floristeria',
    name: 'Floristería y decoración',
    category: 'flores_decoracion',
    providerName: 'Floristería Toltola',
    unitPriceEur: 1200,
    description: 'Ramo de novia, centros de mesa y arco floral de ceremonia.',
    badge: 'Proveedor verificado',
  },
  {
    id: 'partida-07-autobuses',
    name: 'Transporte · 2 autobuses de 55 plazas',
    category: 'autobus_transporte',
    providerName: 'FleetTracker Nacional',
    unitPriceEur: 980,
    description: 'Ida y vuelta con recogida multiorigen y conductor de respaldo.',
    badge: 'Flota geoespacial',
  },
  {
    id: 'partida-08-candy-bar',
    name: 'Candy Bar · 150 pax',
    category: 'catering_gastronomia',
    providerName: 'Dulce Méntrida',
    unitPriceEur: 420,
    description: 'Seis variedades con declaración de alérgenos por lote.',
    badge: 'Declaración de alérgenos',
  },
  {
    id: 'partida-09-cortador-jamon',
    name: 'Cortador de jamón · 3 h',
    category: 'catering_gastronomia',
    providerName: 'Maestro Cortador Toledo',
    unitPriceEur: 310,
    description: 'Jamón ibérico de bellota, corte en vivo y mesa de apoyo higienizada.',
    badge: 'Proveedor verificado',
  },
  {
    id: 'partida-10-maquillaje',
    name: 'Maquillaje novia y prueba previa',
    category: 'evento',
    providerName: 'Beauty Studio S-Class',
    unitPriceEur: 260,
    description: 'Prueba previa, producto hipoalergénico y retoque de madrugada.',
    badge: 'Proveedor verificado',
  },
  {
    id: 'partida-11-peluqueria',
    name: 'Peluquería novia y 3 acompañantes',
    category: 'evento',
    providerName: 'Peluquería Aurora',
    unitPriceEur: 180,
    description: 'Recogido de gala con dos propuestas y servicio a domicilio.',
    badge: 'Proveedor verificado',
  },
  {
    id: 'partida-12-animacion-infantil',
    name: 'Animación infantil · 2 h',
    category: 'animacion_360',
    providerName: 'Pequeña Gran Fiesta',
    unitPriceEur: 240,
    description: 'Zona ludoteca con monitor titulado y ratio 1:12 auditado.',
    badge: 'Ratio auditado',
  },
  {
    id: 'partida-13-fotomaton',
    name: 'Fotomatón de espejo · 4 h',
    category: 'animacion_360',
    providerName: 'Mirror Booth Iberia',
    unitPriceEur: 390,
    description: 'Impresiones ilimitadas, álbum de firmas y galería digital.',
    badge: 'Proveedor verificado',
  },
  {
    id: 'partida-14-musica-ceremonia',
    name: 'Música de ceremonia · Trío canónico',
    category: 'artista',
    providerName: 'Cuerda S-Class',
    unitPriceEur: PARTIDA_MUSICA_CEREMONIA_EUR,
    description: 'Trío canónico: tarifa base del SSOT más el suplemento de formato sellado.',
    badge: 'Tarifa canónica',
  },
  {
    id: 'partida-15-pirotecnia',
    name: 'Pirotecnia fría interior',
    category: 'evento',
    providerName: 'Efectos Escénicos Autorizados',
    unitPriceEur: PARTIDA_PIROTECNIA_EUR,
    description: 'Máquinas homologadas, seguro de responsabilidad civil y plan de seguridad.',
    badge: 'Autorización B2B',
  },
  {
    id: 'partida-16-papeleria',
    name: 'Papelería e invitaciones · 150 u.',
    category: 'evento',
    providerName: 'Imprenta Toltola',
    unitPriceEur: 330,
    description: 'Diseño, pruebas de color y envío trazado con confirmación de entrega.',
    badge: 'Proveedor verificado',
  },
]);

/** Número de partidas de la directiva. El arnés lo verifica, no se asume. */
export const SIXTEEN_PARTIDAS_COUNT = SIXTEEN_PARTIDAS.length;

/** Céntimos de una partida (entero por construcción: precio en euros enteros). */
export function partidaCents(partida: SixteenPartida): number {
  return Math.round(partida.unitPriceEur * 100);
}

/** Subtotal de las 16 partidas en céntimos enteros (derivado, jamás re-tecleado). */
export function sixteenPartidasSubtotalCents(): number {
  return SIXTEEN_PARTIDAS.reduce((acc, partida) => acc + partidaCents(partida), 0);
}

/** Proveedores distintos del convoy: debe ser 16 (una partida, un proveedor). */
export function sixteenPartidasProviderCount(): number {
  return new Set(SIXTEEN_PARTIDAS.map((partida) => partida.providerName)).size;
}

/**
 * Payload EXACTO que `CartProvider` sabe leer de `ear_sovereign_cart`. Es la
 * sutura honesta del arnés: se escribe lo que el motor real espera, no un atajo.
 */
export function buildSixteenPartidasCartPayload(): readonly SixteenPartidaPayload[] {
  return SIXTEEN_PARTIDAS.map((partida) => ({
    id: partida.id,
    name: partida.name,
    category: partida.category,
    providerId: partida.id,
    providerName: partida.providerName,
    unitPriceEur: partida.unitPriceEur,
    priceEur: partida.unitPriceEur,
    priceCents: partidaCents(partida),
    quantity: 1,
    description: partida.description,
    badge: partida.badge,
  }));
}
