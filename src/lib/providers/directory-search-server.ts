import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Prisma } from '@prisma/client';

import type { ProviderFacetTags, ProviderItem } from '@/components/providers/BentoProviderCard';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';
import { SCLASS_12_FINCAS_HOMOLOGADAS } from '@/lib/constants/fincas-catalog';
import { OTZARRETA_ENTITY } from '@/lib/constants/otzarreta-entity';
import {
  findCanonicalProvinceName,
  getProvinceSearchVariants,
  isAllSpainProvince,
  isProvinceMatch,
  normalizeBodasNetCategory,
  resolveProvince,
} from '@/lib/constants/spain-regions-and-categories';
import { CENTRALITA } from '@/lib/phone-constants';
import { prisma } from '@/lib/prisma';
import { resolvePublicProviderDisplayName } from '@/lib/providers/contact-gate';
import { projectPublicGeoLocation } from '@/lib/providers/geo-privacy';
import { evaluateIslandTerritory } from '@/lib/providers/islands-highticket-rules';
import {
  computeListingQualityTier,
  type ListingQualityResult,
} from '@/lib/providers/listing-quality-tier';
import { isFreeDirectoryListing } from '@/lib/providers/marketplace-rules';
import { isProviderBlacklisted } from '@/lib/providers/visibility';
import {
  computeWeightedCompletionPct,
  mapSectorToCanonicalVertical,
} from '@/lib/providers/trojan-horse-schema';
import { sanitizeFreeTextContact } from '@/lib/security/contact-gate-sanitizer';

export type ProviderSearchSource = 'PRISMA_DATABASE' | 'STATIC_EDGE_SYNCHRONIZED';

export interface FacetedSearchFilters {
  readonly aforoMin?: number | null;
  readonly exclusividad?: boolean;
  readonly alojamiento?: boolean;
  readonly cocinaPropia?: boolean;
  readonly sonidoPropio?: boolean;
  readonly alergenos?: boolean;
  readonly dron?: boolean;
  readonly iluminacionDmx?: boolean;
}

export interface SearchProvidersServerParams extends FacetedSearchFilters {
  cat?: string | null;
  category?: string | null;
  subcat?: string | null;
  subcategory?: string | null;
  provincia?: string | null;
  province?: string | null;
  q?: string | null;
  maxPrice?: number | null;
  page?: number;
  limit?: number;
  /** Optional HTTP request URL for Netlify/serverless CDN fallback when disk files are absent. */
  requestUrl?: string;
  /**
   * Bloque S7 (fail-closed): only authenticated `/admin/*` callers may read
   * third-party scraped/unclaimed directory listings. Public callers get `[]`.
   */
  allowInternalThirdParty?: boolean;
}

export interface SearchProvidersServerResult {
  success: true;
  providers: ProviderItem[];
  items: ProviderItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  normalizedCategory: string;
  normalizedProvince: string | null;
  source: ProviderSearchSource;
}

type RawProviderRecord = Record<string, unknown> & {
  id?: string | number;
  vendorId?: string | number;
  shaHash?: string;
  name?: string;
  slug?: string;
  category?: string;
  province?: string;
  municipality?: string;
  address?: string;
  description?: string;
  description_full?: string;
  price?: string | number | null;
  priceLabel?: string;
  basePrice?: number;
  rating?: number;
  reviews?: number;
  reviewsCount?: number;
  img?: string;
  imageUrls?: string[];
  gallery?: string[];
  galleryReal?: string[];
  phone?: string | null;
  telephone?: string | null;
  has_real_phone?: boolean;
  hasDirectPhone?: boolean;
  verified?: boolean;
  isClaimed?: boolean;
  isPreferred?: boolean;
  estadoHomologacion?: 'CERTIFICADA_GOLD_MASTER' | 'AUDITORIA_VIGENTE' | 'ASOCIADO_STANDARD';
  status?: string;
  badge?: string | null;
  customUrl?: string | null;
  profile_url?: string | null;
  sourceUrl?: string | null;
  originHtml?: string | null;
  original_html?: string | null;
  google_search_url?: string;
  google_maps_url?: string;
  capacidadMaxPax?: number | null;
  services_list?: string[];
  faqs?: unknown;
  gremioTag?: string;
  genres?: string[];
};

interface ProviderManifestPartition {
  chunks?: string[];
  count?: number;
}

const globalForSearchCache = globalThis as typeof globalThis & {
  __earDirJsonChunkCache?: Map<string, readonly RawProviderRecord[]>;
  __earDirManifestCache?: Record<string, ProviderManifestPartition>;
};

const jsonChunkCache: Map<string, readonly RawProviderRecord[]> =
  (globalForSearchCache.__earDirJsonChunkCache ??= new Map());

const UNIQUE_HD_FINCA_IMAGES = [
  'https://cdn0.bodas.net/vendor/0530/3_2/1280/jpg/jardines-la-cartuja-grupo-la-cartuja-16_1_530.jpeg',
  'https://images.unsplash.com/photo-1544816155-12df9643f363?q=80&w=1200&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1519167758481-83f550bb49b3?q=80&w=1200&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1566073771259-6a8506099945?q=80&w=1200&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?q=80&w=1200&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?q=80&w=1200&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?q=80&w=1200&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?q=80&w=1200&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?q=80&w=1200&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?q=80&w=1200&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?q=80&w=1200&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?q=80&w=1200&auto=format&fit=crop',
];

const API_FALLBACK_POOLS: Record<string, string[]> = {
  finca: [
    'https://images.unsplash.com/photo-1519167758481-83f550bb49b3?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1544816155-12df9643f363?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1566073771259-6a8506099945?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?q=80&w=1200&auto=format&fit=crop',
  ],
  catering: [
    'https://images.unsplash.com/photo-1555244162-803834f70033?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1504674900247-0877df9cc836?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1556910103-1c02745aae4d?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1534422298391-e4f8c172dddb?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?q=80&w=1200&auto=format&fit=crop',
  ],
  decoracion: [
    'https://images.unsplash.com/photo-1511795409834-ef04bbd61622?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1478146896981-b80fe463b330?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1469371670807-013ccf25f16a?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1526047932273-341f2a7631f9?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1522413452208-996ff3f3e740?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1519741497674-611481863552?q=80&w=1200&auto=format&fit=crop',
  ],
  musica: [
    'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1511192336575-5a79af67a629?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1465847899084-d164df4dedc6?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1525994886773-080587e161c2?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1507838153414-b4b713384a76?q=80&w=1200&auto=format&fit=crop',
  ],
  sonido: [
    'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1465847899084-d164df4dedc6?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1525994886773-080587e161c2?q=80&w=1200&auto=format&fit=crop',
  ],
  foto: [
    'https://images.unsplash.com/photo-1537633552985-df8429e8048b?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1519741497674-611481863552?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1606800052052-a08af7148866?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1520854221256-17451cc331bf?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1465495976277-4387d4b0b4c6?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1583939003579-730e3918a45a?q=80&w=1200&auto=format&fit=crop',
  ],
  wedding: [
    'https://images.unsplash.com/photo-1520854221256-17451cc331bf?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1465495976277-4387d4b0b4c6?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1511795409834-ef04bbd61622?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1519741497674-611481863552?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1478146896981-b80fe463b330?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1526047932273-341f2a7631f9?q=80&w=1200&auto=format&fit=crop',
  ],
  moda: [
    'https://images.unsplash.com/photo-1594552072238-b8a33785b261?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1539109136881-3be0616acf4b?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1469334031218-e382a71b716b?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1445205170230-053b83016050?q=80&w=1200&auto=format&fit=crop',
  ],
  transporte: [
    'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1563720223185-11003d516935?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1503376780353-7e6692767b70?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1502877338535-766e1452684a?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1511919884226-fd3cad34687c?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?q=80&w=1200&auto=format&fit=crop',
  ],
  servicios: [
    'https://images.unsplash.com/photo-1519741497674-611481863552?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1511795409834-ef04bbd61622?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1465495976277-4387d4b0b4c6?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1478146896981-b80fe463b330?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1526047932273-341f2a7631f9?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1520854221256-17451cc331bf?q=80&w=1200&auto=format&fit=crop',
  ],
};

function resolveApiPool(category?: string | null): string[] {
  let cat = (category || '').toLowerCase().trim();
  if (
    cat.includes('music') ||
    cat.includes('dj') ||
    cat.includes('mariachi') ||
    cat.includes('banda') ||
    cat.includes('solista') ||
    cat.includes('cuerda') ||
    cat.includes('flamenco') ||
    cat.includes('animacion')
  ) {
    cat = 'musica';
  } else if (!cat) {
    cat = 'servicios';
  }
  return API_FALLBACK_POOLS[cat] || API_FALLBACK_POOLS.servicios;
}

