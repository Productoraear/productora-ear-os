#!/usr/bin/env node
/**
 * BLOQUE A.3 — DETECTOR DE INTRUSOS TAXONÓMICOS EN DATA LAKE (SOLO LECTURA)
 * Escanea particiones de public/data/providers/ (finca, musica, catering y resto)
 * y genera:
 *   - reports/TAXONOMY_INTRUDERS_REPORT.json
 *   - reports/TAXONOMY_INTRUDERS_REPORT.md
 * No modifica manifest.json ni los chunks del Data Lake.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const PROVIDERS_DIR = path.join(ROOT, 'public', 'data', 'providers');
const MANIFEST_PATH = path.join(PROVIDERS_DIR, 'manifest.json');
const REPORTS_DIR = path.join(ROOT, 'reports');
const JSON_OUT = path.join(REPORTS_DIR, 'TAXONOMY_INTRUDERS_REPORT.json');
const MD_OUT = path.join(REPORTS_DIR, 'TAXONOMY_INTRUDERS_REPORT.md');

const FINCA_INTRUDER_RULES = [
  {
    reason: 'PELUQUERIA_ESTETICA_EN_FINCA',
    re: /\b(hair\s*salon|beauty\s*sal[oó]n|peluquer[ií]a|barber[ií]a|est[eé]tica|u[ñn]as|nails|maquillaje|makeup|depilaci[oó]n|salon\s*concept|estilistas?)\b/i,
  },
  {
    reason: 'COMERCIO_O_SERVICIO_AJENO_EN_FINCA',
    re: /\b(florister[ií]a|joyer[ií]a|zapater[ií]a|cl[ií]nica\s+dental|veterinari[oa]|autoescuela|inmobiliaria|taller\s+mec[aá]nico|ferreter[ií]a|farmacia|pasteler[ií]a|cakery|reposter[ií]a|fotograf[ií]a|fot[oó]grafo|vide[oó]grafo)\b/i,
  },
  {
    reason: 'HOTEL_GENERICO_SIN_EVENTOS',
    re: /\b(hostal|pensi[oó]n|albergue|apartamentos?\s+tur[ií]sticos?|camping|motel)\b/i,
    allowIf: /\b(boda|bodas|evento|eventos|banquete|banquetes|sal[oó]n|finca|mas[ií]a|palacio|hacienda|cortijo|pazo|jard[ií]n)\b/i,
  },
  {
    reason: 'BODEGA_TIENDA_VINO_SIN_EVENTOS',
    re: /\b(bodegas?\b|vinoteca|tienda\s+de\s+vinos?)\b/i,
    allowIf: /\b(boda|bodas|evento|eventos|banquete|banquetes|celebraci[oó]n|celebraciones|alquiler\s+de\s+espacio|finca|sal[oó]n)\b/i,
  },
];

const MUSICA_INTRUDER_RULES = [
  {
    reason: 'PASTELERIA_GASTRONOMIA_EN_MUSICA',
    re: /\b(cakery|pasteler[ií]a|reposter[ií]a|tartas|cupcakes|catering|restaurante|asador|cafeter[ií]a|panader[ií]a|helader[ií]a)\b/i,
  },
  {
    reason: 'BELLEZA_MODA_FLORES_EN_MUSICA',
    re: /\b(peluquer[ií]a|hair\s*salon|beauty\s*sal[oó]n|est[eé]tica|maquillaje|florister[ií]a|atelier|vestidos?\s+de\s+novia|sastrer[ií]a|joyer[ií]a)\b/i,
  },
  {
    reason: 'ESPACIO_O_FOTO_EN_MUSICA',
    re: /\b(finca\s+de\s+bodas|hotel\s+spa|fotograf[ií]a\s+de\s+bodas|estudio\s+fotogr[aá]fico|alquiler\s+de\s+coches|limusinas?)\b/i,
    allowIf: /\b(m[uú]sica|banda|orquesta|dj|saxo|viol[ií]n|piano|mariachi|coro|charanga|sonido|grupo\s+musical|cantante)\b/i,
  },
];

const CATERING_INTRUDER_RULES = [
  {
    reason: 'PELUQUERIA_BELLEZA_EN_CATERING',
    re: /\b(hair\s*salon|beauty\s*sal[oó]n|peluquer[ií]a|barber[ií]a|est[eé]tica|u[ñn]as|maquillaje)\b/i,
  },
  {
    reason: 'OTRO_GREMIO_EN_CATERING',
    re: /\b(fot[oó]grafo|vide[oó]grafo|florister[ií]a|alquiler\s+de\s+coches|vestidos?\s+de\s+novia|sastrer[ií]a|cl[ií]nica|inmobiliaria)\b/i,
  },
  {
    reason: 'AGENCIA_VIAJES_EN_CATERING',
    re: /\b(viatges?|viajes?|travel|atrapaviajes|vuelos?|circuitos?|cruceros?)\b/i,
  },
];

const RULES_BY_CATEGORY = {
  finca: FINCA_INTRUDER_RULES,
  musica: MUSICA_INTRUDER_RULES,
  catering: CATERING_INTRUDER_RULES,
};

function detectIntruder(category, rec) {
  const rules = RULES_BY_CATEGORY[category];
  if (!rules) return null;
  const text = [
    rec.name ?? '',
    rec.title ?? '',
    rec.slug ?? '',
    rec.subcategory ?? '',
    rec.website ?? '',
    rec.web ?? '',
    rec.url ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  for (const rule of rules) {
    if (rule.re.test(text)) {
      if (rule.allowIf && rule.allowIf.test(text)) continue;
      return rule.reason;
    }
  }
  return null;
}

function main() {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const targetCategories = ['finca', 'musica', 'catering'];
  const intruders = [];
  const summaryByCategory = {};

  for (const cat of targetCategories) {
    const chunks = manifest[cat]?.chunks ?? [];
    let scanned = 0;
    const catIntruders = [];
    const reasonCounts = {};

    for (const chunkName of chunks) {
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
        scanned += 1;
        const reason = detectIntruder(cat, rec);
        if (reason) {
          const slug = String(rec.slug ?? rec.id ?? '');
          const item = {
            category: cat,
            slug,
            name: String(rec.name ?? rec.title ?? slug),
            province: String(rec.province ?? rec.provincia ?? ''),
            web: String(rec.website ?? rec.web ?? rec.url ?? ''),
            reason,
          };
          catIntruders.push(item);
          intruders.push(item);
          reasonCounts[reason] = (reasonCounts[reason] ?? 0) + 1;
        }
      }
    }

    summaryByCategory[cat] = {
      scanned,
      intrudersCount: catIntruders.length,
      reasonCounts,
      samples: catIntruders.slice(0, 15),
    };
  }

  fs.mkdirSync(REPORTS_DIR, { recursive: true });
  const payload = {
    generatedAt: new Date().toISOString(),
    categoriesScanned: targetCategories,
    totalIntruders: intruders.length,
    intruderSlugs: [...new Set(intruders.map((i) => i.slug))],
    summaryByCategory,
    intruders,
  };
  fs.writeFileSync(JSON_OUT, JSON.stringify(payload, null, 2), 'utf8');

  const md = [
    '# Auditoría de Intrusos Taxonómicos en Data Lake',
    `- **Fecha UTC:** ${payload.generatedAt}`,
    `- **Categorías escaneadas:** ${targetCategories.join(', ')}`,
    `- **Total intrusos detectados (excluidos de scraping y captación):** **${intruders.length}**`,
    '',
    '## Resumen por Categoría',
    '| Categoría | Fichas escaneadas | Intrusos detectados | Motivos |',
    '| --- | ---: | ---: | --- |',
  ];

  for (const cat of targetCategories) {
    const s = summaryByCategory[cat];
    const reasons = Object.entries(s.reasonCounts)
      .map(([k, v]) => `\`${k}\`: ${v}`)
      .join(' · ') || '—';
    md.push(`| \`${cat}\` | ${s.scanned} | **${s.intrudersCount}** | ${reasons} |`);
  }

  for (const cat of targetCategories) {
    const s = summaryByCategory[cat];
    if (s.samples.length === 0) continue;
    md.push('', `## Muestras de Intrusos en \`${cat}\` (top ${s.samples.length})`);
    for (const item of s.samples) {
      md.push(`- \`${item.slug}\` — **${item.name}** (${item.province || 'Sin provincia'}) · \`${item.reason}\`${item.web ? ` · ${item.web}` : ''}`);
    }
  }

  fs.writeFileSync(MD_OUT, md.join('\n') + '\n', 'utf8');
  console.log(
    `TAXONOMY_INTRUDERS total=${intruders.length} finca=${summaryByCategory.finca.intrudersCount} musica=${summaryByCategory.musica.intrudersCount} catering=${summaryByCategory.catering.intrudersCount}`,
  );
}

main();
