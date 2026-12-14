const fs = require('node:fs');
const path = require('node:path');

const SRC = path.join(process.cwd(), 'src', 'data', 'curated_marketplace_rates.json');
const BACKUP_DIR = 'C:\\Users\\Productora Ear\\.gemini\\antigravity\\brain\\d9bd0a06-828e-4bc8-91ef-2b23aa344cee\\scratch';
const BACKUP = path.join(BACKUP_DIR, 'curated_marketplace_rates.backup.json');

function isEditorialOrNoise(r) {
  const name = String(r.name || '').trim();
  const lower = name.toLowerCase();
  const slug = String(r.slug || '').toLowerCase();
  if (!name || name.length < 3) return true;
  if (/^\d+\s+(lugares|planes|ideas|consejos|canciones|vestidos|motivos|razones|trucos|pasos|formas|regalos|detalles|sitios|fincas|restaurantes|bodas|mejores|curiosidades|reglas)\b/i.test(name)) {
    return true;
  }
  if (/10_mi_voz|caos_original|archivo base de datos|100 canciones|bodas\.net|atrapaviajes|descubrid estos|al menos una vez|planes para hacer|gu[ií]a definitiva|c[oó]mo organizar|checklist de boda/i.test(lower)) {
    return true;
  }
  if (/10-mi-voz|caos-original|100-canciones|atrapaviajes|lugares-originales|planes-para-hacer/.test(slug)) {
    return true;
  }
  return !(Number(r.minCents) > 0);
}

function summarize(items) {
  const byCat = {};
  let withAforo = 0;
  for (const r of items) {
    const cat = r.category || 'unknown';
    byCat[cat] = (byCat[cat] || 0) + 1;
    if (typeof r.aforoPublico === 'number' && r.aforoPublico > 0) withAforo += 1;
  }
  return { total: items.length, withAforo, byCat };
}

fs.mkdirSync(BACKUP_DIR, { recursive: true });
fs.copyFileSync(SRC, BACKUP);

const raw = JSON.parse(fs.readFileSync(SRC, 'utf8'));
const isArray = Array.isArray(raw);
const items = isArray ? raw : (Array.isArray(raw.items) ? raw.items : []);

const before = summarize(items);
const removed = [];
const clean = [];

for (const item of items) {
  if (isEditorialOrNoise(item)) {
    removed.push({ slug: item.slug, name: item.name, category: item.category });
  } else {
    clean.push(item);
  }
}

const after = summarize(clean);
const outPayload = isArray ? clean : { ...raw, totalRecords: clean.length, items: clean };
fs.writeFileSync(SRC, JSON.stringify(outPayload, null, 2), 'utf8');

console.log('BACKUP:', BACKUP);
console.log('BEFORE:', JSON.stringify(before));
console.log('AFTER:', JSON.stringify(after));
console.log('REMOVED_COUNT:', removed.length);
console.log('REMOVED_SAMPLE:', JSON.stringify(removed.slice(0, 15)));