function getRealGallery(category: string | null | undefined, images: string[] = []): string[] {
  const pool = resolveApiPool(category);
  return images.filter((u) => typeof u === 'string' && /^https?:\/\//.test(u) && !pool.includes(u));
}

function getApiAugmentedGallery(category?: string | null, cleanImages: string[] = []): string[] {
  const pool = resolveApiPool(category);
  const result = [...cleanImages];
  let poolIdx = 0;
  while (result.length < 6 && poolIdx < pool.length) {
    const candidate = pool[poolIdx];
    if (!result.includes(candidate)) {
      result.push(candidate);
    }
    poolIdx++;
  }
  return result.length > 0 ? result : pool;
}

function getApiFallbackImage(category?: string | null, seed?: string | null): string {
  const pool = resolveApiPool(category);
  if (!seed) return pool[0];
  const str = String(seed);
  const hash = str.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
  return pool[hash % pool.length];
}

const FINCAS_HOMOLOGADAS_ITEMS: RawProviderRecord[] = SCLASS_12_FINCAS_HOMOLOGADAS.map((f, idx) => {
  const selectedImg = UNIQUE_HD_FINCA_IMAGES[idx % UNIQUE_HD_FINCA_IMAGES.length];
  const enrichedGallery = getApiAugmentedGallery('finca', [selectedImg]);
  return {
    id: f.id,
    name: f.name,
    slug: f.slug,
    category: 'finca',
    province: f.provincia,
    address: `${f.location}, España`,
    centralitaPhone: CENTRALITA.display,
    phoneType: 'Centralita Concierge EAR (no es teléfono del proveedor)',
    img: selectedImg,
    imageUrls: enrichedGallery,
    gallery: enrichedGallery,
    galleryReal: [selectedImg],
    description: f.description,
    services_list: f.espaciosDisponibles,
    capacidadMaxPax: f.capacidadMaxPax,
  };
});

const OTZARRETA_CANONICAL_API = Object.freeze({
  name: 'Restaurante Ezkertza Berria · Eduardo Martínez',
  slug: 'restaurante-ezkertza-berria',
  category: 'finca',
  province: OTZARRETA_ENTITY.provinceAlias,
  municipality: OTZARRETA_ENTITY.municipality,
  address: OTZARRETA_ENTITY.fullAddress,
  description: `Caserío tradicional vasco y asador en Santo Domingo Hiribidea, 13, 48160 Derio (Bizkaia): cocina de cazuela vasca y parrilla al carbón de encina dirigida por Eduardo Martínez. Salón acristalado de 50 a 200 comensales y capacidad total de hasta ${OTZARRETA_ENTITY.capacityPax} pax con jardines botánicos para ceremonias civiles, carpa climatizada y ${OTZARRETA_ENTITY.parkingSpaces} plazas de aparcamiento privado.`,
  price: `${new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(OTZARRETA_ENTITY.weddingPriceFromEur)} €`,
  priceLabel: 'Desde',
  basePrice: OTZARRETA_ENTITY.weddingPriceFromEur,
  capacidadMaxPax: OTZARRETA_ENTITY.capacityPax,
  phone: OTZARRETA_ENTITY.primaryPhone,
  telephone: OTZARRETA_ENTITY.primaryPhone,
  has_real_phone: true,
  hasDirectPhone: true,
  verified: true,
  img: OTZARRETA_ENTITY.scrapedAssets.facade,
  imageUrls: [OTZARRETA_ENTITY.scrapedAssets.facade, OTZARRETA_ENTITY.scrapedAssets.diningHall],
  gallery: [OTZARRETA_ENTITY.scrapedAssets.facade, OTZARRETA_ENTITY.scrapedAssets.diningHall],
  galleryReal: [OTZARRETA_ENTITY.scrapedAssets.facade, OTZARRETA_ENTITY.scrapedAssets.diningHall],
  has_real_gallery: true,
  galleryAugmented: false,
  isPreferred: true,
  badge: 'ALIANZA VIP · CASERÍO VERIFICADO',
  customUrl: '/ezkertza-berria',
});

function normalizeSearchText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function isOtzarretaRecord(record: { id?: unknown; slug?: unknown; name?: unknown }): boolean {
  const id = String(record.id ?? '');
  const slug = String(record.slug ?? '');
  const name = String(record.name ?? '');
  return id === 'v-32714' || slug === OTZARRETA_ENTITY.slug || /otzarreta/i.test(slug) || /otzarreta/i.test(name);
}

function buildCanonicalOtzarretaRecord(
  p: {
    id?: unknown;
    vendorId?: unknown;
    shaHash?: unknown;
    rating?: unknown;
    reviewsCount?: unknown;
  },
  meta: {
    isClaimed: boolean;
    estadoHomologacion: 'CERTIFICADA_GOLD_MASTER' | 'AUDITORIA_VIGENTE' | 'ASOCIADO_STANDARD';
  },
): ProviderItem {
  const canonicalMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${OTZARRETA_CANONICAL_API.name} ${OTZARRETA_ENTITY.fullAddress}`,
  )}`;
  const canonicalSearchUrl = `https://www.google.com/search?q=${encodeURIComponent(
    `${OTZARRETA_CANONICAL_API.name} ${OTZARRETA_ENTITY.municipality} ${OTZARRETA_ENTITY.province} telefono`,
  )}`;

  return {
    id: typeof p.id === 'string' && p.id.length > 0 ? p.id : 'v-32714',
    ...(typeof p.shaHash === 'string' ? { shaHash: p.shaHash } : {}),
    ...(typeof p.rating === 'number' ? { rating: p.rating } : {}),
    ...(typeof p.reviewsCount === 'number' ? { reviews: p.reviewsCount, reviewsCount: p.reviewsCount } : {}),
    isClaimed: meta.isClaimed,
    estadoHomologacion: meta.estadoHomologacion,
    ...OTZARRETA_CANONICAL_API,
    profile_url: OTZARRETA_ENTITY.website,
    sourceUrl: OTZARRETA_ENTITY.website,
    originHtml: null,
    original_html: null,
    google_search_url: canonicalSearchUrl,
    google_maps_url: canonicalMapsUrl,
    description_full: OTZARRETA_CANONICAL_API.description,
    faqs: [],
    services_list: [...OTZARRETA_ENTITY.affiliatedVenues[0].features],
  };
}

const SUBCATEGORY_KEYWORD_MAP: Record<string, string[]> = {
  finca: ['finca', 'dehesa', 'huerta', 'campo', 'rústica', 'rustica', 'fincas'],
  cortijo: ['cortijo', 'cortijos', 'hacienda', 'haciendas', 'cigarral', 'cigarrales', 'rancho'],
  masia: ['masia', 'masía', 'masias', 'masías', 'caserio', 'caserío', 'caserios', 'pazo', 'pazos', 'casona', 'casa rural'],
  palacio: ['palacio', 'palacios', 'castillo', 'castillos', 'torre', 'fortaleza', 'alcazar', 'alcázar'],
  hotel: ['hotel', 'hoteles', 'parador', 'paradores', 'resort', 'suites'],
  restaurante: ['restaurante', 'restaurantes', 'asador', 'asadores', 'mesón', 'meson', 'posada'],
  salon: ['salon', 'salón', 'salones', 'complejo', 'banquetes'],
  bodega: ['bodega', 'bodegas', 'viñedo', 'viñedos', 'vinedo', 'enoturismo'],
  singular: ['singular', 'singulares', 'monumento', 'teatro', 'museo', 'invernadero', 'carpa', 'fábrica', 'fabrica'],
  playa: ['playa', 'playas', 'mar', 'costa', 'terraza', 'acantilado', 'puerto', 'bahía', 'bahia'],
  rustica: ['rústica', 'rustica', 'dehesa', 'finca rústica'],
  solista: ['solista', 'edwin agudelo', 'cantante', 'vocalista', 'bolero', 'balada', 'tributo', 'acústico', 'acustico', 'crooner', 'cantautor'],
  mariachi: ['mariachi', 'ranchera', 'mexicano', 'charro', 'jarabe', 'coro rociero', 'rociero', 'tuna', 'folclore', 'folklore', 'gaitero', 'chirigota'],
  dj: ['dj', 'deejay', 'discomovil', 'discomóvil', 'animación musical', 'animador', 'disco móvil', 'electronic', 'dance'],
  banda: ['banda', 'grupo', 'orquesta', 'rock', 'pop', 'tributo', 'combo', 'charanga', 'brass', 'versiones'],
  cuerdas: ['cuerdas', 'cuerda', 'violín', 'violin', 'chelo', 'cello', 'cuarteto', 'clásica', 'clasica', 'arpa', 'piano', 'ópera', 'opera', 'lírico', 'lirico', 'sacra', 'gospel', 'tenor', 'soprano'],
  flamenco: ['flamenco', 'rumba', 'cantaor', 'guitarra', 'guitarrista', 'cuadro flamenco', 'sevillanas', 'zapateado'],
  jazz: ['jazz', 'blues', 'swing', 'bossa nova', 'bossa', 'soul', 'funk', 'dixieland', 'big band', 'crooner'],
  magia: ['mago', 'magia', 'ilusionista', 'mentalista', 'ilusionismo', 'close-up'],
  artes_escenicas: ['circo', 'acróbata', 'acrobata', 'zancudo', 'fuego', 'malabares', 'danza', 'bailarines', 'cabaret', 'drag queen', 'performance', 'batucada', 'zancudos'],
  humor: ['humor', 'comedia', 'cómico', 'comico', 'monólogo', 'monologo', 'monologuista', 'stand up', 'presentador', 'showman'],
  infantil: ['infantil', 'cantajuegos', 'animación infantil', 'cuentacuentos', 'títeres', 'marionetas', 'magia infantil', 'payaso'],
};

function extractMaxCapacity(text?: string | null): number | null {
  if (!text || typeof text !== 'string') return null;
  const t = text.toLowerCase().replace(/\./g, '');
  const regex = /(\d{2,4})\s*(?:personas|invitados|comensales|pax|plazas|asistentes)/g;
  let max: number | null = null;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(t)) !== null) {
    const n = parseInt(m[1], 10);
    if (n >= 20 && n <= 12000) {
      if (max === null || n > max) max = n;
    }
  }
  return max;
}

function extractFaqText(faqs: unknown): string {
  if (!Array.isArray(faqs)) return '';
  return faqs
    .map((f) => {
      if (!f || typeof f !== 'object') return '';
      const entry = f as { question?: unknown; answer?: unknown };
      return `${String(entry.question ?? '')} ${String(entry.answer ?? '')}`;
    })
    .join(' ');
}

