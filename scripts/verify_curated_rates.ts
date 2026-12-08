import fs from 'node:fs';
import path from 'node:path';

interface CuratedRateItem {
  slug: string;
  name: string;
  category: string;
  minCents: number;
  maxCents: number;
  unit: string;
  ivaIncluded: boolean | null;
  hasVerifiedPhone: boolean;
  coordinates: { lat: number | null; lng: number | null };
  attributes: {
    que_incluye: string[];
    que_no_incluye: string[];
    aforo_publico: number | null;
    hora_extra_cents: number | null;
    senal_pct: number | null;
  };
  provenanceSha256: string;
}

interface CuratedCatalog {
  total: number;
  countsByCategory: Record<string, number>;
  items: CuratedRateItem[];
}

const EXCLUDED_18 = [
  'artigot-catering-madrid',
  'ritmovil-audiovisuales-56800',
  'sedajazz-7865',
  'restaurante-albacora-92799',
  'restaurantes-albacete-madrid',
  'restaurante-el-plant-o-63256',
  'restaurante-el-faro-santa-pola-49972',
  'dja-n-20934',
  'detalles-en-madera-dj-43051',
  'cortijo-de-sarteneja-55259',
  'cruceros-torre-del-oro-13613',
  'margarita-se-llama-mi-amor-md',
  'masia-serra-09826',
  'salinas-de-chiclana-35309',
  'cortijo-la-zarza-39598',
  'resuntex-madrid',
  'mundo-sugar-98304',
  'eventos-madrid-10819',
];

const ROOT = process.cwd();
const CATALOG_PATH = path.join(ROOT, 'src', 'data', 'curated_marketplace_rates.json');
const AUDIT_PATH = path.join(ROOT, 'reports', 'CURATED_RATES_AUDIT.json');

function assert(cond: boolean, msg: string, failures: string[]): void {
  if (!cond) failures.push(msg);
}

function main(): void {
  const failures: string[] = [];
  assert(fs.existsSync(CATALOG_PATH), 'Falta src/data/curated_marketplace_rates.json', failures);
  assert(fs.existsSync(AUDIT_PATH), 'Falta reports/CURATED_RATES_AUDIT.json', failures);

  if (failures.length > 0) {
    console.error('FAIL:', failures);
    process.exit(1);
  }

  const rawCatalog = fs.readFileSync(CATALOG_PATH, 'utf8');
  const catalog = JSON.parse(rawCatalog) as CuratedCatalog;
  const audit = JSON.parse(fs.readFileSync(AUDIT_PATH, 'utf8')) as { sourcesRead: string[] };

  assert(Array.isArray(catalog.items) && catalog.items.length > 0, 'Catálogo vacío', failures);

  // 1) 0 falsos positivos de la lista de 18
  const slugSet = new Set(catalog.items.map((i) => i.slug));
  const leakedFalsePositives = EXCLUDED_18.filter((s) => slugSet.has(s));
  assert(
    leakedFalsePositives.length === 0,
    `Falsos positivos presentes: ${leakedFalsePositives.join(', ')}`,
    failures,
  );

  // 2) 0 fugas de bodas.net / bodasnet
  assert(!/bodas\.?net|bodasnet/i.test(rawCatalog), 'Fuga detectada de bodas.net/bodasnet', failures);

  // 3) 0 teléfonos en claro y 0 centralita 693693048
  assert(!/693\s*693\s*048|693693048/.test(rawCatalog), 'Fuga detectada de centralita 693693048', failures);
  const rawPhoneKeyLeak = catalog.items.some((item) => {
    const rec = item as unknown as Record<string, unknown>;
    return 'phone' in rec || 'telephone' in rec || 'whatsapp' in rec || 'email' in rec;
  });
  assert(!rawPhoneKeyLeak, 'Campo PII en claro (phone/telephone/whatsapp/email) detectado', failures);

  // 4) Precios en céntimos enteros > 0 y sha256 hex64 válido
  const validUnits = new Set(['EVENTO', 'PAX', 'PACK']);
  const hex64 = /^[0-9a-f]{64}$/;
  const invalidPricing = catalog.items.filter(
    (item) =>
      !Number.isInteger(item.minCents) ||
      item.minCents <= 0 ||
      !Number.isInteger(item.maxCents) ||
      item.maxCents < item.minCents ||
      !validUnits.has(item.unit) ||
      !hex64.test(item.provenanceSha256),
  );
  assert(
    invalidPricing.length === 0,
    `Registros con céntimos/unidad/sha256 inválidos: ${invalidPricing.length}`,
    failures,
  );

  // 5) complejo-la-ciguena-madrid reclasificado a finca PAX 5000 cents
  const ciguena = catalog.items.find((i) => i.slug === 'complejo-la-ciguena-madrid');
  assert(
    Boolean(ciguena && ciguena.category === 'finca' && ciguena.unit === 'PAX' && ciguena.minCents === 5000),
    `Reclasificación inválida de complejo-la-ciguena-madrid: ${JSON.stringify(ciguena)}`,
    failures,
  );

  if (failures.length > 0) {
    console.error('VERIFY_CURATED_RATES_FAIL:', failures);
    process.exit(1);
  }

  console.log(`VERIFY_CURATED_RATES=PASS total=${catalog.items.length}`);
  console.log(`COUNTS_BY_CATEGORY=${JSON.stringify(catalog.countsByCategory)}`);
  console.log(`SOURCES_READ=${JSON.stringify(audit.sourcesRead)}`);
}

main();
