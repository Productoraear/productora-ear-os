import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { prisma } from '../src/lib/prisma';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * COLA DE CALL CENTER · TELÉFONOS REALES (SOLO LECTURA EN BD)
 * ════════════════════════════════════════════════════════════════════════════
 * Cruza el Data Lake con `ProviderProfileField` (SELECT) y escribe un CSV en
 * `reports/`. NO modifica PostgreSQL.
 *
 * Guard de escritura:
 *   sin `--apply`  → DRY-RUN: calcula el plan y NO toca el CSV (0 escrituras).
 *   con `--apply`  → escribe `reports/COLA_CALL_CENTER_TELEFONOS_REALES.csv`.
 *
 * Uso:
 *   npx tsx scripts/build_call_center_real_phones.ts           # plan
 *   npx tsx scripts/build_call_center_real_phones.ts --apply   # escribe CSV
 *
 * Exit codes: 0 = OK · 1 = error · 2 = argumento inválido.
 * ════════════════════════════════════════════════════════════════════════════
 */

const EXIT_OK = 0;
const EXIT_FAIL = 1;
const EXIT_USAGE = 2;

const USAGE = [
  'build_call_center_real_phones.ts — exporta la cola con teléfonos reales',
  '',
  '  (sin flags)   DRY-RUN: calcula el plan sin escribir el CSV',
  '  --apply       escribe reports/COLA_CALL_CENTER_TELEFONOS_REALES.csv',
  '  --help        muestra esta ayuda',
  '',
  'Exit: 0 = OK · 1 = error · 2 = argumento inválido.',
].join('\n');

function parseApply(argv: readonly string[]): boolean {
  let apply = false;
  for (const raw of argv) {
    const token = typeof raw === 'string' ? raw.trim() : '';
    if (token === '') continue;
    if (token === '--apply') apply = true;
    else if (token === '--dry-run') apply = false;
    else if (token === '--help' || token === '-h') {
      console.log(USAGE);
      process.exit(EXIT_OK);
    } else {
      console.error(`CALL_CENTER_ARGS_ERROR argumento_no_reconocido=${token}`);
      console.error(USAGE);
      process.exit(EXIT_USAGE);
    }
  }
  return apply;
}

const ROOT = process.cwd();
const PROVIDERS_DIR = path.join(ROOT, 'public', 'data', 'providers');
const MANIFEST_PATH = path.join(PROVIDERS_DIR, 'manifest.json');
const REPORTS_DIR = path.join(ROOT, 'reports');
const INTRUDERS_JSON = path.join(REPORTS_DIR, 'TAXONOMY_INTRUDERS_REPORT.json');
const OLEADA1_JSONL = path.join(REPORTS_DIR, 'TARIFAS_2026_OLEADA1.jsonl');
const OUT_CSV = path.join(REPORTS_DIR, 'COLA_CALL_CENTER_TELEFONOS_REALES.csv');

const TARGET_CATEGORIES = ['finca', 'catering', 'musica', 'sonido'];
const CENTRALITA_DIGITS = '693693048';
const PLACEHOLDER_DIGITS = new Set(['000000000', '111111111', '123456789', '999999999', '600000000']);

function extractRealPhone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 9) return null;
  if (digits.includes(CENTRALITA_DIGITS)) return null;
  const last9 = digits.slice(-9);
  if (PLACEHOLDER_DIGITS.has(last9)) return null;
  if (/^(\d)\1{8}$/.test(last9)) return null;
  return trimmed;
}