function buildCapacityText(p: {
  description_full?: string | null;
  description?: string | null;
  faqs?: unknown;
}): string {
  return `${p.description_full || ''} ${p.description || ''} ${extractFaqText(p.faqs)}`;
}

export function extractProviderFacets(p: {
  category?: string | null;
  description?: string | null;
  description_full?: string | null;
  services_list?: unknown;
  faqs?: unknown;
}): ProviderFacetTags {
  const servicesJoined = Array.isArray(p.services_list)
    ? p.services_list.map((s) => String(s)).join(' ')
    : '';
  const faqJoined =
    typeof p.faqs === 'object' && p.faqs !== null && !Array.isArray(p.faqs)
      ? Object.entries(p.faqs as Record<string, unknown>)
          .map(([k, v]) => `${k} ${String(v ?? '')}`)
          .join(' ')
      : extractFaqText(p.faqs);
  const full = `${p.category || ''} ${p.description_full || ''} ${p.description || ''} ${servicesJoined} ${faqJoined}`.toLowerCase();

  return {
    exclusividad: /exclusiv|un\s*(?:solo|unico|[uú]nico)\s*evento|solo\s+una\s+boda/i.test(full),
    alojamiento: /alojamiento|habitaci[oó]n|hotel|suites?|dormir|hospedaje/i.test(full),
    cocinaPropia: /cocina\s+propia|catering\s+propio|chef|fogones|asador/i.test(full),
    sonidoPropio: /sonido\s+propio|equipo\s+de\s+sonido|bose|altavoces|microfon|aut[oó]nomo/i.test(full),
    alergenos: /cel[ií]ac|al[eé]rgen|vegano|sin\s+gluten|men[uú]\s+especial/i.test(full),
    showcooking: /showcooking|brasa|en\s+directo|jam[oó]n\s+al\s+corte|paella/i.test(full),
    dron: /\bdron\b|a[eé]reas|fpv/i.test(full),
    iluminacionDmx: /dmx|iluminaci[oó]n|cabezas\s+m[oó]viles|led\s+arquitect[oó]nica/i.test(full),
  };
}

export function matchesFacetedFilters(
  p: {
    capacidadMaxPax?: number | null;
    description?: string | null;
    description_full?: string | null;
    services_list?: unknown;
    faqs?: unknown;
    category?: string | null;
    facets?: ProviderFacetTags;
  },
  filters: FacetedSearchFilters,
): boolean {
  const paxCap = p.capacidadMaxPax ?? extractMaxCapacity(buildCapacityText(p));
  if (typeof filters.aforoMin === 'number' && filters.aforoMin > 0) {
    if (paxCap !== null && paxCap < filters.aforoMin) return false;
  }
  const facets = p.facets ?? extractProviderFacets(p);
  if (filters.exclusividad && !facets.exclusividad) return false;
  if (filters.alojamiento && !facets.alojamiento) return false;
  if (filters.cocinaPropia && !facets.cocinaPropia) return false;
  if (filters.sonidoPropio && !facets.sonidoPropio) return false;
  if (filters.alergenos && !facets.alergenos) return false;
  if (filters.dron && !facets.dron) return false;
  if (filters.iluminacionDmx && !facets.iluminacionDmx) return false;
  return true;
}

function resolveModuleDir(): string | null {
  try {
    if (typeof import.meta?.url === 'string' && import.meta.url.startsWith('file:')) {
      return path.dirname(fileURLToPath(import.meta.url));
    }
  } catch {
    /* entorno sin file:// import.meta.url */
  }
  return null;
}

async function loadStaticDataset(targetFile: string, requestUrl?: string): Promise<string | null> {
  const moduleDir = resolveModuleDir();
  const candidatePaths = [
    path.join(process.cwd(), 'public', 'data', 'providers', targetFile),
    path.join(process.cwd(), '.next', 'standalone', 'public', 'data', 'providers', targetFile),
    ...(moduleDir ? [path.join(moduleDir, '..', '..', '..', '..', 'public', 'data', 'providers', targetFile)] : []),
    path.join(process.cwd(), 'public', 'data', 'artists', targetFile),
    path.join(process.cwd(), '.next', 'standalone', 'public', 'data', 'artists', targetFile),
    ...(moduleDir ? [path.join(moduleDir, '..', '..', '..', '..', 'public', 'data', 'artists', targetFile)] : []),
  ];

  if (targetFile === 'musica.json') {
    candidatePaths.push(
      path.join(process.cwd(), 'public', 'data', 'artists', 'artists_canonical.json'),
      path.join(process.cwd(), '.next', 'standalone', 'public', 'data', 'artists', 'artists_canonical.json'),
      ...(moduleDir ? [path.join(moduleDir, '..', '..', '..', '..', 'public', 'data', 'artists', 'artists_canonical.json')] : []),
    );
  }

  for (const p of candidatePaths) {
    try {
      if (fs.existsSync(/*turbopackIgnore: true*/ p)) {
        return fs.readFileSync(/*turbopackIgnore: true*/ p, 'utf-8');
      }
    } catch {
      /* continuar */
    }
  }

  if (!requestUrl) {
    return null;
  }

  try {
    const origin = new URL(requestUrl).origin;
    if (targetFile === 'musica.json' || targetFile === 'artists_canonical.json') {
      const artRes = await fetch(`${origin}/data/artists/artists_canonical.json`, { cache: 'no-store' });
      if (artRes.ok) return await artRes.text();
    }
    const res = await fetch(`${origin}/data/providers/${targetFile}`, {
      cache: 'no-store',
    });
    if (res.ok) return await res.text();
  } catch {
    /* sin conexion */
  }

  return null;
}

async function loadParsedJsonList(targetFile: string, requestUrl?: string): Promise<readonly RawProviderRecord[]> {
  const cached = jsonChunkCache.get(targetFile);
  if (cached) return cached;

  const raw = await loadStaticDataset(targetFile, requestUrl);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const typed = parsed as RawProviderRecord[];
    jsonChunkCache.set(targetFile, typed);
    return typed;
  } catch {
    return [];
  }
}

async function loadManifest(requestUrl?: string): Promise<Record<string, ProviderManifestPartition> | null> {
  if (globalForSearchCache.__earDirManifestCache) {
    return globalForSearchCache.__earDirManifestCache;
  }
  const manifestRaw = await loadStaticDataset('manifest.json', requestUrl);
  if (!manifestRaw) return null;
  try {
    const parsed = JSON.parse(manifestRaw) as Record<string, ProviderManifestPartition>;
    globalForSearchCache.__earDirManifestCache = parsed;
    return parsed;
  } catch {
    return null;
  }
}

async function loadCategoryPartition(category: string, requestUrl?: string): Promise<RawProviderRecord[]> {
  let chunks: string[] = [`${category}.json`];
  const manifest = await loadManifest(requestUrl);
  const entry = manifest?.[category];
  if (entry && Array.isArray(entry.chunks) && entry.chunks.length > 0) {
    chunks = entry.chunks;
  }

  const lists = await Promise.all(chunks.map((file) => loadParsedJsonList(file, requestUrl)));
  return lists.flat();
}

function isDirtyImage(u: unknown): boolean {
  if (!u || typeof u !== 'string') return true;
  const trimmed = u.trim();
  const hasValidPrefix =
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/images/') ||
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('/media/');
  return (
    !hasValidPrefix ||
    trimmed.includes('.svg') ||
    trimmed.includes('gen_logoHeader') ||
    trimmed.includes('default_avatar') ||
    trimmed.includes('741e9617168a2484.jpg') ||
    trimmed.includes('20220604-144758-r_1_163651-173249033448427') ||
    trimmed.includes('c2524615ca092dc557196134bcbbcdc1') ||
    trimmed.includes('cobi%2fmedia%2fcct61%2fcache') ||
    trimmed.includes('/cct61/cache/') ||
    trimmed.includes('celebrents.s3.amazonaws.com') ||
    trimmed.includes('photo-1519741497674-611481863552')
  );
}

function resolveEstadoHomologacion(
  p: { estadoHomologacion?: unknown; status?: unknown },
  isClaimed: boolean,
): 'CERTIFICADA_GOLD_MASTER' | 'AUDITORIA_VIGENTE' | 'ASOCIADO_STANDARD' {
  if (
    p.estadoHomologacion === 'CERTIFICADA_GOLD_MASTER' ||
    p.estadoHomologacion === 'AUDITORIA_VIGENTE' ||
    p.estadoHomologacion === 'ASOCIADO_STANDARD'
  ) {
    return p.estadoHomologacion;
  }
  if (p.status === 'VERIFIED_ACTIVE' || p.status === 'APPROVED_SCLASS') {
    return isClaimed ? 'CERTIFICADA_GOLD_MASTER' : 'AUDITORIA_VIGENTE';
  }
  return 'ASOCIADO_STANDARD';
}

