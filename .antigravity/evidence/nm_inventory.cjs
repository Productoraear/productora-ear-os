/**
 * Inventario priorizado de los literales mágicos detectados por la compuerta
 * endurecida (P0-5). Lee el volcado crudo y agrupa por prioridad.
 * Uso: node .antigravity/evidence/nm_inventory.cjs <volcado.txt>
 */
const fs = require('fs');

const lines = fs.readFileSync(process.argv[2], 'utf8').split(/\r?\n/);
let cur = '';
const hits = [];
for (const line of lines) {
  const f = line.match(/^ {2}(src\/\S*) \((\d+)\)$/);
  if (f) { cur = f[1]; continue; }
  const v = line.match(/^ {4}(\d+): \[(\d+(?:\.\d+)?)\] (.*)$/);
  if (v && cur) hits.push({ file: cur, line: Number(v[1]), value: v[2], text: v[3] });
}

const P0_MONEY = /[€]|\beuros?\b|\/km|\btarifa|\bprecio(?:Tag|Eur)?\b|\bprice(?:Tag|Eur)?\b|\bbasePrice\b|\bdeposit|\bfianza|\bhotel\b|\bimporte|\bcoste/i;

const groups = {
  P0_money_copy: [],
  P1_data_catalog: [],
  P2_ui_metric: [],
};

for (const h of hits) {
  if (P0_MONEY.test(h.text)) groups.P0_money_copy.push(h);
  else if (/\.(json|ts)$/.test(h.file) && /^(src\/data|src\/lib\/seo|src\/lib\/constants)/.test(h.file)) groups.P1_data_catalog.push(h);
  else groups.P2_ui_metric.push(h);
}

for (const [name, list] of Object.entries(groups)) {
  const byFile = {};
  for (const h of list) (byFile[h.file] = byFile[h.file] || []).push(h);
  const entries = Object.entries(byFile).sort((a, b) => b[1].length - a[1].length);
  console.log(`\n===== ${name}: ${list.length} hallazgos en ${entries.length} ficheros =====`);
  for (const [file, items] of entries.slice(0, 40)) {
    console.log(`${String(items.length).padStart(3)} × ${file}`);
    for (const it of items.slice(0, 2)) console.log(`      L${it.line} [${it.value}] ${it.text.slice(0, 110)}`);
  }
  if (entries.length > 40) console.log(`   ... ${entries.length - 40} ficheros más`);
}

// Rutas citadas expresamente en la directiva del CEO
const named = hits.filter((h) => /spanish-municipalities|src\/data\/pricing\.ts|mariachis_catalog_clean/.test(h.file));
console.log(`\n===== Rutas citadas por el CEO: ${named.length} =====`);
for (const h of named.slice(0, 30)) console.log(`${h.file} L${h.line} [${h.value}] ${h.text.slice(0, 110)}`);
