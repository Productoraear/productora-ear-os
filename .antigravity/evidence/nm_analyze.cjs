const fs = require('fs');
const lines = fs.readFileSync(process.argv[2], 'utf8').split(/\r?\n/);
let cur = '';
const hits = [];
for (const line of lines) {
  const f = line.match(/^ {2}(src\/\S*|scripts\/\S*) \(\d+\)$/);
  if (f) { cur = f[1].trim(); continue; }
  const v = line.match(/^ {4}\d+: \[(\d+(?:\.\d+)?)\] (.*)$/);
  if (v && cur) hits.push({ file: cur, value: v[1], text: v[2] });
}
const bucket = (re, name) => {
  const out = hits.filter((h) => re.test(h.text));
  console.log(`\n== ${name}: ${out.length}`);
  const byFile = {};
  for (const h of out) byFile[h.file] = (byFile[h.file] || 0) + 1;
  for (const [f, n] of Object.entries(byFile).sort((a, b) => b[1] - a[1])) console.log(`  ${n} ${f}`);
};
console.log('total hits parsed (muestra truncada por fichero):', hits.length);
bucket(/\$\{/, 'TEMPLATE INTERPOLACION');
bucket(/[Ee]ur|\u20ac|\/km|[Hh]otel/, 'DINERO EN TEXTO');