async function queryStaticProviders(
  options: {
    category?: string | null;
    province?: string | null;
    q?: string | null;
    subcategory?: string | null;
    maxPrice?: number | null;
    page: number;
    limit: number;
    requestUrl?: string;
  } & FacetedSearchFilters,
): Promise<{ total: number; providers: ProviderItem[] }> {
  const {
    category,
    province,
    q,
    subcategory,
    maxPrice,
    page,
    limit,
    requestUrl,
    aforoMin,
    exclusividad,
    alojamiento,
    cocinaPropia,
    sonidoPropio,
    alergenos,
    dron,
    iluminacionDmx,
  } = options;
  const normCat = normalizeBodasNetCategory(category);
  const validCats = [
    'finca',
    'musica',
    'sonido',
    'catering',
    'foto',
    'decoracion',
    'wedding',
    'moda',
    'transporte',
    'servicios',
    'senior_care',
  ];

  let list: RawProviderRecord[] = [];

  if (normCat && validCats.includes(normCat)) {
    list = await loadCategoryPartition(normCat, requestUrl);
    if (normCat === 'musica') {
      const canonicalList = await loadParsedJsonList('artists_canonical.json', requestUrl);
      if (canonicalList.length > 0) {
        const seenIds = new Set(list.map((x) => x.id || x.slug));
        for (const item of canonicalList) {
          const key = item.id || item.slug;
          if (key && !seenIds.has(key)) {
            seenIds.add(key);
            list.push(item);
          }
        }
      }
    }
  } else {
    const files = [
      'finca',
      'catering',
      'foto',
      'musica',
      'decoracion',
      'wedding',
      'moda',
      'transporte',
      'sonido',
      'servicios',
    ];
    const partitions = await Promise.all(files.map((f) => loadCategoryPartition(f, requestUrl)));
    list = partitions.flat();
  }

  if (list.length === 0) {
    if (normCat === 'musica') {
      list = [...(await loadParsedJsonList('musica.json', requestUrl))];
    } else {
      const featured = await loadParsedJsonList('all_featured.json', requestUrl);
      if (featured.length > 0) {
        if (normCat && normCat !== 'ALL') {
          list = featured.filter((item) => {
            const itemCat = (item.category || '').toLowerCase().trim();
            if (normCat === 'finca') {
              return (
                itemCat.includes('finca') ||
                itemCat.includes('espacio') ||
                (item.description || '').toLowerCase().includes('finca')
              );
            }
            return itemCat === normCat;
          });
        } else {
          list = [...featured];
        }
      }
    }
  }

  if (normCat === 'finca') {
    if (list.length === 0) {
      list = [...FINCAS_HOMOLOGADAS_ITEMS];
    } else {
      const existingIds = new Set(list.map((x) => x.id));
      const missing = FINCAS_HOMOLOGADAS_ITEMS.filter((f) => !existingIds.has(f.id));
      if (missing.length > 0) {
        list = [...missing, ...list];
      }
    }
  }

  if (list.length === 0) {
    if (normCat === 'finca') {
      return {
        total: FINCAS_HOMOLOGADAS_ITEMS.length,
        providers: FINCAS_HOMOLOGADAS_ITEMS as unknown as ProviderItem[],
      };
    }
    return { total: 0, providers: [] };
  }

  if (province && province !== 'ALL' && province.trim() !== '') {
    list = list.filter((p) => {
      if (isOtzarretaRecord(p)) {
        return isProvinceMatch(province, OTZARRETA_ENTITY.province);
      }
      return isProvinceMatch(province, p.province || '');
    });
  }

  if (q) {
    const qNorm = normalizeSearchText(q);
    list = list.filter((p) => {
      if (isOtzarretaRecord(p)) {
        return (
          normalizeSearchText(OTZARRETA_CANONICAL_API.name).includes(qNorm) ||
          normalizeSearchText(OTZARRETA_CANONICAL_API.description).includes(qNorm) ||
          normalizeSearchText(OTZARRETA_CANONICAL_API.municipality).includes(qNorm)
        );
      }
      return (
        normalizeSearchText(p.name || '').includes(qNorm) ||
        normalizeSearchText(p.description || '').includes(qNorm) ||
        normalizeSearchText(p.municipality || '').includes(qNorm)
      );
    });
  }

  if (subcategory && subcategory !== 'all') {
    const subcatLower = subcategory.toLowerCase().trim();
    const keywords = SUBCATEGORY_KEYWORD_MAP[subcatLower] || [subcatLower];

    list = list.filter((p) => {
      if (p.gremioTag && p.gremioTag.toLowerCase() === subcatLower) {
        return true;
      }

      const nameLower = (p.name || '').toLowerCase();
      const catLower = (p.category || '').toLowerCase();
      const descLower = (p.description || '').toLowerCase();

      if (subcatLower === 'mariachi') {
        const hasMariachiGenre = Array.isArray(p.genres) && p.genres.some((g) => /mariachi/i.test(g));
        return (
          hasMariachiGenre ||
          /mariachi|ranchera|charro|mexicano|rociero/i.test(nameLower) ||
          /mariachi|ranchera|charro|rociero/i.test(descLower)
        );
      }
      if (subcatLower === 'dj') {
        return (
          /\b(dj|djs|discomovil|discomóvil|disc-jockey)\b/i.test(nameLower) ||
          /\b(dj|discomovil)\b/i.test(catLower) ||
          /\b(dj|discomovil)\b/i.test(descLower)
        );
      }
      if (subcatLower === 'flamenco') {
        return /flamenco|rumba|sevillana|rociero|guitarra/i.test(nameLower) || /flamenco|rumba/i.test(descLower);
      }
      if (subcatLower === 'cuerdas') {
        return (
          /cuarteto|violín|violin|cuerda|chelo|soprano|tenor lírico|ópera|arpa|piano/i.test(nameLower) ||
          /cuarteto|violín|cuerda/i.test(descLower)
        );
      }
      if (subcatLower === 'jazz') {
        return /jazz|blues|swing|bossa|soul|crooner/i.test(nameLower) || /jazz|blues|swing/i.test(descLower);
      }
      if (subcatLower === 'magia') {
        return /mago|magia|ilusionis|mentalist/i.test(nameLower) || /mago|magia|ilusion/i.test(descLower);
      }
      if (subcatLower === 'artes_escenicas') {
        return (
          /circo|acróbata|acrobata|zancudo|fuego|malabar|danza|cabaret|drag|batucada/i.test(nameLower) ||
          /circo|acróbata|zancudo|fuego/i.test(descLower)
        );
      }
      if (subcatLower === 'humor') {
        return (
          /humor|comedia|cómico|comico|monólogo|monologo|stand up|showman/i.test(nameLower) ||
          /humor|comedia|cómico|monólogo/i.test(descLower)
        );
      }
      if (subcatLower === 'infantil') {
        return (
          /infantil|cantajuegos|cuentacuentos|títeres|marionetas|payaso/i.test(nameLower) ||
          /infantil|cantajuegos/i.test(descLower)
        );
      }

      return keywords.some((k) => nameLower.includes(k) || descLower.includes(k));
    });
  }

  if (maxPrice && !isNaN(maxPrice) && maxPrice > 0) {
    list = list.filter((p) => {
      const price = typeof p.basePrice === 'number' ? p.basePrice : parseInt(String(p.price || ''), 10);
      return !price || isNaN(price) || price <= maxPrice;
    });
  }

  if (
    aforoMin ||
    exclusividad ||
    alojamiento ||
    cocinaPropia ||
    sonidoPropio ||
    alergenos ||
    dron ||
    iluminacionDmx
  ) {
    list = list.filter((p) =>
      matchesFacetedFilters(p, {
        aforoMin,
        exclusividad,
        alojamiento,
        cocinaPropia,
        sonidoPropio,
        alergenos,
        dron,
        iluminacionDmx,
      }),
    );
  }

  list = list.filter((p) => {
    const n = (p.name || '').toLowerCase();
    if (
      n.includes('mariachis elite') ||
      n.includes('mariachi elite') ||
      n.includes('elite a coruna') ||
      n.includes('elite albacete')
    ) {
      return false;
    }
    return true;
  });

  const provStr = typeof province === 'string' ? province.trim() : '';
  const hasExplicitNonBasqueProvince =
    provStr.length > 0 &&
    provStr !== 'ALL' &&
    !isProvinceMatch(provStr, 'Bizkaia') &&
    !isProvinceMatch(provStr, 'Vizcaya');
  const isBasqueFilter =
    !hasExplicitNonBasqueProvince &&
    ((provStr.length > 0 && (isProvinceMatch(provStr, 'Bizkaia') || isProvinceMatch(provStr, 'Vizcaya'))) ||
      Boolean(
        q && /derio|bilbao|bizkaia|vizcaya|txorierri|uribe|mungia|getxo|leioa|barakaldo|otzarreta|ezkertza|eduardo/i.test(q),
      ));

  if (isBasqueFilter) {
    const otzList = list.filter((p) => isOtzarretaRecord(p));
    const nonOtzList = list.filter((p) => !isOtzarretaRecord(p));
    if (otzList.length > 0) {
      list = [otzList[0], ...nonOtzList];
    } else if (!normCat || normCat === 'ALL' || normCat === 'finca' || normCat === 'catering') {
      list = [{ id: 'v-32714', ...OTZARRETA_CANONICAL_API } as RawProviderRecord, ...nonOtzList];
    }
  }

  const total = list.length;
  const skip = (page - 1) * limit;
  const centralitaNine = CENTRALITA.raw.slice(-9);

  const providers: ProviderItem[] = list.slice(skip, skip + limit).map((p) => {
    const rawName = p.name || '';
    const cleanedName = rawName
      .replace(/\s*-\s*Consulta disponibilidad y precios.*/i, '')
      .replace(/\s*-\s*Precios.*/i, '')
      .replace(/\s*-\s*Fotos y opiniones.*/i, '')
      .trim();

    const rawImages =
      p.imageUrls && p.imageUrls.length > 0
        ? p.imageUrls
        : p.gallery && p.gallery.length > 0
          ? p.gallery
          : p.img
            ? [p.img]
            : [];
    const cleanImages = rawImages.filter((u): u is string => typeof u === 'string' && !isDirtyImage(u));
    const upstreamReal = p.galleryReal;
    const realGallery = Array.isArray(upstreamReal)
      ? upstreamReal.filter((u): u is string => typeof u === 'string')
      : getRealGallery(p.category, cleanImages);
    const uniqueCleanImages = Array.from(new Set(cleanImages));
    const finalImages =
      uniqueCleanImages.length >= 2
        ? uniqueCleanImages
        : Array.from(new Set(getApiAugmentedGallery(p.category, uniqueCleanImages)));

    const rawPhone = (p.phone || p.telephone || '').trim();
    const cleanDigits = rawPhone.replace(/[^\d]/g, '');
    const isFake =
      !cleanDigits ||
      cleanDigits.includes(centralitaNine) ||
      cleanDigits.includes('703831064') ||
      cleanDigits.includes('721056835') ||
      cleanDigits.includes('999999999') ||
      cleanDigits.includes('727272727');
    const has_real_phone =
      Boolean(p.hasDirectPhone) || (!isFake && cleanDigits.length >= 9 && !cleanDigits.includes(centralitaNine));
    const cleanPhone = has_real_phone ? rawPhone : null;

    const slug = (p.slug || (p.id !== undefined ? String(p.id) : '')).trim();
    const catSlug =
      p.category === 'finca'
        ? 'fincas-para-bodas'
        : p.category === 'musica'
          ? 'musica'
          : p.category === 'catering'
            ? 'catering'
            : p.category || 'empresas';
    const profile_url = p.profile_url || (slug ? `https://www.bodas.net/${catSlug}/${slug}` : null);
    const sourceUrl = p.sourceUrl || profile_url;
    const locationForSearch = p.municipality || p.address || p.province || '';
    const google_search_url = `https://www.google.com/search?q=${encodeURIComponent(
      `${cleanedName} ${locationForSearch} telefono`,
    )}`;
    const google_maps_url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      `${cleanedName} ${p.address || p.province || ''}`,
    )}`;
    const originHtml = p.originHtml || p.original_html || (slug ? `${slug}.html` : null);

    const isClaimed = Boolean(p.isClaimed);
    const estadoHomologacion = resolveEstadoHomologacion(p, isClaimed);

    if (isOtzarretaRecord(p)) {
      return buildCanonicalOtzarretaRecord(p, { isClaimed, estadoHomologacion });
    }

    const mapped = {
      ...p,
      id: p.id ?? slug ?? cleanedName,
      vendorId: undefined,
      name: cleanedName || rawName,
      phone: cleanPhone,
      telephone: cleanPhone ?? undefined,
      has_real_phone,
      isClaimed,
      estadoHomologacion,
      capacidadMaxPax: p.capacidadMaxPax ?? extractMaxCapacity(buildCapacityText(p)) ?? undefined,
      facets: extractProviderFacets(p),
      price: p.price ?? undefined,
      isPreferred: Boolean(p.isPreferred),
      badge: p.badge || (p.isPreferred ? 'CASERÍO VERIFICADO · ALIANZA VIP' : undefined),
      customUrl: p.customUrl || undefined,
      profile_url: null,
      sourceUrl: null,
      originHtml,
      google_search_url: undefined,
      google_maps_url: undefined,
      original_html: originHtml,
      img: finalImages[0] || p.img,
      imageUrls: finalImages,
      gallery: finalImages,
      galleryReal: Array.from(new Set(realGallery)),
      has_real_gallery: realGallery.length > 0,
      galleryAugmented: finalImages.length > realGallery.length,
    };

    return mapped as ProviderItem;
  });

  return { total, providers };
}

export async function searchProvidersServer(
  params: SearchProvidersServerParams,
): Promise<SearchProvidersServerResult> {
  const category = params.category ?? params.cat ?? null;
  const province = params.province ?? params.provincia ?? null;
  const subcategory = params.subcategory ?? params.subcat ?? null;
  const maxPrice = typeof params.maxPrice === 'number' && !isNaN(params.maxPrice) ? params.maxPrice : null;
  const q = (params.q || '').trim();
  const page = Math.max(1, typeof params.page === 'number' && !isNaN(params.page) ? Math.floor(params.page) : 1);
  const limit = Math.min(
    2000,
    Math.max(1, typeof params.limit === 'number' && !isNaN(params.limit) ? Math.floor(params.limit) : 24),
  );
  const skip = (page - 1) * limit;

  const normalizedCategory = normalizeBodasNetCategory(category);
  const canonicalProvinceObj = resolveProvince(province);
  const normalizedProvince = canonicalProvinceObj
    ? canonicalProvinceObj.name
    : province && province.trim() !== '' && !isAllSpainProvince(province)
      ? findCanonicalProvinceName(province) || province.trim()
      : null;

  // Bloque S7 · Fail-closed: no public exposure of third-party listings.
  if (params.allowInternalThirdParty !== true) {
    return {
      success: true,
      providers: [],
      items: [],
      total: 0,
      page,
      limit,
      totalPages: 0,
      normalizedCategory,
      normalizedProvince,
      source: 'STATIC_EDGE_SYNCHRONIZED',
    };
  }

  const isLocalDb = (process.env.POSTGRES_PRISMA_URL || '').includes('localhost');
  const isNetlify = Boolean(process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME);

  if (process.env.POSTGRES_PRISMA_URL && (!isNetlify || !isLocalDb)) {
    try {
      const where: Prisma.VendorShadowProfileWhereInput = {};
      if (normalizedCategory && normalizedCategory !== 'ALL') {
        where.category = { contains: normalizedCategory, mode: 'insensitive' };
      }

      const andConditions: Prisma.VendorShadowProfileWhereInput[] = [];
      if (canonicalProvinceObj) {
        const provinceVariants = getProvinceSearchVariants(canonicalProvinceObj.name);
        const matchesOtzarretaProvince = isProvinceMatch(canonicalProvinceObj.name, OTZARRETA_ENTITY.province);
        where.OR = [
          ...provinceVariants.map((variant) => ({
            province: { contains: variant, mode: 'insensitive' as const },
          })),
          { province: { equals: canonicalProvinceObj.code, mode: 'insensitive' } },
          ...(matchesOtzarretaProvince
            ? [
                { id: 'v-32714' },
                { name: { contains: 'otzarreta', mode: 'insensitive' as const } },
              ]
            : []),
        ];
        if (!matchesOtzarretaProvince) {
          andConditions.push(
            { id: { not: 'v-32714' } },
            { NOT: { name: { contains: 'otzarreta', mode: 'insensitive' } } },
          );
        }
      } else if (province && province.trim() !== '' && !isAllSpainProvince(province)) {
        where.province = { contains: province.trim(), mode: 'insensitive' };
        andConditions.push(
          { id: { not: 'v-32714' } },
          { NOT: { name: { contains: 'otzarreta', mode: 'insensitive' } } },
        );
      }

      if (q) {
        const qNorm = normalizeSearchText(q);
        const otzarretaMatchesCanonicalQ = [
          OTZARRETA_CANONICAL_API.name,
          OTZARRETA_CANONICAL_API.description,
          OTZARRETA_CANONICAL_API.municipality,
        ].some((field) => normalizeSearchText(field).includes(qNorm));

        andConditions.push({
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { description: { contains: q, mode: 'insensitive' } },
            { municipality: { contains: q, mode: 'insensitive' } },
            ...(otzarretaMatchesCanonicalQ
              ? [
                  { id: 'v-32714' },
                  { name: { contains: 'otzarreta', mode: 'insensitive' as const } },
                ]
              : []),
          ],
        });

        if (!otzarretaMatchesCanonicalQ) {
          andConditions.push(
            { id: { not: 'v-32714' } },
            { NOT: { name: { contains: 'otzarreta', mode: 'insensitive' } } },
          );
        }
      }

      if (subcategory && subcategory !== 'all') {
        const keywords = SUBCATEGORY_KEYWORD_MAP[subcategory.toLowerCase()] || [subcategory];
        andConditions.push({
          OR: keywords.flatMap((kw) => [
            { name: { contains: kw, mode: 'insensitive' } },
            { description: { contains: kw, mode: 'insensitive' } },
          ]),
        });
      }

      if (andConditions.length > 0) where.AND = andConditions;

      const [total, dbProviders] = await Promise.all([
        prisma.vendorShadowProfile.count({ where }),
        prisma.vendorShadowProfile.findMany({
          where,
          skip,
          take: limit,
          orderBy: { reviewsCount: 'desc' },
        }),
      ]);

      if (total > 0) {
        const sanitizedProviders: ProviderItem[] = dbProviders.map((p) => {
          const rawName = p.name || '';
          const cleanedName = rawName
            .replace(/\s*-\s*Consulta disponibilidad y precios.*/i, '')
            .replace(/\s*-\s*Precios.*/i, '')
            .replace(/\s*-\s*Fotos y opiniones.*/i, '')
            .trim();

          const cleanImages = (p.imageUrls || []).filter((u) => !isDirtyImage(u));
          const realGallery = getRealGallery(p.category, cleanImages);
          const seededImages =
            cleanImages.length > 0
              ? cleanImages
              : [getApiFallbackImage(p.category, p.id || p.shaHash || p.name)];
          const finalImages = getApiAugmentedGallery(p.category, seededImages);

          if (isOtzarretaRecord(p)) {
            const isClaimed = Boolean((p as { isClaimed?: unknown }).isClaimed);
            const estadoHomologacion = resolveEstadoHomologacion(
              { status: p.status },
              isClaimed,
            );
            return buildCanonicalOtzarretaRecord(p, { isClaimed, estadoHomologacion });
          }

          const mappedRecord = {
            ...p,
            name: cleanedName || rawName,
            capacidadMaxPax: extractMaxCapacity(buildCapacityText(p)) ?? undefined,
            img: finalImages[0],
            imageUrls: finalImages,
            gallery: finalImages,
            galleryReal: realGallery,
            has_real_gallery: realGallery.length > 0,
            galleryAugmented: finalImages.length > realGallery.length,
          };

          return mappedRecord as unknown as ProviderItem;
        });

        return {
          success: true,
          providers: sanitizedProviders,
          items: sanitizedProviders,
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
          normalizedCategory,
          normalizedProvince,
          source: 'PRISMA_DATABASE',
        };
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn('[PROFILES-SEARCH] Prisma DB inaccesible, cayendo a Static Fallback:', msg);
    }
  }

  const { total, providers } = await queryStaticProviders({
    category,
    province,
    q,
    subcategory,
    maxPrice,
    page,
    limit,
    requestUrl: params.requestUrl,
    aforoMin: params.aforoMin,
    exclusividad: params.exclusividad,
    alojamiento: params.alojamiento,
    cocinaPropia: params.cocinaPropia,
    sonidoPropio: params.sonidoPropio,
    alergenos: params.alergenos,
    dron: params.dron,
    iluminacionDmx: params.iluminacionDmx,
  });

  return {
    success: true,
    providers,
    items: providers,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
    normalizedCategory,
    normalizedProvince,
    source: 'STATIC_EDGE_SYNCHRONIZED',
  };
}

/**
 * Projects raw search records into public-safe, lean `ProviderItem` objects
 * for SSR RSC serialization into `ProveedoresDirectoryClient` (strips `email`,
 * `enrichment_evidence`, `provenance`, `claimToken`, raw `description_full` bloat,
 * and applies `resolvePublicProviderDisplayName` + phone/verified gating).
 */
let cachedIntruderSlugs: Set<string> | null = null;
function getTaxonomyIntruderSlugs(): Set<string> {
  if (cachedIntruderSlugs) return cachedIntruderSlugs;
  const set = new Set<string>();
  try {
    const reportPath = path.join(process.cwd(), 'reports', 'TAXONOMY_INTRUDERS_REPORT.json');
    if (fs.existsSync(reportPath)) {
      const parsed = JSON.parse(fs.readFileSync(reportPath, 'utf8')) as { intruderSlugs?: string[] };
      for (const s of parsed.intruderSlugs ?? []) set.add(s);
    }
  } catch {
    // Fallback to regex rules below
  }
  cachedIntruderSlugs = set;
  return set;
}

const INTRUDER_FINCA_RE =
  /\b(hair\s*salon|beauty\s*sal[oó]n|peluquer[ií]a|barber[ií]a|est[eé]tica|u[ñn]as|nails|salon\s*concept)\b/i;
const INTRUDER_CATERING_RE = /\b(viatges?|viajes?|travel|atrapaviajes|cruceros?)\b/i;
const INTRUDER_MUSICA_RE = /\b(cakery|pasteler[ií]a|reposter[ií]a|peluquer[ií]a|hair\s*salon|beauty\s*sal[oó]n)\b/i;

function isTaxonomyIntruder(p: ProviderItem): boolean {
  const slug = String(p.slug || p.id || '').trim();
  if (slug && getTaxonomyIntruderSlugs().has(slug)) return true;
  const cat = String(p.category || '').toLowerCase();
  const text = `${p.name || ''} ${slug}`;
  if (cat === 'finca' && INTRUDER_FINCA_RE.test(text)) return true;
  if (cat === 'catering' && INTRUDER_CATERING_RE.test(text)) return true;
  if (cat === 'musica' && INTRUDER_MUSICA_RE.test(text)) return true;
  return false;
}

const SCRAPED_UI_GARBAGE_SERVER_RE =
  /(?:descubrir\s+proveedores\s+es\s+m[aá]s\s+f[aá]cil\s+desde\s+la\s+app[^.]*\.?|monta\s+tu\s+equipo\s*\d+\s*\/\s*\d+[^.]*\.?|desc[aá]rgala[^.]*\.?)/gi;

function cleanScrapedDescriptionServer(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.replace(SCRAPED_UI_GARBAGE_SERVER_RE, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return undefined;
  if (cleaned.length <= 220) return cleaned;
  const cut = cleaned.slice(0, 220);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 120 ? cut.slice(0, lastSpace) : cut).trim()}...`;
}

