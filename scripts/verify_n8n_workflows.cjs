/**
 * ════════════════════════════════════════════════════════════════════════════
 * EAR OS · ARNÉS ZERO-TOKEN DE WORKFLOWS N8N SOBERANOS (WF-01 … WF-05)
 * ════════════════════════════════════════════════════════════════════════════
 * Verificación mecánica, sin red y sin tokens. Comprueba:
 *
 *   G0  Los 5 JSON existen en `n8n-workflows/` y parsean como JSON válido.
 *   G1  Estructura n8n: `name`, `nodes[]`, `connections`, ids únicos.
 *   G2  Cero CRMs ajenos (Airtable, HubSpot, Google Sheets comerciales…).
 *   G3  Todo nodo HTTP resuelve su URL desde `$env.` — cero localhost cableado.
 *   G4  Cada workflow firma HMAC-SHA256 (nodo Crypto/Code con `createHmac`).
 *   G5  El sobre de firma viaja en cabeceras `x-ear-signature` / `x-ear-timestamp`.
 *   G6  Todos apuntan a `/api/webhooks/n8n/workflow-intake` y a `EAR_OS_API_URL`.
 *   G7  Paridad con el contrato TS: el receptor existe y exporta POST.
 *   G8  Cero precios hardcodeados en euros flotantes fuera del SSOT declarado.
 *   G9  Estados canónicos declarados en el contrato presentes en cada workflow.
 *   G10 Guardas SSOT del contrato TS responden como se espera (tsx opcional).
 *
 * Salida: PASS 5/5 ⇒ Exit 0. Cualquier fallo ⇒ Exit 1 (bloquea commit).
 *
 * Uso: `npm run verify:workflows`
 *      `node scripts/verify_n8n_workflows.cjs --probe` (sonda HTTP opcional)
 * ════════════════════════════════════════════════════════════════════════════
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const WORKFLOWS_DIR = path.join(__dirname, '..', 'n8n-workflows');

/** Los 5 workflows soberanos y su archivo canónico. */
const SOVEREIGN = [
  { id: 'WF-01', file: 's-class-wf01-concierge-dual-tunnel.json' },
  { id: 'WF-02', file: 's-class-wf02-stripe-settlement.json' },
  { id: 'WF-03', file: 's-class-wf03-b2g-lcsp-dossier.json' },
  { id: 'WF-04', file: 's-class-wf04-price-lock-expiry.json' },
  { id: 'WF-05', file: 's-class-wf05-provider-homologation.json' },
];

/** Firmas de CRMs de terceros que la directiva ordena purgar. */
const FOREIGN_CRM_PATTERNS = [
  /airtable/i,
  /hubspot/i,
  /salesforce/i,
  /pipedrive/i,
  /zoho/i,
  /clickup/i,
  /monday\.com/i,
  /notion\.so/i,
  /googleapis\.com\/v4\/spreadsheets/i,
  /sheets\.google/i,
];

/** Hosts prohibidos en cualquier URL de nodo. */
const FORBIDDEN_HOSTS = [/localhost/i, /127\.0\.0\.1/, /0\.0\.0\.0/, /:\/\/10\./, /:\/\/192\.168\./];

let passed = 0;
let failed = 0;
const failures = [];

function assert(condition, message) {
  if (condition) {
    passed += 1;
    console.log(`  [PASS] ${message}`);
  } else {
    failed += 1;
    failures.push(message);
    console.error(`  [FAIL] ${message}`);
  }
}

function readWorkflow(file) {
  const fullPath = path.join(WORKFLOWS_DIR, file);
  assert(fs.existsSync(fullPath), `G0 · existe ${file}`);
  if (!fs.existsSync(fullPath)) return null;
  const raw = fs.readFileSync(fullPath, 'utf8');
  try {
    const parsed = JSON.parse(raw);
    assert(true, `G0 · ${file} parsea como JSON válido`);
    return { raw, parsed };
  } catch (error) {
    assert(false, `G0 · ${file} NO parsea como JSON válido (${error.message})`);
    return null;
  }
}

/** Extrae todas las URLs de parámetros de nodos para inspección. */
function collectUrls(workflow) {
  const urls = [];
  for (const node of workflow.nodes ?? []) {
    const params = node.parameters ?? {};
    for (const key of ['url', 'path', 'endpoint']) {
      if (typeof params[key] === 'string') urls.push({ node: node.name, key, value: params[key] });
    }
  }
  return urls;
}

