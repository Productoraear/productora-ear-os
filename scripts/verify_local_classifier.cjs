#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * ════════════════════════════════════════════════════════════════════════════
 * ARNÉS FALSABLE · MOTOR LOCAL DE IA (`scripts/local_ai/`) — 0 TOKENS
 * ════════════════════════════════════════════════════════════════════════════
 * Por qué existe: «tenemos clasificador local a 0 tokens» es prosa decorativa
 * si nadie demuestra (a) que los 4 casos canónicos se etiquetan bien, (b) que
 * el microservicio responde HTTP 200 con JSON íntegro aunque Ollama esté
 * apagado, (c) que la salida fuera de contrato se reemplaza por el fallback
 * declarando el motivo y (d) que el texto del cliente jamás se registra.
 *
 * Bloques:
 *   L01 · FICHEROS         · existen Modelfile.classifier, microservicio, taxonomía y .bat.
 *   L02 · MODELEFILE       · base qwen2.5:3b-instruct, temperature 0.0, 6 categorías en el SYSTEM.
 *   L03 · TAXONOMIA        · 6 categorías y 3 urgencias exactas (Directiva §4.2).
 *   L04 · HEURISTICA×4     · Boda / Ayuntamiento Art. 118 LCSP / VIMUME / Curioso ⇒ categoría esperada.
 *   L05 · JSON_CONTRATO    · toda etiqueta heurística cae dentro del contrato.
 *   L06 · LIVE_HTTP        · servidor efímero en puerto libre ⇒ POST /classify 200 + JSON íntegro.
 *   L07 · LIVE_LATENCIA    · con Ollama apagado, la respuesta heurística ≤ 500 ms.
 *   L08 · FALLBACK_DECL    · `inferenceMode` declarado y `fallbackReason` trazable (AF-1/AF-2).
 *   L09 · OUT_OF_CONTRACT  · modelo que devuelve basura ⇒ etiqueta válida + motivo honesto.
 *   L10 · CERO_PII         · el log de estado no contiene el texto del lead.
 *   L11 · SEGURIDAD        · bind 127.0.0.1, AbortController ≤ 8 s, techo de cuerpo 4 KB.
 *
 * Uso:
 *   node scripts/verify_local_classifier.cjs         (npm run verify:local-ai)
 *   node scripts/verify_local_classifier.cjs --json  (salida legible por máquina)
 *
 * Exit: 0 = contrato vivo · 1 = promesa rota · 2 = fatal (módulo ilegible).
 * ════════════════════════════════════════════════════════════════════════════
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const JSON_MODE = process.argv.includes('--json');

let checks = 0;
let failures = 0;
const failed = [];

function check(group, label, ok, detail) {
  checks += 1;
  if (!ok) {
    failures += 1;
    failed.push(`${group} · ${label}${detail ? ` · ${detail}` : ''}`);
  }
  if (!JSON_MODE) {
    const mark = ok ? 'PASS' : 'FAIL';
    process.stdout.write(`[${group}] ${mark} · ${label}${detail ? ` · ${detail}` : ''}\n`);
  }
}

/** Comprueba existencia en disco (G-0) y devuelve el contenido o `null`. */
function readIfExists(relative) {
  const absolute = path.join(ROOT, relative);
  if (!fs.existsSync(absolute)) return null;
  return fs.readFileSync(absolute, 'utf8');
}

/** Arranca el microservicio en un puerto libre y devuelve base URL + cierre. */
function startEphemeralServer(service) {
  return new Promise((resolve, reject) => {
    const server = service.createServer();
    server.on('error', reject);
    server.listen(0, service.BIND_HOST, () => {
      const address = server.address();
      const port = address && typeof address === 'object' ? address.port : 0;
      resolve({
        base: `http://${service.BIND_HOST}:${port}`,
        close: () => new Promise((done) => server.close(() => done())),
      });
    });
  });
}