function sanitizeFaqsObject(
  rawFaqs: unknown,
  allowWhitelistedLinks: boolean,
): Record<string, string> | undefined {
  if (!rawFaqs || Array.isArray(rawFaqs) || typeof rawFaqs !== 'object') {
    return undefined;
  }
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(rawFaqs as Record<string, unknown>)) {
    const cleanKey = sanitizeFreeTextContact(k, { allowWhitelistedLinks });
    const cleanVal = sanitizeFreeTextContact(String(v ?? ''), { allowWhitelistedLinks });
    if (cleanKey && cleanVal) {
      clean[cleanKey] = cleanVal;
    }
  }
  return Object.keys(clean).length > 0 ? clean : undefined;
}

export function sanitizePublicDirectoryProviders(
  providers: readonly ProviderItem[],
): ProviderItem[] {
  const centralitaDigits = CENTRALITA.raw.slice(-9);

  return providers
    .filter(
      (p) =>
        !isTaxonomyIntruder(p) &&
        !isProviderBlacklisted({
          id: p.id,
          slug: p.slug,
          name: p.name,
        }),
    )
    .map((p) => {
    const rawPhone = String(p.phone || p.telephone || '').trim();
    const digits = rawPhone.replace(/\D/g, '');
    const hasVerifiableServerPhone =
      p.has_real_phone === true &&
      digits.length >= 9 &&
      !digits.includes(centralitaDigits);
    const verified = p.verified === true && hasVerifiableServerPhone;
    const province = findCanonicalProvinceName(p.province || '') || (p.province || '');
    const isFree = isFreeDirectoryListing(p);
    const displayName = resolvePublicProviderDisplayName({
      id: p.id,
      slug: p.slug,
      name: p.name,
      category: p.category,
      province,
      municipality: p.municipality,
      isClaimed: p.isClaimed,
      isPreferred: p.isPreferred,
    });
    const reviewCount = typeof p.reviews === 'number'
      ? p.reviews
      : typeof p.reviewsCount === 'number'
        ? p.reviewsCount
        : undefined;

    const cleanFaqs = sanitizeFaqsObject(p.faqs, !isFree);
    const rawCleanDesc = cleanScrapedDescriptionServer(p.description);
    const cleanDesc = rawCleanDesc
      ? sanitizeFreeTextContact(rawCleanDesc, { allowWhitelistedLinks: !isFree })
      : undefined;

    const rawBadge = (p.badge || '').replace(/\s*S-CLASS\s*/gi, ' ').trim();
    const safeBadge = verified
      ? rawBadge || 'PROVEEDOR VERIFICADO'
      : rawBadge && !/verificad|homologad/i.test(rawBadge)
        ? rawBadge
        : 'FICHA DEL DIRECTORIO';

    const rawWithCoords = p as ProviderItem & { lat?: number; lng?: number };
    const publicGeo = projectPublicGeoLocation({
      slug: String(p.slug || p.id),
      province,
      municipality: p.municipality,
      exactLat: typeof rawWithCoords.lat === 'number' ? rawWithCoords.lat : null,
      exactLng: typeof rawWithCoords.lng === 'number' ? rawWithCoords.lng : null,
      isFreeDirectory: isFree,
      hasUnlockedContact: false,
    });

    const mappedVert = mapSectorToCanonicalVertical(p.category);
    const galleryLen = Array.isArray(p.gallery) ? p.gallery.length : p.img ? 1 : 0;
    const completion = computeWeightedCompletionPct({
      realPhotosCount: galleryLen,
      hasStructuredRates:
        (typeof p.basePrice === 'number' && p.basePrice > 0) ||
        Boolean(p.services_list && p.services_list.length > 0),
      answeredFaqsCount: cleanFaqs ? Object.keys(cleanFaqs).length : cleanDesc ? 15 : 0,
      hasActiveCalendar: verified || Boolean(p.isClaimed),
      hasVerifiedIdentityAndPhone: verified || Boolean(p.isClaimed),
    });
    const islandCheck = evaluateIslandTerritory(province || p.municipality || '');
    const facets = p.facets ?? extractProviderFacets(p);

    return {
      id: p.id,
      name: displayName.replace(/otzarreta/gi, '').replace(/\s{2,}/g, ' ').trim(),
      ...(p.slug ? { slug: p.slug } : {}),
      ...(p.category ? { category: p.category } : {}),
      canonicalVertical: mappedVert.vertical,
      subsector: mappedVert.subsector,
      ...(province ? { province } : {}),
      ...(p.municipality ? { municipality: p.municipality } : {}),
      ...(cleanDesc ? { description: cleanDesc } : {}),
      ...(p.price !== undefined && p.price !== null ? { price: p.price } : {}),
      ...(p.priceLabel ? { priceLabel: p.priceLabel } : {}),
      ...(typeof p.basePrice === 'number' ? { basePrice: p.basePrice } : {}),
      ...(typeof p.rating === 'number' && typeof reviewCount === 'number' && reviewCount > 0 ? { rating: p.rating } : {}),
      ...(typeof reviewCount === 'number' && reviewCount > 0 ? { reviews: reviewCount } : {}),
      ...(p.img ? { img: p.img } : {}),
      ...(Array.isArray(p.gallery) ? { gallery: p.gallery.slice(0, 12) } : {}),
      ...(Array.isArray(p.imageUrls) ? { imageUrls: p.imageUrls.slice(0, 12) } : {}),
      isPreferred: Boolean(p.isPreferred),
      badge: safeBadge,
      ...(p.customUrl ? { customUrl: p.customUrl === '/otzarreta' ? '/ezkertza-berria' : p.customUrl } : {}),
      ...(p.address && !isFree ? { address: p.address } : {}),
      ...(typeof p.capacidadMaxPax === 'number' ? { capacidadMaxPax: p.capacidadMaxPax } : {}),
      ...(Array.isArray(p.services_list) ? { services_list: p.services_list.map((s) => sanitizeFreeTextContact(s, { allowWhitelistedLinks: !isFree })) } : {}),
      ...(cleanFaqs ? { faqs: cleanFaqs } : {}),
      completionPct: completion.completionPct,
      dailyConcurrentCapacity: p.dailyConcurrentCapacity ?? 1,
      cancellationPolicy: p.cancellationPolicy ?? 'MODERATE',
      publicGeo,
      facets,
      isIslandTerritory: islandCheck.isIslandTerritory,
      phone: null,
      has_real_phone: verified,
      verified,
      isClaimed: Boolean(p.isClaimed),
      claimTier: p.isClaimed ? (p.isPreferred ? 'SOVEREIGN_FOUNDER' : 'CLAIMED_PRO') : 'DIRECTORY_UNCLAIMED',
      ...(p.estadoHomologacion ? { estadoHomologacion: p.estadoHomologacion } : {}),
    };
  });
}