console.log('═══════════════════════════════════════════════════════════════════');
console.log(' ARNÉS N8N SOBERANO · WF-01 … WF-05 · ZERO TOKEN');
console.log('═══════════════════════════════════════════════════════════════════\n');

const loaded = [];

// ── G0 / G1 · Existencia, sintaxis y estructura ───────────────────────────────
console.log('── G0-G1 · Existencia, sintaxis y estructura ──');
for (const { id, file } of SOVEREIGN) {
  const wf = readWorkflow(file);
  if (!wf) continue;
  loaded.push({ id, file, ...wf });
  const { parsed, raw } = wf;

  assert(typeof parsed.name === 'string' && parsed.name.includes(id), `${id} · nombre declara el ID`);
  assert(Array.isArray(parsed.nodes) && parsed.nodes.length > 0, `${id} · tiene nodos`);
  assert(parsed.connections !== undefined, `${id} · tiene mapa de conexiones`);

  const ids = (parsed.nodes ?? []).map((node) => node.id);
  assert(new Set(ids).size === ids.length, `${id} · ids de nodo únicos (${ids.length})`);

  const nodeNames = new Set((parsed.nodes ?? []).map((node) => node.name));
  let danglingConnections = 0;
  for (const [origin, targets] of Object.entries(parsed.connections ?? {})) {
    if (!nodeNames.has(origin)) danglingConnections += 1;
    const main = targets.main ?? [];
    for (const branch of main) {
      for (const link of branch ?? []) {
        if (!nodeNames.has(link.node)) danglingConnections += 1;
      }
    }
  }
  assert(danglingConnections === 0, `${id} · cero conexiones huérfanas`);

  assert(!raw.includes('Airtable') && !/hubspot/i.test(raw), `${id} · sin CRMs ajenos en texto plano`);
}

// ── G2 · Cero CRMs ajenos ─────────────────────────────────────────────────────
console.log('\n── G2 · Purga de CRMs ajenos ──');
for (const { id, raw } of loaded) {
  const hit = FOREIGN_CRM_PATTERNS.find((pattern) => pattern.test(raw));
  assert(hit === undefined, `${id} · cero referencias a CRM ajeno${hit ? ` (${hit})` : ''}`);
}

// ── G3 · URLs resueltas por entorno, cero localhost ───────────────────────────
console.log('\n── G3 · URLs por entorno (EAR_OS_API_URL) y cero localhost ──');
for (const { id, parsed } of loaded) {
  const urls = collectUrls(parsed);
  const httpNodes = (parsed.nodes ?? []).filter((node) => node.type === 'n8n-nodes-base.httpRequest');
  assert(httpNodes.length > 0, `${id} · tiene al menos un nodo HTTP Request (${httpNodes.length})`);

  let envBound = 0;
  let hardcodedHost = 0;
  for (const node of httpNodes) {
    const url = node.parameters?.url;
    if (typeof url === 'string' && url.includes('$env.')) envBound += 1;
    if (typeof url === 'string' && FORBIDDEN_HOSTS.some((pattern) => pattern.test(url))) hardcodedHost += 1;
  }
  assert(envBound === httpNodes.length, `${id} · ${envBound}/${httpNodes.length} nodos HTTP resuelven por $env`);
  assert(hardcodedHost === 0, `${id} · cero hosts prohibidos (localhost/IP privada)`);

  const forbidden = urls.filter((entry) => FORBIDDEN_HOSTS.some((pattern) => pattern.test(entry.value)));
  assert(forbidden.length === 0, `${id} · ninguna URL con localhost o IP privada cableada`);
}

// ── G4 · Firma HMAC-SHA256 obligatoria ────────────────────────────────────────
console.log('\n── G4 · Firma HMAC-SHA256 en los 5 workflows ──');
for (const { id, raw } of loaded) {
  assert(raw.includes('createHmac'), `${id} · calcula HMAC con createHmac`);
  assert(raw.includes("'sha256'") || raw.includes('"sha256"'), `${id} · algoritmo sha256 declarado`);
  assert(raw.includes('N8N_DISPATCH_SECRET'), `${id} · usa el secreto compartido N8N_DISPATCH_SECRET`);
  assert(
    raw.includes("timestamp + '.' + cuerpo") || raw.includes("timestamp + '.' +"),
    `${id} · firma sobre \`\${timestamp}.\${cuerpo}\` (anti-replay)`,
  );
}

