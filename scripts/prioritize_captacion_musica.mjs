#!/usr/bin/env node
/**
 * BLOQUE B — DEPURACIÓN Y PRIORIZACIÓN DE COLA DE CAPTACIÓN MÚSICA
 * Cruza reports/COLA_CAPTACION_MUSICA.csv contra:
 *   - reports/TAXONOMY_INTRUDERS_REPORT.json (excluye intrusos)
 *   - public/data/providers/musica*.json (verifica teléfono real, excluyendo centralita +34 693 693 048)
 * Genera:
 *   - reports/COLA_CAPTACION_MUSICA_PRIORIZADA.csv
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const REPORTS_DIR = path.join(ROOT, 'reports');
const PROVIDERS_DIR = path.join(ROOT, 'public', 'data', 'providers');
const MANIFEST_PATH = path.join(PROVIDERS_DIR, 'manifest.json');
const IN_CSV = path.join(REPORTS_DIR, 'COLA_CAPTACION_MUSICA.csv');
const INTRUDERS_JSON = path.join(REPORTS_DIR, 'TAXONOMY_INTRUDERS_REPORT.json');
const OUT_CSV = path.join(REPORTS_DIR, 'COLA_CAPTACION_MUSICA_PRIORIZADA.csv');

const CENTRALITA_DIGITS = '693693048';
const PLACEHOLDER_DIGITS = new Set(['000000000', '111111111', '123456789', '999999999', '600000000']);

function isRealPhone(raw) {
  if (typeof raw !== 'string') return false;
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 9) return false;
  if (digits.endsWith(CENTRALITA_DIGITS) || digits.includes(CENTRALITA_DIGITS)) return false;
  const last9 = digits.slice(-9);
  if (PLACEHOLDER_DIGITS.has(last9)) return false;
  if (/^(\d)\1{8}$/.test(last9)) return false;
  return true;
}

function parseCsvLine(line) {
  const cols = [];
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

function csvEscape(v) {
  const s = String(v ?? '');
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function main() {
  const intrudersData = fs.existsSync(INTRUDERS_JSON)
    ? JSON.parse(fs.readFileSync(INTRUDERS_JSON, 'utf8'))
    : { intruderSlugs: [] };
  const intruderSet = new Set(intrudersData.intruderSlugs ?? []);

  // Indexar teléfonos reales desde los chunks de musica del Data Lake
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const musicaChunks = manifest.musica?.chunks ?? [];
  const phoneBySlug = new Map();

  for (const chunkName of musicaChunks) {
    const chunkPath = path.join(PROVIDERS_DIR, chunkName);
    if (!fs.existsSync(chunkPath)) continue;
    const raw = JSON.parse(fs.readFileSync(chunkPath, 'utf8'));
    const list = Array.isArray(raw)
      ? raw
      : Array.isArray(raw.providers)
        ? raw.providers
        : Array.isArray(raw.items)
          ? raw.items
          : [];
    for (const rec of list) {
      const slug = String(rec.slug ?? rec.id ?? '');
      const candidates = [rec.phone, rec.telefono, rec.whatsapp, rec.contact?.phone, rec.contact?.whatsapp];
      const real = candidates.some((c) => isRealPhone(c));
      phoneBySlug.set(slug, real);
    }
  }

  const lines = fs.readFileSync(IN_CSV, 'utf8').split(/\r?\n/).filter(Boolean);
  const header = parseCsvLine(lines[0]);
  const idx = (name) => header.indexOf(name);

  const tier1 = [];
  const tier2 = [];
  let excludedIntruders = 0;

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const slug = cols[idx('slug')] ?? '';
    if (!slug || /edwin|agudelo|e78903/i.test(slug)) continue;
    if (intruderSet.has(slug)) {
      excludedIntruders += 1;
      continue;
    }

    const name = cols[idx('name')] ?? '';
    const province = cols[idx('province')] ?? '';
    const municipality = cols[idx('municipality')] ?? '';
    const basePrice = cols[idx('basePrice')] ?? '';
    const hasRealPhone = phoneBySlug.has(slug)
      ? phoneBySlug.get(slug)
      : cols[idx('has_real_phone')] === 'true';

    const row = {
      tier: hasRealPhone ? 'TIER_1_LLAMADA_DIRECTA' : 'TIER_2_ENRIQUECER_TELEFONO',
      slug,
      name,
      province,
      municipality,
      basePrice,
      has_real_phone: hasRealPhone ? 'true' : 'false',
      url_reclamar_perfil: `/reclamar-perfil?slug=${encodeURIComponent(slug)}`,
      guion_objetivo: 'Confirmar tarifa oficial 2026 y activar presencia web/leads',
    };

    if (hasRealPhone) tier1.push(row);
    else tier2.push(row);
  }

  const ordered = [...tier1, ...tier2];
  const outHeader = [
    'tier',
    'slug',
    'name',
    'province',
    'municipality',
    'basePrice',
    'has_real_phone',
    'url_reclamar_perfil',
    'guion_objetivo',
  ];
  const outLines = [
    outHeader.join(','),
    ...ordered.map((r) => outHeader.map((k) => csvEscape(r[k])).join(',')),
  ];

  fs.writeFileSync(OUT_CSV, outLines.join('\n') + '\n', 'utf8');
  console.log(
    `COLA_MUSICA_PRIORIZADA total=${ordered.length} TIER_1=${tier1.length} TIER_2=${tier2.length} excludedIntruders=${excludedIntruders}`,
  );
}

main();
