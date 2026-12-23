/**
 * Catálogo oficial de tarifas de Despeinadas Estilistas (@despeinadas78 · Méntrida, Toledo).
 * Transcrito literalmente de las 4 páginas del folleto físico del salón (céntimos enteros).
 *
 * Unicidad de imágenes: 10 fotos únicas para categorías/servicios + 12 fotos únicas para
 * la galería editorial = 22 URLs de Pexels 100 % distintas (0 duplicados).
 */

export type CatalogCategoryId =
  | 'Todas'
  | 'Corte'
  | 'Brushing y Moldeado'
  | 'Tinte y Mechas'
  | 'Recogidos y Novias'
  | 'Tratamientos Capilares'
  | 'Corporales'
  | 'Faciales'
  | 'Belleza y Estética'
  | 'Relajantes'
  | 'Otros';

export interface DespeinadasServiceItem {
  readonly id: string;
  readonly label: string;
  readonly category: Exclude<CatalogCategoryId, 'Todas'>;
  readonly subcategory: string;
  readonly priceCents: number | null;
  readonly isFrom: boolean;
  readonly note?: string;
}

export interface CategoryMeta {
  readonly id: Exclude<CatalogCategoryId, 'Todas'>;
  readonly title: string;
  readonly badge: string;
  readonly note?: string;
  readonly imageUrl: string;
}

export const CATEGORY_METAS: readonly CategoryMeta[] = [
  {
    id: 'Corte',
    title: 'Corte',
    badge: 'Cabello · Unisex',
    imageUrl:
      'https://images.pexels.com/photos/1319460/pexels-photo-1319460.jpeg?auto=compress&cs=tinysrgb&w=800',
  },
  {
    id: 'Brushing y Moldeado',
    title: 'Brushing, Aplicaciones & Moldeado',
    badge: 'Cabello',
    imageUrl:
      'https://images.pexels.com/photos/3993449/pexels-photo-3993449.jpeg?auto=compress&cs=tinysrgb&w=800',
  },
  {
    id: 'Tinte y Mechas',
    title: 'Tinte & Mechas',
    badge: 'Colorimetría',
    imageUrl:
      'https://images.pexels.com/photos/3993456/pexels-photo-3993456.jpeg?auto=compress&cs=tinysrgb&w=800',
  },
  {
    id: 'Recogidos y Novias',
    title: 'Recogidos & Novias',
    badge: 'Eventos',
    note: 'Se ofrecen servicios de novia fuera del salón.',
    imageUrl:
      'https://images.pexels.com/photos/3065171/pexels-photo-3065171.jpeg?auto=compress&cs=tinysrgb&w=800',
  },
  {
    id: 'Tratamientos Capilares',
    title: 'Tratamientos Capilares',
    badge: 'Salud Capilar',
    imageUrl:
      'https://images.pexels.com/photos/3993320/pexels-photo-3993320.jpeg?auto=compress&cs=tinysrgb&w=800',
  },
  {
    id: 'Corporales',
    title: 'Servicios Corporales',
    badge: 'Estética · Bonos',
    note: 'Precio por sesión / consultar bonos disponibles.',
    imageUrl:
      'https://images.pexels.com/photos/3757942/pexels-photo-3757942.jpeg?auto=compress&cs=tinysrgb&w=800',
  },
  {
    id: 'Faciales',
    title: 'Servicios Faciales',
    badge: 'Estética · Bonos',
    note: 'Precio por sesión / consultar bonos disponibles.',
    imageUrl:
      'https://images.pexels.com/photos/3985329/pexels-photo-3985329.jpeg?auto=compress&cs=tinysrgb&w=800',
  },
  {
    id: 'Belleza y Estética',
    title: 'Belleza y Estética',
    badge: 'Uñas · Mirada · Maquillaje',
    imageUrl:
      'https://images.pexels.com/photos/3997386/pexels-photo-3997386.jpeg?auto=compress&cs=tinysrgb&w=800',
  },
  {
    id: 'Relajantes',
    title: 'Servicios Relajantes',
    badge: 'Bienestar · Bonos',
    note: 'Precio por sesión / consultar bonos disponibles.',
    imageUrl:
      'https://images.pexels.com/photos/3993444/pexels-photo-3993444.jpeg?auto=compress&cs=tinysrgb&w=800',
  },
  {
    id: 'Otros',
    title: 'Otros Servicios',
    badge: 'Depilación · Arte',
    note: 'Consultar ofertas u otros servicios nuevos disponibles.',
    imageUrl:
      'https://images.pexels.com/photos/3992874/pexels-photo-3992874.jpeg?auto=compress&cs=tinysrgb&w=800',
  },
];

