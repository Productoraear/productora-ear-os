import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { prisma } from '../src/lib/prisma';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * CRUCE DE TELÉFONOS · MÚSICA (SOLO LECTURA EN BD)
 * ════════════════════════════════════════════════════════════════════════════
 * Consulta `ProviderProfileField` (SELECT) y reordena/promociona a TIER_1 la
 * cola de captación. NO modifica PostgreSQL; reescribe el CSV de `reports/`.
 *
 * Guard de escritura:
 *   sin `--apply`  → DRY-RUN: calcula el cruce y NO toca el CSV (0 escrituras).
 *   con `--apply`  → reescribe `reports/COLA_CAPTACION_MUSICA_PRIORIZADA.csv`.
 *
 * Uso:
 *   npx tsx scripts/crosscheck_musica_phones_pg.ts           # plan
 *   npx tsx scripts/crosscheck_musica_phones_pg.ts --apply   # escribe CSV
 *
 * Exit codes: 0 = OK · 1 = error · 2 = argumento inválido.
 * ════════════════════════════════════════════════════════════════════════════
 */

const EXIT_OK = 0;
const EXIT_FAIL = 1;
const EXIT_USAGE = 2;

const USAGE = [
  'crosscheck_musica_phones_pg.ts — cruza teléfonos reales y prioriza TIER_1',
  '',
  '  (sin flags)   DRY-RUN: calcula el cruce sin escribir el CSV',
  '  --apply       reescribe reports/COLA_CAPTACION_MUSICA_PRIORIZADA.csv',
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
      console.error(`MUSICA_CROSSCHECK_ARGS_ERROR argumento_no_reconocido=${token}`);
      console.error(USAGE);
      process.exit(EXIT_USAGE);
    }
  }
  return apply;
}

const ROOT = process.cwd();
const CSV_PATH = path.join(ROOT, 'reports', 'COLA_CAPTACION_MUSICA_PRIORIZADA.csv');
const CENTRALITA_DIGITS = '693693048';
const PLACEHOLDER_DIGITS = new Set(['000000000', '111111111', '123456789', '999999999', '600000000']);

function isRealPhone(raw: string | null | undefined): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 9) return false;
  if (digits.includes(CENTRALITA_DIGITS)) return false;
  const last9 = digits.slice(-9);
  if (PLACEHOLDER_DIGITS.has(last9)) return false;
  if (/^(\d)\1{8}$/.test(last9)) return false;
  return true;
}

function parseCsvLine(line: string): string[] {
  const cols: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cols.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur);
  return cols;
}

function csvEscape(v: string): string {
  if (/[",\r\n]/.test(v)) return `"${v.replace(/"/g, '""')}"`;
  return v;
}

async function main() {
  const apply = parseApply(process.argv.slice(2));
  console.log(`MUSICA_CROSSCHECK_MODE=${apply ? 'APPLY' : 'DRY_RUN'}`);

  const lines = fs.readFileSync(CSV_PATH, 'utf8').split(/\r?\n/).filter(Boolean);
  const header = parseCsvLine(lines[0]);
  const idx = (name: string) => header.indexOf(name);

  const rows = lines.slice(1).map((line) => {
    const cols = parseCsvLine(line);
    return {
      tier: cols[idx('tier')] ?? '',
      slug: cols[idx('slug')] ?? '',
      name: cols[idx('name')] ?? '',
      province: cols[idx('province')] ?? '',
      municipality: cols[idx('municipality')] ?? '',
      basePrice: cols[idx('basePrice')] ?? '',
      has_real_phone: cols[idx('has_real_phone')] ?? 'false',
      url_reclamar_perfil: cols[idx('url_reclamar_perfil')] ?? '',
      guion_objetivo: cols[idx('guion_objetivo')] ?? '',
    };
  });

  const slugs = rows.map((r) => r.slug).filter(Boolean);

  // Consulta de solo lectura en PostgreSQL (ProviderProfileField)
  const fields = await prisma.providerProfileField.findMany({
    where: {
      providerSlug: { in: slugs },
      OR: [
        { fieldKey: { contains: 'phone', mode: 'insensitive' } },
        { fieldKey: { contains: 'telefono', mode: 'insensitive' } },
        { fieldKey: { contains: 'whatsapp', mode: 'insensitive' } },
        { fieldKey: { contains: 'movil', mode: 'insensitive' } },
        { fieldKey: { startsWith: 'cont.', mode: 'insensitive' } },
      ],
    },
    select: { providerSlug: true, fieldKey: true, valueText: true },
  });

  const realPhoneSlugs = new Set<string>();
  for (const f of fields) {
    if (/(phone|telefono|whatsapp|movil)/i.test(f.fieldKey) && isRealPhone(f.valueText)) {
      realPhoneSlugs.add(f.providerSlug);
    }
  }

  let promoted = 0;
  for (const r of rows) {
    if (realPhoneSlugs.has(r.slug)) {
      const wasTier1 = r.tier === 'TIER_1_LLAMADA_DIRECTA';
      if (!wasTier1) {
        promoted++;
        r.tier = 'TIER_1_LLAMADA_DIRECTA';
      }
      r.has_real_phone = 'true';
    }
  }

  const tier1 = rows.filter((r) => r.tier === 'TIER_1_LLAMADA_DIRECTA');
  const tier2 = rows.filter((r) => r.tier !== 'TIER_1_LLAMADA_DIRECTA');

  const reordered = promoted > 0;

  if (!apply) {
    // ESCALÓN 2 (memoria): el plan refleja el reordenamiento real.
    if (reordered) rows.splice(0, rows.length, ...tier1, ...tier2);
    console.log(
      `MUSICA_CROSSCHECK_DRY_RUN_OK slugsChecked=${slugs.length} pgRowsMatched=${fields.length} realPhoneInPg=${realPhoneSlugs.size} promotedToTier1=${promoted} TIER_1=${tier1.length} TIER_2=${tier2.length} escrituras=0 (añada --apply)`,
    );
    return;
  }

  if (reordered) {
    const ordered = [...tier1, ...tier2];
    const outLines = [
      header.join(','),
      ...ordered.map((r) =>
        [
          r.tier,
          r.slug,
          r.name,
          r.province,
          r.municipality,
          r.basePrice,
          r.has_real_phone,
          r.url_reclamar_perfil,
          r.guion_objetivo,
        ]
          .map(csvEscape)
          .join(','),
      ),
    ];
    fs.writeFileSync(CSV_PATH, outLines.join('\n') + '\n', 'utf8');
  } else {
    console.log('MUSICA_CROSSCHECK_NO_REORDER escrituras=0');
  }

  console.log(
    `PG_PHONE_CROSSCHECK slugsChecked=${slugs.length} pgRowsMatched=${fields.length} realPhoneInPg=${realPhoneSlugs.size} promotedToTier1=${promoted} TIER_1=${tier1.length} TIER_2=${tier2.length}`,
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
