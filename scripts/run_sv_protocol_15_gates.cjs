/**
 * ════════════════════════════════════════════════════════════════════════════
 * SV PROTOCOL · RUNNER DINÁMICO DE PUERTAS (F-14)
 * ════════════════════════════════════════════════════════════════════════════
 * Problema que resuelve: la lista de puertas era un array LITERAL de 25
 * comandos. Cuando `package.json` gana un gate nuevo (`verify:mcp-manifest`,
 * `pbt:invariants`, `verify:rgpd-consent`…), este runner NO lo veía: el
 * «17/17» del acta era el tamaño de una lista escrita a mano, no el número de
 * puertas que el repositorio declara.
 *
 * Contrato actual:
 *   · El DENOMINADOR se descubre: todas las entradas `gate:*` de `package.json`
 *     más las puertas atómicas declaradas en `GATE_ATOMS` (auditores que no
 *     forman parte de un `gate:*` pero son obligatorios por doctrina §5).
 *   · El resultado se imprime como `RESULTADO: N/N` con N medido, jamás fijado.
 *   · Exit 0 SÓLO si las N devuelven Exit Code 0. Sin verde por defecto (AF-5):
 *     una puerta declarada y ausente aborta en G-0, no se omite.
 *
 * Uso:
 *   node scripts/run_sv_protocol_15_gates.cjs                 # todas
 *   node scripts/run_sv_protocol_15_gates.cjs --list          # sólo el plan
 *   node scripts/run_sv_protocol_15_gates.cjs --only=gate:pbt # selección
 *   node scripts/run_sv_protocol_15_gates.cjs --fast          # sin las lentas
 * ════════════════════════════════════════════════════════════════════════════
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PKG = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const SCRIPTS = PKG.scripts || {};

const ARGV = process.argv.slice(2);
const LIST_ONLY = ARGV.includes('--list');
const FAST = ARGV.includes('--fast');
const ONLY = ARGV.filter((arg) => arg.startsWith('--only=')).map((arg) => arg.slice('--only='.length));

/**
 * Puertas atómicas: auditores que NO viven dentro de un `gate:*` pero son
 * obligatorios por doctrina (§5 · G-1, G-2, G-4, G-10, INV-06/10/12, F-22 y
 * RGPD). Se referencian por CLAVE de `package.json` (prohibido inventar rutas).
 */
const GATE_ATOMS = [
  'typecheck', // G-1
  'lint', // G-2
  'audit:ssot', // G-4 · Zona Cero
  'audit:tariff-copy', // INV-10
  'audit:phone', // INV-06/12 · Contact-Gate
  'verify:iban', // ISO 13616
  'verify:mcp-manifest', // manifiesto MCP firmado
  'verify:ceo-mcp', // G-10 · servidor MCP del CEO
  'pbt:invariants', // F-22 · PBT ≥ 10 000 casos por propiedad
  'verify:rgpd-consent', // RGPD art. 7 + DSAR
];

/** Puertas lentas que `--fast` excluye (sondas HTTP en vivo y build). */
const SLOW_KEYS = new Set(['gate:prepush', 'gate:build', 'gate:probe']);

/** Descubre las claves `gate:*` del `package.json`, ordenadas. */
function discoverGateKeys() {
  return Object.keys(SCRIPTS)
    .filter((key) => key.startsWith('gate:'))
    .sort();
}

/** Comprueba que una clave existe de verdad antes de prometerla (G-0). */
function resolveKey(key) {
  if (typeof SCRIPTS[key] !== 'string') {
    return { key, ok: false, reason: `falta script npm "${key}"` };
  }
  return { key, ok: true, command: `npm run ${key}` };
}

function buildPlan() {
  const keys = [...new Set([...discoverGateKeys(), ...GATE_ATOMS])];
  const selected = ONLY.length > 0 ? keys.filter((key) => ONLY.includes(key)) : keys;
  const filtered = FAST ? selected.filter((key) => !SLOW_KEYS.has(key)) : selected;
  return filtered.map(resolveKey);
}

const GATES = buildPlan();

if (GATES.length === 0) {
  console.error('SV_PROTOCOL_EMPTY: cero puertas descubiertas. Un runner sin puertas es un adorno (AF-5).');
  process.exit(2);
}

if (LIST_ONLY) {
  console.log(`SV_PROTOCOL · ${GATES.length} puertas descubiertas (gate:* de package.json + atómicas)`);
  for (const gate of GATES) {
    console.log(`  [${gate.ok ? 'OK  ' : 'MISS'}] ${gate.key}${gate.ok ? '' : ' · ' + gate.reason}`);
  }
  process.exit(GATES.every((gate) => gate.ok) ? 0 : 1);
}

let log =
  'EAR OS - gate_output.log\n' +
  `Generado por SV PROTOCOL: ${GATES.length}/${GATES.length} puertas (runner dinámico · F-14)\n` +
  `Fecha: ${new Date().toISOString()}\n` +
  '============================================================\n\n';

// G-0: una puerta declarada y ausente aborta ANTES de ejecutar nada.
const missing = GATES.filter((gate) => !gate.ok);
if (missing.length > 0) {
  for (const gate of missing) console.error(`G0_FALLO: ${gate.key} · ${gate.reason}`);
  console.error(`RESULTADO: 0/${GATES.length} · ${missing.length} puerta(s) declarada(s) y ausente(s).`);
  process.exit(1);
}

const failed = [];

for (const gate of GATES) {
  console.log('[RUN] ' + gate.command);
  log += `\n=== ${gate.command} ===\n`;
  try {
    const out = execSync(gate.command, {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, NODE_OPTIONS: '--max-old-space-size=6144' },
    });
    log += out + '\nEXIT_CODE=0\n';
    console.log('  -> PASS (Exit 0)');
  } catch (err) {
    const code = err.status || 1;
    log += (err.stdout || '') + '\n' + (err.stderr || '') + `\nEXIT_CODE=${code}\n`;
    failed.push(`${gate.key} (exit ${code})`);
    console.log(`  -> FAIL (Exit ${code})`);
  }
}

log += '\n============================================================\nRESUMEN\n';
if (failed.length === 0) {
  log += `TODAS LAS ${GATES.length} PUERTAS: EXIT CODE 0\nVEREDICTO: nucleo duro superado.\n`;
} else {
  log += `PUERTAS QUE FALLARON: ${failed.join(' ; ')}\n`;
}

fs.mkdirSync(path.join(ROOT, '.antigravity', 'reports'), { recursive: true });
fs.writeFileSync(path.join(ROOT, '.antigravity', 'reports', 'gate_output.log'), log, 'utf8');
console.log('\n============================================================');
console.log(
  failed.length === 0
    ? `RESULTADO: ${GATES.length}/${GATES.length} EXIT CODE 0`
    : `RESULTADO: ${GATES.length - failed.length}/${GATES.length} · FALLARON: ${failed.join(', ')}`,
);
console.log('============================================================');
process.exit(failed.length === 0 ? 0 : 1);