export const OFFICIAL_CATALOG_CATEGORIES: readonly CatalogCategoryId[] = [
  'Todas',
  ...CATEGORY_METAS.map((c) => c.id),
];

export const OFFICIAL_SERVICES: readonly DespeinadasServiceItem[] = [
  // ── CORTE ─────────────────────────────────────────────────────────────────
  { id: 'corte-senora', label: 'Corte de señora', category: 'Corte', subcategory: 'Corte', priceCents: 1250, isFrom: false },
  { id: 'corte-hombre', label: 'Corte de hombre', category: 'Corte', subcategory: 'Corte', priceCents: 1150, isFrom: false },
  { id: 'corte-hombre-disenos', label: 'Corte de hombre con diseños', category: 'Corte', subcategory: 'Corte', priceCents: 1250, isFrom: false },
  { id: 'corte-hombre-barba', label: 'Corte de hombre y arreglo de barba', category: 'Corte', subcategory: 'Corte', priceCents: 1400, isFrom: false },
  { id: 'corte-nino', label: 'Corte de niñ@', category: 'Corte', subcategory: 'Corte', priceCents: 950, isFrom: false },
  { id: 'corte-nino-diseno', label: 'Corte de niñ@ con diseño', category: 'Corte', subcategory: 'Corte', priceCents: 1150, isFrom: false },

  // ── BRUSHING, APLICACIONES & MOLDEADO ─────────────────────────────────────
  { id: 'brushing-corto', label: 'Brushing pelo corto', category: 'Brushing y Moldeado', subcategory: 'Brushing', priceCents: 1100, isFrom: false },
  { id: 'brushing-media', label: 'Brushing media melena', category: 'Brushing y Moldeado', subcategory: 'Brushing', priceCents: 1300, isFrom: false },
  { id: 'brushing-sujetador', label: 'Brushing melena hasta la tira del sujetador', category: 'Brushing y Moldeado', subcategory: 'Brushing', priceCents: 1700, isFrom: false },
  { id: 'brushing-larga', label: 'Brushing melena larga', category: 'Brushing y Moldeado', subcategory: 'Brushing', priceCents: 1900, isFrom: true },
  { id: 'brushing-ondas', label: 'Brushing con ondas (adicional)', category: 'Brushing y Moldeado', subcategory: 'Brushing', priceCents: 250, isFrom: false },
  { id: 'apl-mascarilla', label: 'Mascarilla', category: 'Brushing y Moldeado', subcategory: 'Aplicaciones', priceCents: 300, isFrom: false },
  { id: 'apl-champu', label: 'Aplicación de champú', category: 'Brushing y Moldeado', subcategory: 'Aplicaciones', priceCents: 250, isFrom: false },
  { id: 'apl-tocador', label: 'Aplicación tocador', category: 'Brushing y Moldeado', subcategory: 'Aplicaciones', priceCents: 200, isFrom: false },
  { id: 'apl-tratamientos', label: 'Tratamientos capilares (aplicación)', category: 'Brushing y Moldeado', subcategory: 'Aplicaciones', priceCents: 2000, isFrom: true },
  { id: 'moldeado-corto', label: 'Moldeado pelo corto', category: 'Brushing y Moldeado', subcategory: 'Moldeado', priceCents: 3000, isFrom: false },
  { id: 'moldeado-media', label: 'Moldeado media melena', category: 'Brushing y Moldeado', subcategory: 'Moldeado', priceCents: 3500, isFrom: false },
  { id: 'moldeado-larga', label: 'Moldeado melena larga', category: 'Brushing y Moldeado', subcategory: 'Moldeado', priceCents: 4000, isFrom: true },

  // ── TINTE & MECHAS ────────────────────────────────────────────────────────
  { id: 'tinte-raiz-normal', label: 'Tinte raíz normal', category: 'Tinte y Mechas', subcategory: 'Tinte', priceCents: 2000, isFrom: false },
  { id: 'tinte-raiz-larga', label: 'Tinte raíz larga', category: 'Tinte y Mechas', subcategory: 'Tinte', priceCents: 2250, isFrom: false },
  { id: 'tinte-completo-corto', label: 'Tinte completo corto', category: 'Tinte y Mechas', subcategory: 'Tinte', priceCents: 2350, isFrom: false },
  { id: 'tinte-media', label: 'Tinte media melena', category: 'Tinte y Mechas', subcategory: 'Tinte', priceCents: 2600, isFrom: false },
  { id: 'tinte-sujetador', label: 'Tinte melena hasta la tira del sujetador', category: 'Tinte y Mechas', subcategory: 'Tinte', priceCents: 3100, isFrom: false },
  { id: 'tinte-larga', label: 'Tinte melena larga', category: 'Tinte y Mechas', subcategory: 'Tinte', priceCents: 3600, isFrom: true },
  { id: 'tinte-sin-amoniaco', label: 'Tinte sin amoníaco (adicional)', category: 'Tinte y Mechas', subcategory: 'Tinte', priceCents: 200, isFrom: false },
  { id: 'tinte-aceites-barro', label: 'Aceites barro con color (adicional)', category: 'Tinte y Mechas', subcategory: 'Tinte', priceCents: 200, isFrom: false },
  { id: 'tinte-matiz', label: 'Matiz', category: 'Tinte y Mechas', subcategory: 'Tinte', priceCents: 1900, isFrom: true },
  { id: 'mechas-zona', label: 'Mechas por zona', category: 'Tinte y Mechas', subcategory: 'Mechas', priceCents: 2000, isFrom: false },
  { id: 'mechas-corto', label: 'Mechas pelo corto', category: 'Tinte y Mechas', subcategory: 'Mechas', priceCents: 3000, isFrom: false },
  { id: 'mechas-media', label: 'Mechas media melena', category: 'Tinte y Mechas', subcategory: 'Mechas', priceCents: 3900, isFrom: false },
  { id: 'mechas-larga', label: 'Mechas melena larga', category: 'Tinte y Mechas', subcategory: 'Mechas', priceCents: 4100, isFrom: false },
  { id: 'mechas-balayage', label: 'Balayage o Babylight', category: 'Tinte y Mechas', subcategory: 'Mechas', priceCents: 4600, isFrom: true },

  // ── RECOGIDOS & NOVIAS ────────────────────────────────────────────────────
  { id: 'semirecogidos', label: 'Semirecogidos', category: 'Recogidos y Novias', subcategory: 'Recogidos', priceCents: 3000, isFrom: false },
  { id: 'recogidos', label: 'Recogidos', category: 'Recogidos y Novias', subcategory: 'Recogidos', priceCents: 3500, isFrom: false },
  { id: 'trenzas', label: 'Trenzas y peinados trenzados', category: 'Recogidos y Novias', subcategory: 'Recogidos', priceCents: 2800, isFrom: true },
  { id: 'recogidos-novia', label: 'Semirecogidos y recogidos de novia', category: 'Recogidos y Novias', subcategory: 'Novias', priceCents: 4500, isFrom: true, note: 'Disponible fuera del salón' },
  { id: 'prueba-novia', label: 'Prueba de novia', category: 'Recogidos y Novias', subcategory: 'Novias', priceCents: 4000, isFrom: false },

  // ── TRATAMIENTOS CAPILARES ────────────────────────────────────────────────
  { id: 'cap-alisados', label: 'Alisados', category: 'Tratamientos Capilares', subcategory: 'Tratamientos', priceCents: 15000, isFrom: true },
  { id: 'cap-blindaje', label: 'Blindaje capilar', category: 'Tratamientos Capilares', subcategory: 'Tratamientos', priceCents: 3500, isFrom: true },
  { id: 'cap-hidratacion', label: 'Tratamiento hidratación', category: 'Tratamientos Capilares', subcategory: 'Tratamientos', priceCents: 2500, isFrom: true },
  { id: 'cap-anticaida', label: 'Tratamiento anticaída', category: 'Tratamientos Capilares', subcategory: 'Tratamientos', priceCents: 2500, isFrom: true },
  { id: 'cap-reestructurante', label: 'Tratamiento reestructurante', category: 'Tratamientos Capilares', subcategory: 'Tratamientos', priceCents: 2500, isFrom: true },
  { id: 'cap-botox', label: 'Tratamiento Botox capilar', category: 'Tratamientos Capilares', subcategory: 'Tratamientos', priceCents: 5000, isFrom: true },

  // ── SERVICIOS CORPORALES ──────────────────────────────────────────────────
  { id: 'corp-maderoterapia', label: 'Maderoterapia', category: 'Corporales', subcategory: 'Corporales', priceCents: 3000, isFrom: true },
  { id: 'corp-ondas', label: 'Ondas electromagnéticas', category: 'Corporales', subcategory: 'Corporales', priceCents: 4000, isFrom: true },
  { id: 'corp-radiofrecuencia', label: 'Radiofrecuencia', category: 'Corporales', subcategory: 'Corporales', priceCents: 4000, isFrom: true },
  { id: 'corp-cavitacion', label: 'Cavitación', category: 'Corporales', subcategory: 'Corporales', priceCents: 4000, isFrom: true },
  { id: 'corp-tonificante', label: 'Tratamiento tonificante', category: 'Corporales', subcategory: 'Corporales', priceCents: 5000, isFrom: true },
  { id: 'corp-drenaje', label: 'Drenaje linfático', category: 'Corporales', subcategory: 'Corporales', priceCents: 5000, isFrom: true },
  { id: 'corp-masaje-modelador', label: 'Masaje modelador', category: 'Corporales', subcategory: 'Corporales', priceCents: 5000, isFrom: true },
  { id: 'corp-masaje-relajante', label: 'Masaje relajante', category: 'Corporales', subcategory: 'Corporales', priceCents: 5000, isFrom: true },
  { id: 'corp-combinados', label: 'Tratamientos combinados', category: 'Corporales', subcategory: 'Corporales', priceCents: null, isFrom: false },

  // ── SERVICIOS FACIALES ────────────────────────────────────────────────────
  { id: 'fac-limpieza', label: 'Limpieza de cutis', category: 'Faciales', subcategory: 'Faciales', priceCents: 4500, isFrom: true },
  { id: 'fac-iluminador-flash', label: 'T. iluminador flash', category: 'Faciales', subcategory: 'Faciales', priceCents: 4500, isFrom: true },
  { id: 'fac-despigmentante', label: 'T. iluminador despigmentante', category: 'Faciales', subcategory: 'Faciales', priceCents: 5000, isFrom: true },
  { id: 'fac-renovador', label: 'T. renovador celular', category: 'Faciales', subcategory: 'Faciales', priceCents: 5000, isFrom: true },
  { id: 'fac-dermapen', label: 'Dermapen con ácido hialurónico', category: 'Faciales', subcategory: 'Faciales', priceCents: 7000, isFrom: true },
  { id: 'fac-antiedad', label: 'T. antiedad', category: 'Faciales', subcategory: 'Faciales', priceCents: 7000, isFrom: true },
  { id: 'fac-efecto-botox', label: 'T. efecto botox', category: 'Faciales', subcategory: 'Faciales', priceCents: 7000, isFrom: true },
  { id: 'fac-dermastick', label: 'Dermastick', category: 'Faciales', subcategory: 'Faciales', priceCents: 7000, isFrom: true },
  { id: 'fac-deluxe-innovation', label: 'T. Deluxe innovation', category: 'Faciales', subcategory: 'Faciales', priceCents: 7000, isFrom: true },
  { id: 'fac-whitening-lux', label: 'T. Whitening lux', category: 'Faciales', subcategory: 'Faciales', priceCents: 7000, isFrom: true },
  { id: 'fac-oil-clean', label: 'T. Oil clean', category: 'Faciales', subcategory: 'Faciales', priceCents: 7000, isFrom: true },
  { id: 'fac-absolute-fusion', label: 'T. Absolute fusion', category: 'Faciales', subcategory: 'Faciales', priceCents: 7000, isFrom: true },
  { id: 'fac-deluxe-advance', label: 'T. Deluxe advance', category: 'Faciales', subcategory: 'Faciales', priceCents: 7000, isFrom: true },
  { id: 'fac-masaje-facial', label: 'Masaje facial', category: 'Faciales', subcategory: 'Faciales', priceCents: 3000, isFrom: true },

  // ── BELLEZA Y ESTÉTICA ────────────────────────────────────────────────────
  { id: 'est-manicura', label: 'Manicura', category: 'Belleza y Estética', subcategory: 'Belleza', priceCents: 1700, isFrom: true },
  { id: 'est-pedicura', label: 'Pedicura', category: 'Belleza y Estética', subcategory: 'Belleza', priceCents: 2800, isFrom: true },
  { id: 'est-spa-pedicura', label: 'Spa pedicura', category: 'Belleza y Estética', subcategory: 'Belleza', priceCents: 3500, isFrom: true },
  { id: 'est-maquillaje', label: 'Maquillaje', category: 'Belleza y Estética', subcategory: 'Belleza', priceCents: 4000, isFrom: true },
  { id: 'est-ext-pestanas', label: 'Extensiones de pestañas', category: 'Belleza y Estética', subcategory: 'Mirada', priceCents: 2500, isFrom: true },
  { id: 'est-lifting-pestanas', label: 'Lifting de pestañas', category: 'Belleza y Estética', subcategory: 'Mirada', priceCents: 4000, isFrom: true },
  { id: 'est-tinte-pestanas', label: 'Tinte de pestañas', category: 'Belleza y Estética', subcategory: 'Mirada', priceCents: 2000, isFrom: true },
  { id: 'est-dep-cejas', label: 'Depilación de cejas', category: 'Belleza y Estética', subcategory: 'Mirada', priceCents: 600, isFrom: true },
  { id: 'est-microblading', label: 'Microblading', category: 'Belleza y Estética', subcategory: 'Mirada', priceCents: 20000, isFrom: true },
  { id: 'est-micropigmentacion', label: 'Micropigmentación', category: 'Belleza y Estética', subcategory: 'Mirada', priceCents: 35000, isFrom: true },

  // ── SERVICIOS RELAJANTES ──────────────────────────────────────────────────
  { id: 'rel-silla', label: 'Silla de masajes', category: 'Relajantes', subcategory: 'Relajantes', priceCents: 600, isFrom: true },
  { id: 'rel-corporales', label: 'Masajes corporales', category: 'Relajantes', subcategory: 'Relajantes', priceCents: 5000, isFrom: true },
  { id: 'rel-faciales', label: 'Masajes faciales', category: 'Relajantes', subcategory: 'Relajantes', priceCents: 3000, isFrom: true },
  { id: 'rel-sonido', label: 'Terapia de sonido', category: 'Relajantes', subcategory: 'Relajantes', priceCents: 3000, isFrom: true },

  // ── OTROS SERVICIOS ───────────────────────────────────────────────────────
  { id: 'otr-laser', label: 'Depilación láser (por zonas)', category: 'Otros', subcategory: 'Otros', priceCents: 2900, isFrom: true },
  { id: 'otr-cera', label: 'Depilación cera (por zonas)', category: 'Otros', subcategory: 'Otros', priceCents: 1200, isFrom: true },
  { id: 'otr-tatuajes', label: 'Tatuajes', category: 'Otros', subcategory: 'Otros', priceCents: null, isFrom: false },
  { id: 'otr-piercing', label: 'Piercing', category: 'Otros', subcategory: 'Otros', priceCents: null, isFrom: false },
  { id: 'otr-gemas', label: 'Gemas dentales', category: 'Otros', subcategory: 'Otros', priceCents: null, isFrom: false },
];