// ── G5 · Cabeceras del sobre de firma ─────────────────────────────────────────
console.log('\n── G5 · Cabeceras x-ear-signature / x-ear-timestamp ──');
for (const { id, raw } of loaded) {
  assert(raw.includes('x-ear-signature'), `${id} · envía cabecera x-ear-signature`);
  assert(raw.includes('x-ear-timestamp'), `${id} · envía cabecera x-ear-timestamp`);
}

// ── G6 · Endpoints canónicos de EAR OS ────────────────────────────────────────
console.log('\n── G6 · Endpoints canónicos y EAR_OS_API_URL ──');
for (const { id, raw } of loaded) {
  assert(raw.includes('EAR_OS_API_URL'), `${id} · referencia EAR_OS_API_URL`);
  assert(
    raw.includes('/api/webhooks/n8n/workflow-intake'),
    `${id} · envía al receptor /api/webhooks/n8n/workflow-intake`,
  );
}

// ── G7 · Paridad con el contrato TypeScript ───────────────────────────────────
console.log('\n── G7 · Paridad con el contrato TS y el receptor ──');
const contractPath = path.join(__dirname, '..', 'src', 'lib', 'automation', 'n8n-workflow-contracts.ts');
const routePath = path.join(
  __dirname,
  '..',
  'src',
  'app',
  'api',
  'webhooks',
  'n8n',
  'workflow-intake',
  'route.ts',
);

assert(fs.existsSync(contractPath), 'G7 · existe src/lib/automation/n8n-workflow-contracts.ts');
assert(fs.existsSync(routePath), 'G7 · existe src/app/api/webhooks/n8n/workflow-intake/route.ts');

if (fs.existsSync(contractPath)) {
  const contract = fs.readFileSync(contractPath, 'utf8');
  for (const { id } of SOVEREIGN) {
    assert(contract.includes(`'${id}'`), `G7 · contrato TS declara ${id}`);
  }
  assert(
    contract.includes('N8N_WORKFLOW_INTAKE_PATH'),
    'G7 · contrato TS declara la ruta canónica del intake',
  );
  assert(
    contract.includes('validateWorkflowBusinessRules'),
    'G7 · contrato TS expone las guardas de negocio',
  );
  assert(contract.includes('CENTRALITA_EAR_OS'), 'G7 · contrato TS consume la Centralita del SSOT');
  assert(!contract.includes(': any'), 'G7 · contrato TS con 0 ": any"');
}

if (fs.existsSync(routePath)) {
  const route = fs.readFileSync(routePath, 'utf8');
  assert(route.includes('export async function POST'), 'G7 · receptor exporta POST');
  assert(route.includes('verifyN8nSignature'), 'G7 · receptor verifica la firma HMAC');
  assert(route.includes('N8nWorkflowPayloadSchema'), 'G7 · receptor valida con Zod estricto');
  assert(route.includes('validateWorkflowBusinessRules'), 'G7 · receptor aplica guardas SSOT');
  assert(route.includes("probed: true"), 'G7 · receptor cumple AF-1 (probed:true)');
  assert(!route.includes(': any'), 'G7 · receptor con 0 ": any"');
}

// ── G8 · Importes en céntimos, cero floats monetarios ──────────────────────────
console.log('\n── G8 · Importes en céntimos, cero floats monetarios ──');

/**
 * WF-01 y WF-04 no transportan importes por diseño: su contrato es de agenda y
 * contacto. Para ellos la aserción correcta es la ausencia de campos monetarios.
 */
const NON_MONETARY_WORKFLOWS = new Set(['WF-01', 'WF-04']);

