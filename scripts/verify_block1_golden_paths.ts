import {
  parseProviderEnrichedJsonb,
  parseProviderRecordInput,
} from '../src/lib/providers/provider-record-schema';
import { computeListingQualityTier } from '../src/lib/providers/listing-quality-tier';
import {
  buildCanonicalMetadata,
  normalizeCanonicalUrl,
  normalizeSeoDescription,
  normalizeSeoTitle,
} from '../src/lib/seo/metadata-builder';
import { buildBreadcrumbJsonLd, serializeJsonLd } from '../src/lib/seo/jsonld-builder';

let passed = 0;
let failed = 0;

function assert(condition: boolean, label: string, detail?: string): void {
  if (condition) {
    passed++;
    console.log(`  [PASS] ${label}`);
  } else {
    failed++;
    console.error(`  [FAIL] ${label}${detail ? ` :: ${detail}` : ''}`);
  }
}

console.log('── RFC-004 BLOQUE 1 · GOLDEN PATHS VERIFICATION ──');

// 1. Zod strict schema-on-read
const validEnriched = parseProviderEnrichedJsonb({
  schemaVersion: 1,
  structuredRates: true,
  priceRange: { minCents: 35000, maxCents: 120000, currency: 'EUR' },
  faqs: [{ question: '¿Incluye sonido?', answer: 'Sí.' }],
  keyAttributes: ['Exterior', 'Parking'],
  calendarActive: true,
  identityVerified: true,
  locationVerified: true,
});
assert(validEnriched.ok === true, 'Zod: enriched JSONB v1 válido aceptado');

const wrongVersion = parseProviderEnrichedJsonb({ schemaVersion: 2 });
assert(wrongVersion.ok === false && wrongVersion.errorCode === 'INVALID_PROVIDER_SCHEMA', 'Zod: schemaVersion != 1 rechazado');

const extraKey = parseProviderEnrichedJsonb({ schemaVersion: 1, unexpectedField: 'hack' });
assert(extraKey.ok === false, 'Zod: campo intruso rechazado por .strict()');

const invertedPrice = parseProviderRecordInput({
  name: 'Finca Test',
  category: 'Finca',
  province: 'Madrid',
  priceRange: { minCents: 90000, maxCents: 35000, currency: 'EUR' },
});
assert(invertedPrice.ok === false, 'Zod: maxCents < minCents rechazado');

const floatCents = parseProviderRecordInput({
  name: 'Finca Float',
  priceRange: { minCents: 350.5, currency: 'EUR' },
});
assert(floatCents.ok === false, 'Zod: céntimos no enteros rechazados');

// 2. Listing Quality Tier boundaries (39/40/69/70/100)
const tier100 = computeListingQualityTier({
  name: 'Finca Real',
  category: 'Fincas',
  province: 'Madrid',
  images: ['/1.webp', '/2.webp', '/3.webp', '/4.webp', '/5.webp', '/6.webp'],
  structuredRates: true,
  faqsCount: 10,
  attributesCount: 5,
  calendarActive: true,
  identityVerified: true,
  locationVerified: true,
});
assert(tier100.score === 100 && tier100.tier === 'A', 'Tier: score=100 => A', `got ${tier100.score}/${tier100.tier}`);
assert(tier100.indexable && tier100.inSitemap && tier100.inMatchmaker, 'Tier A: indexable, inSitemap, inMatchmaker = true');

const tier70 = computeListingQualityTier({
  name: 'DJ Alfa',
  category: 'DJ',
  province: 'Barcelona',
  images: ['/a.webp'], // 10
  structuredRates: true, // 25
  faqsCount: 15, // 20
  calendarActive: true, // 15
  identityVerified: false, // 0
  locationVerified: false,
});
assert(tier70.score === 70 && tier70.tier === 'A', 'Tier: frontera exacta score=70 con 1 foto => A', `got ${tier70.score}/${tier70.tier}`);

const tier75NoPhoto = computeListingQualityTier({
  name: 'Sin Foto Pro',
  category: 'Fincas',
  province: 'Toledo',
  images: [], // 0
  structuredRates: true, // 25
  faqsCount: 15, // 20
  calendarActive: true, // 15
  identityVerified: true, // 15
  locationVerified: true,
});
assert(tier75NoPhoto.score === 75 && tier75NoPhoto.tier === 'B', 'Tier: score=75 sin foto válida => degradado a B', `got ${tier75NoPhoto.score}/${tier75NoPhoto.tier}`);
assert(!tier75NoPhoto.indexable && !tier75NoPhoto.inSitemap && !tier75NoPhoto.inMatchmaker, 'Tier B: indexable/inSitemap/inMatchmaker = false');
assert(tier75NoPhoto.reasons.includes('DEMOTED_NO_VALID_IMAGE'), 'Tier B: incluye razón DEMOTED_NO_VALID_IMAGE');