/** POST /classify con lectura de latencia end-to-end. */
async function postClassify(base, body) {
  const startedAt = Date.now();
  const response = await fetch(`${base}/classify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const text = await response.text();
  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = null;
  }
  return { status: response.status, json: parsed, text, latencyMs: Date.now() - startedAt };
}

async function runLiveBlocks(service, taxonomy, sources) {
  /* ── L06-L08 · SERVIDOR EFÍMERO EN VIVO ────────────────────────────────── */
  let ephemeral = null;
  try {
    ephemeral = await startEphemeralServer(service);
  } catch (error) {
    check('L06', 'servidor efímero arranca en puerto libre', false, error instanceof Error ? error.message : String(error));
    return;
  }

  try {
    const health = await fetch(`${ephemeral.base}/health`, { signal: AbortSignal.timeout(5000) });
    const healthJson = await health.json();
    check('L06', 'GET /health ⇒ 200', health.status === 200, String(health.status));
    check(
      'L06',
      'GET /health declara probed/source/mode (AF-1)',
      healthJson.probed === true && healthJson.source === 'live' && healthJson.mode === 'REAL',
    );
    check(
      'L06',
      'GET /health publica la taxonomía de 6 categorías',
      Array.isArray(healthJson.taxonomy) && healthJson.taxonomy.length === 6,
    );

    for (const testCase of taxonomy.HARNESS_CASES) {
      const live = await postClassify(ephemeral.base, { text: testCase.text, requestId: `harness-${testCase.id}` });
      const jsonValid = live.json !== null && typeof live.json === 'object';
      check('L06', `POST /classify ${testCase.id} ⇒ HTTP 200`, live.status === 200, String(live.status));
      check(
        'L06',
        `${testCase.id} JSON íntegro (category+urgency+confidence)`,
        jsonValid &&
          taxonomy.isLeadCategory(live.json.category) &&
          taxonomy.isLeadUrgency(live.json.urgency) &&
          typeof live.json.confidence === 'number',
        jsonValid ? JSON.stringify({ category: live.json.category, urgency: live.json.urgency, confidence: live.json.confidence }) : 'sin JSON',
      );
      check('L06', `${testCase.id} cuerpo JSON puro (sin residuos)`, live.text.trim().startsWith('{') && live.text.trim().endsWith('}'));
      check('L07', `${testCase.id} latencia end-to-end ≤ 500 ms`, live.latencyMs <= 500, `${live.latencyMs}ms`);
      check(
        'L08',
        `${testCase.id} modo de inferencia declarado`,
        jsonValid && taxonomy.CLASSIFIER_MODES.includes(live.json.inferenceMode),
        jsonValid ? `${live.json.inferenceMode} reason=${live.json.fallbackReason}` : 'sin JSON',
      );
    }

    const badJson = await fetch(`${ephemeral.base}/classify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{no-es-json',
      signal: AbortSignal.timeout(5000),
    });
    check('L11', 'cuerpo no-JSON ⇒ 400 (default-deny)', badJson.status === 400, String(badJson.status));

    const noText = await postClassify(ephemeral.base, { foo: 'bar' });
    check('L11', 'sin campo text ⇒ 400', noText.status === 400, String(noText.status));

    const unknownRoute = await fetch(`${ephemeral.base}/admin/pagar`, { method: 'POST', signal: AbortSignal.timeout(5000) });
    check('L11', 'ruta inexistente ⇒ 404 (cero superficie de mutación)', unknownRoute.status === 404, String(unknownRoute.status));
  } finally {
    await ephemeral.close();
  }

  /* ── L09 · CADENA COMPLETA CON OLLAMA AUSENTE ──────────────────────────── */
  const cleanText = 'necesito una serenata para un aniversario';
  const chain = await service.classifyLead(cleanText);
  check(
    'L09',
    'Ollama ausente ⇒ etiqueta válida con fallback declarado',
    taxonomy.isLeadCategory(chain.category) && taxonomy.isLeadUrgency(chain.urgency) && chain.mode === 'HEURISTIC_FALLBACK',
    `${chain.category}/${chain.urgency} ${chain.fallbackReason}`,
  );
  check('L09', 'el fallback explica el motivo (no hay verde por defecto)', typeof chain.fallbackReason === 'string' && chain.fallbackReason.length > 0);

  /* ── L10 · CERO PII EN EL LOG ──────────────────────────────────────────── */
  const marker = `PII-MARKER-${Date.now()}`;
  await service.classifyLead(`${cleanText} ${marker}`);
  const logContent = fs.existsSync(service.LOG_FILE) ? fs.readFileSync(service.LOG_FILE, 'utf8') : '';
  check('L10', 'el log de estado existe en logs/local_ai_status.log', fs.existsSync(service.LOG_FILE), service.LOG_FILE);
  check('L10', 'el texto del lead NO aparece en el log', logContent.length > 0 && !logContent.includes(marker));
  check('L10', 'el log no contiene teléfonos E.164', !/\+34\d{9}/.test(logContent));

  /* ── L11 · HIGIENE DE SEGURIDAD DEL CÓDIGO ─────────────────────────────── */
  const serviceSource = sources.service;
  check('L11', 'bind loopback 127.0.0.1', /BIND_HOST\s*=\s*'127\.0\.0\.1'/.test(serviceSource));
  check(
    'L11',
    'AbortController de 8 s (INV-17)',
    /OLLAMA_TIMEOUT_MS\s*=\s*8000/.test(serviceSource) && serviceSource.includes('controller.abort()'),
  );
  check('L11', 'techo de cuerpo 4 KB', /MAX_TEXT_BYTES\s*=\s*4096/.test(serviceSource));
  check('L11', "format: 'json' en la llamada a /api/generate", /format:\s*'json'/.test(serviceSource));
  check('L11', 'temperature 0.0 en las opciones de inferencia', /temperature:\s*0\.0/.test(serviceSource));
  check('L11', 'el microservicio no toca Prisma ni Stripe', !/prisma|stripe/i.test(serviceSource));

  if (sources.launcher !== null) {
    check('L11', 'el .bat sonda el puerto 11434', sources.launcher.includes('11434'));
    check('L11', 'el .bat registra en logs\\local_ai_status.log', /local_ai_status\.log/i.test(sources.launcher));
    check('L11', 'el .bat levanta lead_classifier_local.cjs', sources.launcher.includes('lead_classifier_local.cjs'));
  }
}