/**
 * Resolución SERVER-ONLY de teléfono real tras confirmar pago/desbloqueo de peaje
 * (`10,00 €`) o verificación de ficha. JAMÁS importar en componentes cliente.
 */
export async function lookupRawProviderPhone(slugOrId: string): Promise<string | null> {
  const cleanTarget = slugOrId.trim().toLowerCase();
  if (!cleanTarget) return null;

  if (cleanTarget === 'edwin-agudelo' || cleanTarget === 'prov-ear-sovereign-01') {
    return CENTRALITA_EAR_OS;
  }

  try {
    const profile = await prisma.providerProfile.findFirst({
      where: {
        OR: [{ slug: cleanTarget }, { id: slugOrId }],
      },
      select: { phone: true },
    });
    if (profile?.phone && profile.phone.replace(/\D/g, '').length >= 9) {
      return profile.phone.trim();
    }
  } catch {
    // Fallback to shadow table / edge JSON partitions
  }

  try {
    const shadow = await prisma.vendorShadowProfile.findFirst({
      where: {
        OR: [{ id: slugOrId }, { name: { contains: cleanTarget.replace(/-/g, ' '), mode: 'insensitive' } }],
      },
      select: { telephone: true },
    });
    if (shadow?.telephone && shadow.telephone.replace(/\D/g, '').length >= 9) {
      return shadow.telephone.trim();
    }
  } catch {
    // Continue to edge partitions
  }

  const partitionsDir = path.join(process.cwd(), 'public', 'data', 'providers');
  try {
    if (fs.existsSync(/*turbopackIgnore: true*/ partitionsDir)) {
      const files = fs.readdirSync(/*turbopackIgnore: true*/ partitionsDir).filter((f) => f.endsWith('.json'));
      for (const file of files) {
        const list = await loadParsedJsonList(file);
        const hit = list.find((item) => {
          const s = String(item.slug || '').toLowerCase();
          const id = String(item.id || '').toLowerCase();
          return s === cleanTarget || id === cleanTarget;
        });
        if (hit) {
          const raw = String(hit.phone || hit.telephone || '').trim();
          if (raw.replace(/\D/g, '').length >= 9) {
            return raw;
          }
        }
      }
    }
  } catch {
    // Fail-closed: returns null
  }

  return null;
}