const tier60 = computeListingQualityTier({
  name: 'Mariachi Sol',
  category: 'Mariachis',
  province: 'Sevilla',
  images: ['/a.webp'], // 10
  structuredRates: true, // 25
  faqsCount: 5, // 10
  calendarActive: true, // 15
});
assert(tier60.score === 60 && tier60.tier === 'B', 'Tier: score=60 (entre 40 y 69) => B', `got ${tier60.score}/${tier60.tier}`);

const tier40 = computeListingQualityTier({
  name: 'Banda Norte',
  category: 'Música',
  province: 'Bilbao',
  images: [], // 0
  structuredRates: true, // 25
  calendarActive: true, // 15
});
assert(tier40.score === 40 && tier40.tier === 'B', 'Tier: frontera exacta score=40 => B', `got ${tier40.score}/${tier40.tier}`);

const tier35 = computeListingQualityTier({
  name: 'Ficha Escueta',
  category: 'Música',
  province: 'Valencia',
  images: ['/1.webp'], // 10
  structuredRates: true, // 25
});
assert(tier35.score === 35 && tier35.tier === 'C', 'Tier: score=35 (< 40) => C', `got ${tier35.score}/${tier35.tier}`);

const tierMissingProvince = computeListingQualityTier({
  name: 'Finca Sin Provincia',
  category: 'Fincas',
  province: '   ',
  images: ['/1.webp', '/2.webp', '/3.webp', '/4.webp', '/5.webp', '/6.webp'],
  structuredRates: true,
  faqsCount: 20,
  calendarActive: true,
  identityVerified: true,
  locationVerified: true,
});
assert(tierMissingProvince.tier === 'C', 'Tier: provincia en blanco => C incluso con fotos y tarifas');

// 3. Metadata Builder
assert(normalizeCanonicalUrl('http://productoraear.com//bodas/madrid/?utm=1#top') === 'https://www.productoraear.com/bodas/madrid', 'Canonical: fuerza https://www, quita doble barra, query, hash y trailing slash');
assert(normalizeCanonicalUrl('/') === 'https://www.productoraear.com/', 'Canonical: conserva `/` en raíz');

const shortTitle = normalizeSeoTitle('Bodas');
assert(shortTitle.length >= 50 && shortTitle.length <= 60 && shortTitle.includes('EAR'), 'Title corto normalizado a [50,60] con EAR', `${shortTitle.length}: "${shortTitle}"`);

const longTitle = normalizeSeoTitle('Producción Integral de Música en Directo, Sonido Profesional y Fincas para Bodas en Madrid');
assert(longTitle.length >= 50 && longTitle.length <= 60 && longTitle.includes('EAR'), 'Title largo normalizado a [50,60] con EAR', `${longTitle.length}: "${longTitle}"`);

const shortDesc = normalizeSeoDescription('Música en directo para bodas.');
assert(shortDesc.length >= 140 && shortDesc.length <= 160, 'Description corta normalizada a [140,160]', `${shortDesc.length}: "${shortDesc}"`);

const longDesc = normalizeSeoDescription('Organiza tu evento con Productora EAR: '.repeat(8));
assert(longDesc.length >= 140 && longDesc.length <= 160, 'Description larga normalizada a [140,160]', `${longDesc.length}: "${longDesc}"`);

const builtMeta = buildCanonicalMetadata({
  path: '/proveedores/test-ficha/',
  title: 'Finca Test en Madrid',
  description: 'Espacio para celebraciones en Madrid con reserva protegida.',
  robots: { index: false, follow: true },
});
assert(
  typeof builtMeta.robots === 'object' && builtMeta.robots !== null && 'index' in builtMeta.robots && builtMeta.robots.index === false && builtMeta.robots.follow === true,
  'Metadata: respeta robots noindex, follow para Tier B',
);

// 4. JSON-LD Builder
const serialized = serializeJsonLd({
  '@context': 'https://schema.org',
  '@type': 'LocalBusiness',
  name: 'Test </script><script>alert(1)</script>',
  aggregateRating: undefined,
  priceRange: null,
});
assert(!serialized.includes('</script>'), 'JSON-LD: escapa `<` a \\u003c (anti-XSS)');
assert(!serialized.includes('aggregateRating') && !serialized.includes('priceRange'), 'JSON-LD: omite propiedades null/undefined');

const bc = buildBreadcrumbJsonLd([
  { name: 'Inicio', url: 'https://www.productoraear.com/' },
  { name: 'Bodas', url: 'https://www.productoraear.com/bodas' },
]);
assert(bc['@type'] === 'BreadcrumbList', 'JSON-LD: BreadcrumbList generado correctamente');

console.log(`\n═══════════════════════════════════════════════════════════`);
console.log(` GOLDEN PATHS PASS : ${passed}`);
console.log(` GOLDEN PATHS FAIL : ${failed}`);
console.log(`═══════════════════════════════════════════════════════════`);

if (failed > 0) {
  process.exit(1);
}