async function main() {
  /* ── L01 · FICHEROS EN DISCO ───────────────────────────────────────────── */
  const files = {
    modelfile: 'scripts/local_ai/Modelfile.classifier',
    service: 'scripts/local_ai/lead_classifier_local.cjs',
    taxonomy: 'scripts/local_ai/lead_taxonomy.cjs',
    launcher: 'scripts/local_ai/run_ollama_engine.bat',
  };
  const sources = {};
  for (const [key, relative] of Object.entries(files)) {
    const content = readIfExists(relative);
    sources[key] = content;
    check('L01', `${relative} existe en disco`, content !== null);
  }

  if (sources.service === null || sources.taxonomy === null) {
    process.stdout.write('FATAL: falta el módulo del motor local (microservicio o taxonomía).\n');
    process.exit(2);
  }

  const taxonomy = require(path.join(ROOT, 'scripts', 'local_ai', 'lead_taxonomy.cjs'));
  const service = require(path.join(ROOT, 'scripts', 'local_ai', 'lead_classifier_local.cjs'));

  /* ── L02 · MODELEFILE ──────────────────────────────────────────────────── */
  if (sources.modelfile !== null) {
    const modelfile = sources.modelfile;
    check('L02', 'FROM qwen2.5:3b-instruct', /^FROM\s+qwen2\.5:3b-instruct\s*$/m.test(modelfile));
    check('L02', 'PARAMETER temperature 0.0', /^PARAMETER\s+temperature\s+0\.0\s*$/m.test(modelfile));
    check('L02', 'SYSTEM declara las 6 categorías', taxonomy.LEAD_CATEGORIES.every((cat) => modelfile.includes(cat)));
    check('L02', 'SYSTEM declara ALTA|MEDIA|BAJA', ['ALTA', 'MEDIA', 'BAJA'].every((u) => modelfile.includes(u)));
  }

  /* ── L03 · TAXONOMÍA CANÓNICA ──────────────────────────────────────────── */
  const EXPECTED_CATEGORIES = [
    'B2C_MARIACHI_BODA',
    'B2C_SERENATA',
    'B2G_AYUNTAMIENTO_LCSP',
    'VIMUME_SENIOR',
    'PROVEEDOR_ALIANZA',
    'CURIOSO_SPAM',
  ];
  check(
    'L03',
    '6 categorías exactas',
    JSON.stringify([...taxonomy.LEAD_CATEGORIES]) === JSON.stringify(EXPECTED_CATEGORIES),
  );
  check(
    'L03',
    '3 urgencias exactas (ALTA/MEDIA/BAJA)',
    JSON.stringify([...taxonomy.LEAD_URGENCIES]) === '["ALTA","MEDIA","BAJA"]',
  );
  check(
    'L03',
    'modos de inferencia declarados (LOCAL_LLM + HEURISTIC_FALLBACK)',
    taxonomy.CLASSIFIER_MODES.includes('LOCAL_LLM') && taxonomy.CLASSIFIER_MODES.includes('HEURISTIC_FALLBACK'),
  );

  /* ── L04 · LOS 4 CASOS SINTÉTICOS ──────────────────────────────────────── */
  for (const testCase of taxonomy.HARNESS_CASES) {
    const startedAt = Date.now();
    const result = service.classifyHeuristic(testCase.text);
    const elapsed = Date.now() - startedAt;
    check(
      'L04',
      `${testCase.id} ⇒ ${testCase.expect}`,
      result.category === testCase.expect,
      `obtenido=${result.category} reason=${result.reason} ${elapsed}ms`,
    );
    check('L04', `${testCase.id} urgencia válida`, taxonomy.isLeadUrgency(result.urgency), result.urgency);
    check(
      'L04',
      `${testCase.id} confianza en 0.0-1.0`,
      result.confidence >= 0 && result.confidence <= 1,
      String(result.confidence),
    );
  }
  check('L04', 'el arnés declara exactamente 4 casos', taxonomy.HARNESS_CASES.length === 4, String(taxonomy.HARNESS_CASES.length));

  /* ── L05 · CONTRATO JSON DE TODA ETIQUETA HEURÍSTICA ───────────────────── */
  const probes = [
    '',
    'necesito una serenata para el cumpleaños de mi madre',
    'somos una finca de bodas y queremos ser proveedor homologado',
    'presupuesto para el ayuntamiento por contratación menor',
    'texto absolutamente neutro sin señal alguna',
  ];
  for (const probe of probes) {
    const result = service.classifyHeuristic(probe);
    const valid = taxonomy.isLeadCategory(result.category) && taxonomy.isLeadUrgency(result.urgency);
    const json = JSON.stringify({ category: result.category, urgency: result.urgency, confidence: result.confidence });
    check('L05', `etiqueta dentro de contrato · "${probe.slice(0, 28) || '<vacío>'}"`, valid, json);
  }
  check(
    'L05',
    'extractJsonObject tolera bloque de código markdown',
    service.extractJsonObject('```json\n{"category":"B2C_SERENATA"}\n```')?.category === 'B2C_SERENATA',
  );
  check('L05', 'extractJsonObject devuelve null ante basura', service.extractJsonObject('no hay json aquí') === null);
  check('L05', 'clampConfidence acota fuera de rango', taxonomy.clampConfidence(7) === 1 && taxonomy.clampConfidence(-3) === 0);

  await runLiveBlocks(service, taxonomy, sources);

  /* ── VEREDICTO ─────────────────────────────────────────────────────────── */
  const verdict = failures === 0 ? 'PASS' : 'FAIL';
  if (JSON_MODE) {
    process.stdout.write(
      `${JSON.stringify({ harness: 'verify_local_classifier', verdict, checks, failures, failed }, null, 2)}\n`,
    );
  } else {
    process.stdout.write('\n═══════════════════════════════════════════════════════════════\n');
    process.stdout.write(` LOCAL_AI_HARNESS=${verdict} checks=${checks} failures=${failures}\n`);
    process.stdout.write('═══════════════════════════════════════════════════════════════\n');
    for (const item of failed) process.stdout.write(`   · ${item}\n`);
  }
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  process.stdout.write(`FATAL: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(2);
});