export interface ProviderQualityCandidate {
  slug?: string | null;
  id?: string | number | null;
  name?: string | null;
  category?: string | null;
  province?: string | null;
  municipality?: string | null;
  address?: string | null;
  img?: string | null;
  gallery?: unknown;
  imageUrls?: unknown;
  basePrice?: number | null;
  price?: string | number | null;
  faqs?: unknown;
  services_list?: unknown;
  isClaimed?: boolean;
  verified?: boolean;
  isPreferred?: boolean;
  status?: string | null;
}

export function evaluateProviderQualityTier(
  provider: ProviderQualityCandidate,
): ListingQualityResult {
  const images: string[] = [];
  if (typeof provider.img === 'string' && provider.img.trim().length > 0) {
    images.push(provider.img.trim());
  }
  if (Array.isArray(provider.gallery)) {
    for (const entry of provider.gallery) {
      if (typeof entry === 'string' && entry.trim().length > 0) {
        images.push(entry.trim());
      }
    }
  }
  if (Array.isArray(provider.imageUrls)) {
    for (const entry of provider.imageUrls) {
      if (typeof entry === 'string' && entry.trim().length > 0) {
        images.push(entry.trim());
      }
    }
  }

  const faqsCount =
    provider.faqs && typeof provider.faqs === 'object'
      ? Array.isArray(provider.faqs)
        ? provider.faqs.length
        : Object.keys(provider.faqs as Record<string, unknown>).length
      : 0;
  const attributesCount = Array.isArray(provider.services_list) ? provider.services_list.length : 0;

  const hasStructuredRates =
    (typeof provider.basePrice === 'number' && Number.isFinite(provider.basePrice) && provider.basePrice > 0) ||
    Boolean(
      provider.price !== null &&
        provider.price !== undefined &&
        String(provider.price).trim().length > 0 &&
        !/consultar|personalizada/i.test(String(provider.price)),
    );

  return computeListingQualityTier({
    id: provider.id ?? undefined,
    slug: provider.slug ?? undefined,
    name: provider.name ?? null,
    category: provider.category ?? null,
    province: provider.province ?? null,
    municipality: provider.municipality ?? null,
    images,
    structuredRates: hasStructuredRates,
    faqsCount,
    attributesCount,
    calendarActive: Boolean(
      provider.isClaimed || provider.verified || provider.isPreferred || provider.status === 'ACTIVE',
    ),
    identityVerified: Boolean(provider.verified || provider.isClaimed || provider.isPreferred),
    locationVerified: Boolean(provider.province && (provider.municipality || provider.address)),
  });
}

let cachedTierASlugs: string[] | null = null;

export function loadAllTierAProviderSlugs(options?: { allowInternalThirdParty?: boolean }): string[] {
  // Bloque S7 · Fail-closed: do not emit third-party provider slugs to public sitemaps.
  if (options?.allowInternalThirdParty !== true) return [];
  if (cachedTierASlugs !== null) return cachedTierASlugs;
  const found = new Set<string>();
  try {
    const dir = path.join(/*turbopackIgnore: true*/ process.cwd(), 'public', 'data', 'providers');
    if (!fs.existsSync(/*turbopackIgnore: true*/ dir)) {
      cachedTierASlugs = [];
      return cachedTierASlugs;
    }
    const files = fs
      .readdirSync(/*turbopackIgnore: true*/ dir)
      .filter((name) => name.endsWith('.json') && !name.includes('manifest') && !name.includes('index'));
    for (const file of files) {
      const fullPath = path.join(/*turbopackIgnore: true*/ dir, file);
      const parsed = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ fullPath, 'utf8')) as unknown;
      const items = Array.isArray(parsed)
        ? parsed
        : typeof parsed === 'object' && parsed !== null && Array.isArray((parsed as { providers?: unknown[] }).providers)
          ? (parsed as { providers: unknown[] }).providers
          : typeof parsed === 'object' && parsed !== null && Array.isArray((parsed as { items?: unknown[] }).items)
            ? (parsed as { items: unknown[] }).items
            : [];
      for (const raw of items) {
        if (typeof raw !== 'object' || raw === null) continue;
        const p = raw as ProviderQualityCandidate;
        const slug = typeof p.slug === 'string' ? p.slug.trim() : '';
        if (!slug || slug.startsWith('prov-')) continue;
        if (
          isProviderBlacklisted({
            id: p.id ?? undefined,
            slug,
            name: p.name ?? undefined,
          })
        ) {
          continue;
        }
        if (evaluateProviderQualityTier(p).inSitemap) {
          found.add(slug);
        }
      }
    }
  } catch {
    return [];
  }
  cachedTierASlugs = [...found].sort();
  return cachedTierASlugs;
}

export function getTierAProviderSlugSet(): ReadonlySet<string> {
  return new Set(loadAllTierAProviderSlugs());
}

function normalizeStaticSlug(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

let cachedStaticProviderMap: Map<string, ProviderQualityCandidate> | null = null;

function getStaticProviderMap(): Map<string, ProviderQualityCandidate> {
  if (cachedStaticProviderMap !== null) return cachedStaticProviderMap;
  const map = new Map<string, ProviderQualityCandidate>();
  try {
    const dir = path.join(/*turbopackIgnore: true*/ process.cwd(), 'public', 'data', 'providers');
    if (fs.existsSync(/*turbopackIgnore: true*/ dir)) {
      const files = fs
        .readdirSync(/*turbopackIgnore: true*/ dir)
        .filter((name) => name.endsWith('.json') && !name.includes('manifest') && !name.includes('index'));
      for (const file of files) {
        const fullPath = path.join(/*turbopackIgnore: true*/ dir, file);
        const parsed = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ fullPath, 'utf8')) as unknown;
        const items = Array.isArray(parsed)
          ? parsed
          : typeof parsed === 'object' && parsed !== null && Array.isArray((parsed as { providers?: unknown[] }).providers)
            ? (parsed as { providers: unknown[] }).providers
            : typeof parsed === 'object' && parsed !== null && Array.isArray((parsed as { items?: unknown[] }).items)
              ? (parsed as { items: unknown[] }).items
              : [];
        for (const raw of items) {
          if (typeof raw !== 'object' || raw === null) continue;
          const p = raw as ProviderQualityCandidate;
          if (typeof p.slug === 'string' && p.slug.trim().length > 0) {
            const key = normalizeStaticSlug(p.slug);
            if (key && !map.has(key)) map.set(key, p);
          }
          if (typeof p.id === 'string' || typeof p.id === 'number') {
            const idKey = String(p.id).trim().toLowerCase();
            if (idKey && !map.has(idKey)) map.set(idKey, p);
          }
        }
      }
    }
  } catch {
    // Fail-closed: returns empty map
  }
  cachedStaticProviderMap = map;
  return map;
}