export type GalleryCategory =
  | 'Todas'
  | 'Color y Balayage'
  | 'Novias y Recogidos'
  | 'Caballero'
  | 'Estética y Salón';

export const GALLERY_CATEGORIES: readonly GalleryCategory[] = [
  'Todas',
  'Color y Balayage',
  'Novias y Recogidos',
  'Caballero',
  'Estética y Salón',
];

export interface GalleryPhoto {
  readonly id: string;
  readonly label: string;
  readonly category: Exclude<GalleryCategory, 'Todas'>;
  readonly desc: string;
  readonly url: string;
}

// 12 fotografías Pexels 100 % únicas (distintas a las 10 fotos de categorías de servicios).
export const GALLERY_PHOTOS: readonly GalleryPhoto[] = [
  {
    id: 'g-color-1',
    label: 'Luz natural en melena media',
    category: 'Color y Balayage',
    desc: 'Balayage o Babylight desde 46 € pensado para mantener brillo y suavidad.',
    url: 'https://images.pexels.com/photos/3993310/pexels-photo-3993310.jpeg?auto=compress&cs=tinysrgb&w=800',
  },
  {
    id: 'g-color-2',
    label: 'Diagnóstico de matiz y brillo',
    category: 'Color y Balayage',
    desc: 'Matiz desde 19 € y asesoramiento según tu tono de piel y fibra capilar.',
    url: 'https://images.pexels.com/photos/3993467/pexels-photo-3993467.jpeg?auto=compress&cs=tinysrgb&w=800',
  },
  {
    id: 'g-color-3',
    label: 'Colorimetría de autor en salón',
    category: 'Color y Balayage',
    desc: 'Tinte raíz desde 20 € · opción sin amoníaco o aceites barro (+2 €).',
    url: 'https://images.pexels.com/photos/3993308/pexels-photo-3993308.jpeg?auto=compress&cs=tinysrgb&w=800',
  },
  {
    id: 'g-bridal-1',
    label: 'Recogido clásico para eventos',
    category: 'Novias y Recogidos',
    desc: 'Semirecogidos 30 € · Recogidos 35 € con fijación natural toda la celebración.',
    url: 'https://images.pexels.com/photos/3065209/pexels-photo-3065209.jpeg?auto=compress&cs=tinysrgb&w=800',
  },
  {
    id: 'g-bridal-2',
    label: 'Peinado de invitada con ondas',
    category: 'Novias y Recogidos',
    desc: 'Trenzas desde 28 € · Brushing con ondas adicional (+2,50 €).',
    url: 'https://images.pexels.com/photos/3065174/pexels-photo-3065174.jpeg?auto=compress&cs=tinysrgb&w=800',
  },
  {
    id: 'g-bridal-3',
    label: 'Preparación de novia e invitadas',
    category: 'Novias y Recogidos',
    desc: 'Prueba de novia 40 € · Recogido novia desde 45 € (también fuera del salón).',
    url: 'https://images.pexels.com/photos/2661256/pexels-photo-2661256.jpeg?auto=compress&cs=tinysrgb&w=800',
  },
  {
    id: 'g-barber-1',
    label: 'Corte masculino a tijera y peine',
    category: 'Caballero',
    desc: 'Corte de hombre 11,50 € · Con diseños 12,50 € · Con arreglo de barba 14 €.',
    url: 'https://images.pexels.com/photos/1813272/pexels-photo-1813272.jpeg?auto=compress&cs=tinysrgb&w=800',
  },
  {
    id: 'g-barber-2',
    label: 'Degradado pulido y perfilado',
    category: 'Caballero',
    desc: 'Corte de niñ@ 9,50 € · Con diseño 11,50 €.',
    url: 'https://images.pexels.com/photos/1570807/pexels-photo-1570807.jpeg?auto=compress&cs=tinysrgb&w=800',
  },
  {
    id: 'g-barber-3',
    label: 'Detalle y acabado de barbería',
    category: 'Caballero',
    desc: 'Herramientas profesionales y atención cercana en Méntrida.',
    url: 'https://images.pexels.com/photos/897262/pexels-photo-897262.jpeg?auto=compress&cs=tinysrgb&w=800',
  },
  {
    id: 'g-spa-1',
    label: 'Cabina de tratamiento facial',
    category: 'Estética y Salón',
    desc: 'Limpieza de cutis desde 45 € · Dermapen ácido hialurónico desde 70 €.',
    url: 'https://images.pexels.com/photos/3985330/pexels-photo-3985330.jpeg?auto=compress&cs=tinysrgb&w=800',
  },
  {
    id: 'g-spa-2',
    label: 'Bienestar y cuidado corporal',
    category: 'Estética y Salón',
    desc: 'Maderoterapia desde 30 € · Radiofrecuencia y cavitación desde 40 €.',
    url: 'https://images.pexels.com/photos/3757952/pexels-photo-3757952.jpeg?auto=compress&cs=tinysrgb&w=800',
  },
  {
    id: 'g-spa-3',
    label: 'Ambiente y tocadores del salón',
    category: 'Estética y Salón',
    desc: 'Av. Félix Arranz, 12–13 · 45930 Méntrida (Toledo) · @despeinadas78.',
    url: 'https://images.pexels.com/photos/3992870/pexels-photo-3992870.jpeg?auto=compress&cs=tinysrgb&w=800',
  },
];