function csvEscape(v: unknown): string {
  const s = String(v ?? '');
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

async function main() {
  const apply = parseApply(process.argv.slice(2));
  console.log(`CALL_CENTER_MODE=${apply ? 'APPLY' : 'DRY_RUN'}`);

  const intrudersData = fs.existsSync(INTRUDERS_JSON)
    ? JSON.parse(fs.readFileSync(INTRUDERS_JSON, 'utf8'))
    : { intruderSlugs: [] };
  const intruderSet = new Set<string>(intrudersData.intruderSlugs ?? []);

  // Cargar estados de tarifa de Oleada 1 si ya existe
  const tariffStatusBySlug = new Map<string, { status: string; priceMinEur: number | null; priceUnit: string | null }>();
  if (fs.existsSync(OLEADA1_JSONL)) {
    const lines = fs.readFileSync(OLEADA1_JSONL, 'utf8').split(/\r?\n/).filter(Boolean);
    for (const l of lines) {
      try {
        const obj = JSON.parse(l);
        tariffStatusBySlug.set(obj.slug, {
          status: obj.status,
          priceMinEur: obj.priceMinEur ?? null,
          priceUnit: obj.priceUnit ?? null,
        });
      } catch {
        // ignore malformed line
      }
    }
  }

  // 1) Indexar proveedores de Data Lake en las 4 categorías
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const bySlug = new Map<
    string,
    {
      slug: string;
      category: string;
      name: string;
      province: string;
      municipality: string;
      phone: string | null;
      phoneSource: string;
      web: string;
    }
  >();

  for (const cat of TARGET_CATEGORIES) {
    for (const chunkName of manifest[cat]?.chunks ?? []) {
      const chunkPath = path.join(PROVIDERS_DIR, chunkName);
      if (!fs.existsSync(chunkPath)) continue;
      const raw = JSON.parse(fs.readFileSync(chunkPath, 'utf8'));
      const list = Array.isArray(raw) ? raw : raw.providers ?? raw.items ?? [];
      for (const rec of list) {
        const slug = String(rec.slug ?? rec.id ?? '');
        if (!slug || intruderSet.has(slug)) continue;
        if (/edwin|agudelo|e78903|otzarreta|ezkertza/i.test(slug)) continue;
        const candidates = [rec.phone, rec.telefono, rec.whatsapp, rec.contact?.phone, rec.contact?.whatsapp];
        let realPhone: string | null = null;
        for (const c of candidates) {
          realPhone = extractRealPhone(c);
          if (realPhone) break;
        }
        bySlug.set(slug, {
          slug,
          category: cat,
          name: String(rec.name ?? rec.title ?? slug),
          province: String(rec.province ?? rec.provincia ?? ''),
          municipality: String(rec.municipality ?? rec.municipio ?? rec.city ?? ''),
          phone: realPhone,
          phoneSource: realPhone ? 'DATALAKE' : '',
          web: String(rec.website ?? rec.web ?? rec.url ?? ''),
        });
      }
    }
  }

  // 2) Cruzar contra PostgreSQL ProviderProfileField (solo lectura) para recuperar teléfonos adicionales
  const allSlugs = [...bySlug.keys()];
  const pgFields = await prisma.providerProfileField.findMany({
    where: {
      providerSlug: { in: allSlugs },
      OR: [
        { fieldKey: { contains: 'phone', mode: 'insensitive' } },
        { fieldKey: { contains: 'telefono', mode: 'insensitive' } },
        { fieldKey: { contains: 'whatsapp', mode: 'insensitive' } },
        { fieldKey: { contains: 'movil', mode: 'insensitive' } },
      ],
    },
    select: { providerSlug: true, valueText: true },
  });

  for (const f of pgFields) {
    const entry = bySlug.get(f.providerSlug);
    if (!entry || entry.phone) continue;
    const real = extractRealPhone(f.valueText);
    if (real) {
      entry.phone = real;
      entry.phoneSource = 'POSTGRES';
    }
  }

  // Filtrar solo los que tienen teléfono propio real
  const withRealPhone = [...bySlug.values()].filter((e) => Boolean(e.phone));
  const countsByCat: Record<string, { total: number; conTarifa: number; pendiente: number }> = {};

  const rows = withRealPhone.map((e) => {
    const t = tariffStatusBySlug.get(e.slug);
    const hasLiveTariff =
      t?.status === 'VERIFICADO_2025_2026' || t?.status === 'TARIFA_WEB_VIVA_SIN_FECHA';
    const estadoTarifa = hasLiveTariff ? t!.status : 'PENDIENTE_CONFIRMAR_TARIFA_2026';

    if (!countsByCat[e.category]) countsByCat[e.category] = { total: 0, conTarifa: 0, pendiente: 0 };
    countsByCat[e.category].total += 1;
    if (hasLiveTariff) countsByCat[e.category].conTarifa += 1;
    else countsByCat[e.category].pendiente += 1;

    return {
      category: e.category,
      slug: e.slug,
      name: e.name,
      province: e.province,
      municipality: e.municipality,
      phone: e.phone!,
      phone_source: e.phoneSource,
      web: e.web,
      estado_tarifa: estadoTarifa,
      tarifa_detectada_eur: t?.priceMinEur ?? '',
      unidad: t?.priceUnit ?? '',
      url_reclamar_perfil: `/reclamar-perfil?slug=${encodeURIComponent(e.slug)}`,
    };
  });

  const header = [
    'category',
    'slug',
    'name',
    'province',
    'municipality',
    'phone',
    'phone_source',
    'web',
    'estado_tarifa',
    'tarifa_detectada_eur',
    'unidad',
    'url_reclamar_perfil',
  ];
  const outLines = [
    header.join(','),
    ...rows.map((r) => header.map((k) => csvEscape((r as Record<string, unknown>)[k])).join(',')),
  ];

  fs.mkdirSync(REPORTS_DIR, { recursive: true });
  if (!apply) {
    console.log(
      `CALL_CENTER_DRY_RUN_OK rows=${rows.length} byCategory=${JSON.stringify(countsByCat)} escrituras=0 (añada --apply para generar el CSV)`,
    );
    return;
  }
  fs.writeFileSync(OUT_CSV, outLines.join('\n') + '\n', 'utf8');
  console.log(`CALL_CENTER_REAL_PHONES total=${rows.length} byCategory=${JSON.stringify(countsByCat)}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
