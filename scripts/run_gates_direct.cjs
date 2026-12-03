/**
 * ════════════════════════════════════════════════════════════════════════════
 * RUNNER DE PUERTAS S-CLASS · SANEAMIENTO `node_modules/.bin`
 * ════════════════════════════════════════════════════════════════════════════
 * Ejecuta los binarios del árbol local resolviendo la ruta REAL del paquete
 * (`node_modules/<pkg>/<entry>`), sin depender de `node_modules/.bin` ni de
 * `npx`. Persiste cada resultado en `.antigravity/evidence/`.
 *
 * Motivo: en la estación de trabajo `npm ci` deja `node_modules/.bin` vacío,
 * por lo que los scripts que invocan `npx <bin>` fallan con
 * «no se reconoce como comando interno o externo». Este runner lo sortea.
 *
 * Uso: node scripts/run_gates_direct.cjs <gate>[,<gate>...]
 *   gates: typecheck | lint | suture | billing | directory | ssot
 * ════════════════════════════════════════════════════════════════════════════
 */
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = process.cwd();
const EVIDENCE = path.join(ROOT, '.antigravity', 'evidence');
fs.mkdirSync(EVIDENCE, { recursive: true });
// Saneamiento §2: `npm ci` deja `node_modules/.bin` sin crear en esta estación.
fs.mkdirSync(path.join(ROOT, 'node_modules', '.bin'), { recursive: true });

function rel(p) {
  return path.join(ROOT, 'node_modules', p);
}

/** Rutas reales de los CLIs (sin .bin). */
const NODE = process.execPath;
const TSC = rel('typescript/bin/tsc');
const ESLINT = rel('eslint/bin/eslint.js');
const TSX = rel('tsx/dist/cli.mjs');

const LINT_TARGETS = [
  'src/lib/logistics/dispatch-calculator.ts',
  'src/components/checkout/SovereignFullCheckoutExperience.tsx',
  'src/components/checkout/CartContext.tsx',
  'src/components/b2g/B2GMunicipalFastTrackPortal.tsx',
  'src/app/(public)/ayuntamientos/page.tsx',
  'src/app/(public)/[vertical]/musica/page.tsx',
  'src/app/(public)/[vertical]/musica/[nivel3]/page.tsx',
  'scripts/verify_commercial_deposit_suture.ts',
];

const GATES = {
  typecheck: { cmd: NODE, args: ['--max-old-space-size=6144', TSC, '--noEmit'], log: '_GATE_typecheck.txt' },
  lint: { cmd: NODE, args: [ESLINT, ...LINT_TARGETS], log: '_GATE_lint.txt' },
  suture: { cmd: NODE, args: [TSX, 'scripts/verify_commercial_deposit_suture.ts'], log: '_GATE_suture.txt' },
  billing: { cmd: NODE, args: ['scripts/verify_billing_engine.cjs'], log: '_GATE_billing.txt' },
  directory: { cmd: NODE, args: [TSX, 'scripts/verify_global_artist_directory.ts'], log: '_GATE_directory.txt' },
  ssot: { cmd: NODE, args: [TSX, 'scripts/baseline_ssot_integrity.ts'], log: '_GATE_ssot.txt' },
};

const requested = (process.argv[2] || 'suture').split(',').map((s) => s.trim()).filter(Boolean);
const summary = [];

/** Marca de progreso incremental (la UI puede matar la shell a los ~48 s). */
function flush() {
  fs.writeFileSync(path.join(EVIDENCE, '_GATES_REPORT.txt'), summary.join('\n'), 'utf8');
}
flush();

for (const name of requested) {
  const gate = GATES[name];
  if (!gate) {
    summary.push(`GATE=${name} EXIT=NA (desconocida)`);
    flush();
    continue;
  }
  summary.push(`GATE=${name} RUNNING`);
  flush();
  const res = spawnSync(gate.cmd, gate.args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1024 * 1024 * 256 });
  const out = `${res.stdout || ''}${res.stderr || ''}`;
  fs.writeFileSync(path.join(EVIDENCE, gate.log), out, 'utf8');
  const exit = typeof res.status === 'number' ? res.status : 1;
  const tail = out.trim().split(/\r?\n/).filter(Boolean).slice(-1)[0] || '';
  summary[summary.length - 1] = `GATE=${name} EXIT=${exit} :: ${tail.slice(0, 160)}`;
  flush();
}

const report = summary.join('\n');
console.log(report);
process.exit(summary.some((line) => /EXIT=(?!0\b)\d/.test(line)) ? 1 : 0);