export function findProviderBySlugStatic(
  rawSlug: string,
  options?: { allowInternalThirdParty?: boolean },
): { provider: ProviderItem; quality: ListingQualityResult } | null {
  // Bloque S7 · Fail-closed: no public resolution of third-party listings.
  if (options?.allowInternalThirdParty !== true) return null;
  const clean = rawSlug.trim();
  if (!clean) return null;
  const map = getStaticProviderMap();
  const key = normalizeStaticSlug(clean);
  const rawRecord = map.get(key) ?? map.get(clean.toLowerCase());
  if (!rawRecord) return null;
  if (
    isProviderBlacklisted({
      id: rawRecord.id ?? undefined,
      vendorId: (rawRecord as RawProviderRecord).vendorId,
      slug: rawRecord.slug ?? key,
      name: rawRecord.name ?? undefined,
    })
  ) {
    return null;
  }

  const quality = evaluateProviderQualityTier(rawRecord);
  const r = rawRecord as RawProviderRecord;
  const gallery: string[] = [];
  if (typeof r.img === 'string' && r.img.trim().length > 0) gallery.push(r.img.trim());
  if (Array.isArray(r.gallery)) {
    for (const img of r.gallery) {
      if (typeof img === 'string' && img.trim().length > 0) gallery.push(img.trim());
    }
  }
  if (Array.isArray(r.imageUrls)) {
    for (const img of r.imageUrls) {
      if (typeof img === 'string' && img.trim().length > 0) gallery.push(img.trim());
    }
  }
  const uniqueGallery = Array.from(new Set(gallery));

  const provider: ProviderItem = {
    id: r.id ?? key,
    slug: typeof r.slug === 'string' && r.slug.trim().length > 0 ? r.slug.trim() : key,
    name: typeof r.name === 'string' && r.name.trim().length > 0 ? r.name.trim() : key,
    category: typeof r.category === 'string' ? r.category : 'Servicios',
    province: typeof r.province === 'string' ? r.province : '',
    municipality: typeof r.municipality === 'string' ? r.municipality : '',
    description:
      typeof r.description === 'string' && r.description.trim().length > 0
        ? sanitizeFreeTextContact(r.description)
        : typeof r.description_full === 'string'
          ? sanitizeFreeTextContact(r.description_full)
          : '',
    price:
      typeof r.price === 'string' || typeof r.price === 'number'
        ? String(r.price)
        : typeof r.priceLabel === 'string'
          ? r.priceLabel
          : 'Consultar',
    img: uniqueGallery[0] ?? '',
    gallery: uniqueGallery,
    rating: typeof r.rating === 'number' ? r.rating : undefined,
    reviews: typeof r.reviews === 'number' ? r.reviews : typeof r.reviewsCount === 'number' ? r.reviewsCount : undefined,
    verified: Boolean(r.verified),
    isClaimed: Boolean(r.isClaimed),
    isPreferred: Boolean(r.isPreferred),
    phone: CENTRALITA_EAR_OS,
  };

  return { provider, quality };
}

export interface ProviderFichaSlugRow {
  readonly key: string;
  readonly slug: string | null;
  readonly name: string;
  readonly category: string | null;
  readonly province: string | null;
  readonly municipality: string | null;
  readonly phone: string | null;
  readonly primaryImageUrl?: string | null;
  readonly priceEur: number | null;
  readonly rating: number | null;
  readonly verified: boolean;
  readonly completeness: number;
}

const STOCK_IMAGE_HOST_RE = /unsplash\.com|pexels\.com/i;

function isValidRealProviderImageUrl(url: string | null | undefined): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 1024) return false;
  if (!(trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('/'))) {
    return false;
  }
  return !STOCK_IMAGE_HOST_RE.test(trimmed);
}

/**
 * Proyecta una fila `ProviderFicha` de PostgreSQL a `ProviderItem` público bajo Contact-Gate:
 * - Jamás expone el teléfono directo real (`phone: null` hasta verificación/reclamación).
 * - Calcula el tier de calidad real respetando `completeness` persistida cuando hay foto real válida.
 */
export function mapProviderFichaToPublicResult(
  ficha: ProviderFichaSlugRow,
): { provider: ProviderItem; quality: ListingQualityResult } {
  const safeSlug = ficha.slug?.trim() || normalizeStaticSlug(ficha.name) || ficha.key;
  const validImg = isValidRealProviderImageUrl(ficha.primaryImageUrl)
    ? ficha.primaryImageUrl.trim()
    : '';

  const raw: ProviderItem = {
    id: ficha.key,
    slug: safeSlug,
    name: ficha.name,
    category: ficha.category?.trim() || 'Servicios',
    province: ficha.province?.trim() || '',
    municipality: ficha.municipality?.trim() || '',
    description: '',
    price: typeof ficha.priceEur === 'number' && ficha.priceEur > 0 ? `${ficha.priceEur} €` : 'Consultar',
    img: validImg,
    gallery: validImg ? [validImg] : [],
    rating: typeof ficha.rating === 'number' ? ficha.rating : undefined,
    reviews: undefined,
    verified: ficha.verified,
    isClaimed: ficha.verified,
    isPreferred: false,
    status: ficha.verified ? 'ACTIVE_VERIFIED' : 'GHOST_UNCLAIMED',
    // Contact-Gate estricto: jamás exponer el teléfono directo en fichas de BD no reclamadas.
    phone: null,
  };

  const [sanitized] = sanitizePublicDirectoryProviders([raw]);
  const provider: ProviderItem = {
    ...(sanitized ?? raw),
    phone: null,
  };
  const baseQuality = evaluateProviderQualityTier(provider);
  const hasMinIdentity = Boolean(
    provider.name?.trim() && provider.category?.trim() && provider.province?.trim(),
  );

  let quality: ListingQualityResult = baseQuality;
  if (validImg && hasMinIdentity && ficha.completeness >= 70) {
    const effectiveScore = Math.max(baseQuality.score, Math.min(100, Math.round(ficha.completeness)));
    quality = {
      ...baseQuality,
      score: effectiveScore,
      tier: 'A',
      indexable: true,
      inSitemap: true,
      inMatchmaker: true,
      validPhotoCount: Math.max(baseQuality.validPhotoCount, 1),
      reasons: baseQuality.reasons.filter((r) => r !== 'MISSING_VALID_IMAGE'),
    };
  } else if (hasMinIdentity && ficha.completeness >= 40 && baseQuality.tier === 'C') {
    quality = {
      ...baseQuality,
      score: Math.max(baseQuality.score, Math.min(69, Math.round(ficha.completeness))),
      tier: 'B',
      indexable: false,
      inSitemap: false,
      inMatchmaker: false,
    };
  }

  return { provider, quality };
}

/**
 * Lookup exacto en PostgreSQL (`ProviderFicha`) por `slug` (fallback tras caché estático JSON).
 * Siempre sanitiza bajo Contact-Gate y devuelve `null` si no existe o la BD no está accesible.
 */
export async function findProviderBySlugServer(
  rawSlug: string,
  options?: { allowInternalThirdParty?: boolean },
): Promise<{ provider: ProviderItem; quality: ListingQualityResult } | null> {
  // Bloque S7 · Fail-closed: no public resolution of third-party DB rows.
  if (options?.allowInternalThirdParty !== true) return null;
  const clean = rawSlug.trim();
  if (!clean) return null;
  try {
    const row = await prisma.providerFicha.findFirst({
      where: {
        OR: [
          { slug: { equals: clean, mode: 'insensitive' } },
          { key: clean },
        ],
      },
      select: {
        key: true,
        slug: true,
        name: true,
        category: true,
        province: true,
        municipality: true,
        phone: true,
        primaryImageUrl: true,
        priceEur: true,
        rating: true,
        verified: true,
        completeness: true,
      },
    });
    if (!row) return null;
    if (
      isProviderBlacklisted({
        id: row.key,
        slug: row.slug ?? clean,
        name: row.name,
      })
    ) {
      return null;
    }
    return mapProviderFichaToPublicResult(row);
  } catch {
    return null;
  }
}

/**
 * Carga slugs Tier A indexables desde PostgreSQL (`ProviderFicha`) para el sitemap dinámico.
 * Fail-soft (`[]`) en entornos/builds sin acceso a BD.
 */
export async function loadDbTierAProviderSlugs(
  limit = 49000,
  options?: { allowInternalThirdParty?: boolean },
): Promise<string[]> {
  // Bloque S7 · Fail-closed: do not emit third-party DB slugs to public sitemaps.
  if (options?.allowInternalThirdParty !== true) return [];
  try {
    const rows = await prisma.providerFicha.findMany({
      where: {
        primaryImageUrl: { not: null },
        completeness: { gte: 70 },
        slug: { not: null },
      },
      select: {
        slug: true,
        name: true,
        category: true,
        province: true,
        primaryImageUrl: true,
      },
      orderBy: [{ completeness: 'desc' }, { key: 'asc' }],
      take: limit,
    });
    const unique = new Set<string>();
    for (const row of rows) {
      const slug = typeof row.slug === 'string' ? row.slug.trim() : '';
      if (!slug || slug.startsWith('prov-')) continue;
      if (!row.name?.trim() || !row.category?.trim() || !row.province?.trim()) continue;
      if (!isValidRealProviderImageUrl(row.primaryImageUrl)) continue;
      if (isProviderBlacklisted({ slug, name: row.name })) continue;
      unique.add(slug);
    }
    return [...unique];
  } catch {
    return [];
  }
}
