#!/usr/bin/env node
/**
 * ════════════════════════════════════════════════════════════════════════════
 * Ω VERIFICACIÓN · POST /api/b2g/generate-offer — TECHO LCSP SIN RECORTE
 * ════════════════════════════════════════════════════════════════════════════
 * Invariante bajo prueba (INV-04 + F-04):
 *   Un importe por encima del techo preventivo SSOT (`AJUSTE_PREVENTIVO_B2G_EUR`,
 *   14.250,00 €) debe devolver **HTTP 400** con `kind: 'B2G_CEILING_BREACH'`.
 *   NUNCA un 200 con el importe recortado en silencio (`Math.min` prohibido).
 *
 * Por qué importa: un recorte silencioso significa firmar con un ayuntamiento un
 * contrato menor por debajo de lo licitado, o peor, rebasar el Art. 118 LCSP y
 * dejar el expediente sin cobertura legal. El endpoint debe RECHAZAR.
 *
 * Método: se importa el handler REAL (`POST` de src/app/api/b2g/generate-offer/
 * route.ts) y se le pasa un objeto-request mínimo (`json()` + `headers`). Cero
 * servidor HTTP: el test mide el contrato de la ruta, no la red.
 *
 * Uso:
 *   node --experimental-loader ./scripts/lib/ts-alias-loader.mjs scripts/verify_b2g_generate_offer_ceiling.mjs
 *   (o `npm run verify:b2g-ceiling`)
 *
 * Exit codes: 0 = PASS · 1 = FAIL · 2 = SIN_EVIDENCIA
 * ════════════════════════════════════════════════════════════════════════════
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const ROUTE_MODULE = path.join(ROOT, 'src', 'app', 'api', 'b2g', 'generate-offer', 'route.ts');
const VAULT = path.join(ROOT, 'src', 'data', 'b2g', 'placsp_harvested_tenders.json');

const BREACH_AMOUNT = 99999;
const PREVENTIVE_CEILING = 14250;

let failures = 0;
let assertions = 0;

function check(name, condition, detail) {
  assertions += 1;
  if (condition) {
    console.log(`  PASS  ${name}`);
    return true;
  }
  failures += 1;
  console.log(`  FAIL  ${name}${detail ? ` :: ${detail}` : ''}`);
  return false;
}

/** Primer expediente de la bóveda real: el test golpea datos de producción. */
function firstExpedienteId() {
  const rows = JSON.parse(fs.readFileSync(VAULT, 'utf8'));
  const hit = Array.isArray(rows) ? rows.find((row) => row && row.expediente_id) : null;
  return hit ? String(hit.expediente_id) : null;
}

/** Objeto-request mínimo: el handler sólo usa `req.json()`. */
function buildRequest(body) {
  return {
    json: async () => body,
    headers: new Headers({ 'content-type': 'application/json' }),
    method: 'POST',
    url: 'http://localhost/api/b2g/generate-offer',
  };
}

console.log('--- VERIFICACION: POST /api/b2g/generate-offer (techo LCSP sin recorte) ---');

check('boveda B2G presente en disco (src/data/b2g/placsp_harvested_tenders.json)', fs.existsSync(VAULT));

const expedienteId = fs.existsSync(VAULT) ? firstExpedienteId() : null;
if (!expedienteId) {
  console.error('[SIN_EVIDENCIA] La boveda B2G no declara ningun expediente_id utilizable.');
  process.exit(2);
}
console.log(`  INFO  expediente de prueba: ${expedienteId}`);

const route = await import(`${pathToFileURL(ROUTE_MODULE).href}`).catch((error) => {
  console.error(`[SIN_EVIDENCIA] No se pudo importar el handler: ${error.message}`);
  console.error('  (ejecuta con: node --experimental-loader ./scripts/lib/ts-alias-loader.mjs <este script>)');
  return null;
});
if (!route) process.exit(2);
if (typeof route.POST !== 'function') {
  console.error('[SIN_EVIDENCIA] El modulo de ruta no exporta POST().');
  process.exit(2);
}
console.log('  OK    handler POST real cargado desde src/app/api/b2g/generate-offer/route.ts');

// ── CASO PRINCIPAL: amount=99999 > 14.250 EUR -> HTTP 400, sin recorte ────
const response = await route.POST(
  buildRequest({ expediente_id: expedienteId, amount: BREACH_AMOUNT }),
);

check(
  `amount=${BREACH_AMOUNT} -> HTTP 400`,
  response.status === 400,
  `recibido ${response.status}`,
);

const payload = await response.json();

check(
  'la respuesta declara kind=B2G_CEILING_BREACH',
  payload && payload.kind === 'B2G_CEILING_BREACH',
  JSON.stringify(payload && payload.kind),
);
check('la respuesta marca success=false', payload && payload.success === false);
check(
  'el importe solicitado se devuelve INTACTO (sin recorte)',
  payload && Number(payload.requested_eur) === BREACH_AMOUNT,
  `requested_eur=${payload && payload.requested_eur}`,
);
check(
  'se expone el techo preventivo aplicado (14.250)',
  payload && Number(payload.ceiling_eur) === PREVENTIVE_CEILING,
  `ceiling_eur=${payload && payload.ceiling_eur}`,
);
check(
  'el exceso se declara explicitamente',
  payload && Number(payload.excess_eur) === BREACH_AMOUNT - PREVENTIVE_CEILING,
  `excess_eur=${payload && payload.excess_eur}`,
);
check(
  'el marco legal cita el Art. 118 LCSP',
  Boolean(payload && typeof payload.marco_legal === 'string' && /118/.test(payload.marco_legal)),
  payload && payload.marco_legal,
);
check('NO se devuelve dossier en una brecha de techo', Boolean(payload) && payload.dossier === undefined);

// ── CONTROL NEGATIVO: sin expediente_id -> HTTP 400 (boundary estricto) ───
const invalid = await route.POST(buildRequest({ amount: BREACH_AMOUNT }));
check('cuerpo sin expediente_id -> HTTP 400', invalid.status === 400, `recibido ${invalid.status}`);
const invalidPayload = await invalid.json();
check(
  'cuerpo sin expediente_id -> kind=INVALID_BODY',
  invalidPayload && invalidPayload.kind === 'INVALID_BODY',
  JSON.stringify(invalidPayload && invalidPayload.kind),
);

console.log(`--- RESULTADO: ${assertions - failures}/${assertions} aserciones PASS ---`);
if (failures > 0) {
  console.error(`B2G_CEILING_GUARD=FAIL failures=${failures}`);
  process.exit(1);
}
console.log('B2G_CEILING_GUARD=PASS');