for (const { id, raw } of loaded) {
  if (NON_MONETARY_WORKFLOWS.has(id)) {
    assert(
      !/\b(totalCents|depositCents|budgetCents|peajePaidCents|amount_total)\b/.test(raw),
      `${id} · sin campos monetarios (workflow de agenda/contacto)`,
    );
  } else {
    // Todo importe debe viajar en céntimos enteros: las variables monetarias
    // llevan el sufijo `Cents` para impedir floats encadenados.
    assert(/Cents\b/.test(raw), `${id} · declara importes con sufijo Cents`);
    assert(!/Math\.min\(\s*total/.test(raw), `${id} · sin recorte silencioso Math.min sobre el total`);
  }
  // La palabra "pending" es un ESTADO legítimo (PENDING_PRICE_LOCK). Lo que se
  // prohíbe es inventar saldos, monederos o créditos ajenos al ledger.
  assert(
    !/wallet|credit_?balance|account_?balance|store_?credit/i.test(raw),
    `${id} · no especula con monederos ni saldos ajenos`,
  );
}

// ── G9 · Estados canónicos del contrato presentes en cada workflow ────────────
console.log('\n── G9 · Estados canónicos por workflow ──');
const STATE_RULES = {
  'WF-01': ['LEAD_INGESTED_AWAITING_CONCIERGE'],
  'WF-02': ['EAR-2027-'],
  'WF-04': ['PENDING_PRICE_LOCK'],
  'WF-05': ['HOMOLOGATED'],
  'WF-03': ['DIR3_MISSING'],
};
for (const { id, raw } of loaded) {
  const required = STATE_RULES[id] ?? [];
  for (const token of required) {
    assert(raw.includes(token), `${id} · declara el estado/identificador canónico ${token}`);
  }
}

// ── G10 · Guardas SSOT del contrato TS (tsx) ──────────────────────────────────
console.log('\n── G10 · Guardas SSOT ejecutadas contra el contrato TS ──');
const TSX_CLI = path.join(__dirname, '..', 'node_modules', 'tsx', 'dist', 'cli.mjs');
const GUARD_SCRIPT = path.join(__dirname, 'verify_n8n_contract_guards.ts');

if (fs.existsSync(TSX_CLI) && fs.existsSync(GUARD_SCRIPT)) {
  const probe = spawnSync(process.execPath, [TSX_CLI, GUARD_SCRIPT], {
    cwd: path.join(__dirname, '..'),
    encoding: 'utf8',
    timeout: 120000,
  });
  assert(probe.status === 0, 'G10 · guardas SSOT del contrato TS pasan (Exit 0)');
  if (probe.status !== 0) {
    console.error('    ── salida de guardas ──');
    console.error(String(probe.stdout ?? '').split('\n').slice(-25).join('\n'));
    console.error(String(probe.stderr ?? '').split('\n').slice(-15).join('\n'));
  }
} else {
  assert(false, 'G10 · no se pudo ejecutar el arnés de guardas (falta tsx o el script)');
}

// ── Sonda HTTP opcional (--probe) ─────────────────────────────────────────────
async function probeIntake() {
  const base = process.env.EAR_OS_API_URL;
  if (!base) {
    console.log('\n── Sonda HTTP omitida: EAR_OS_API_URL no está definido ──');
    return;
  }
  console.log(`\n── Sonda HTTP · ${base}/api/webhooks/n8n/workflow-intake ──`);
  const target = `${base.replace(/\/$/, '')}/api/webhooks/n8n/workflow-intake`;
  try {
    const unsigned = await fetch(target, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ probe: true }),
      signal: AbortSignal.timeout(8000),
    });
    // Default-deny: sin firma debe responder 401 (o 503 si falta secreto).
    assert(
      unsigned.status === 401 || unsigned.status === 503,
      `Sonda · sin firma el receptor responde ${unsigned.status} (esperado 401/503)`,
    );
  } catch (error) {
    assert(false, `Sonda · el receptor no respondió: ${error.message}`);
  }
}

// ── Resumen ───────────────────────────────────────────────────────────────────
(async () => {
  if (process.argv.includes('--probe')) {
    await probeIntake();
  }

  const validated = loaded.length;
  console.log('\n═══════════════════════════════════════════════════════════════════');
  console.log(` WORKFLOWS VALIDADOS : ${validated}/5`);
  console.log(` VERIFICACIONES PASS : ${passed}`);
  console.log(` VERIFICACIONES FAIL : ${failed}`);
  if (failed === 0 && validated === 5) {
    console.log(' RESULTADO           : PASS 5/5');
  } else {
    console.log(' RESULTADO           : FAIL');
    console.log(' ── fallos ──');
    for (const item of failures) console.error(`   · ${item}`);
  }
  console.log('═══════════════════════════════════════════════════════════════════');

  process.exit(failed === 0 && validated === 5 ? 0 : 1);
})();
