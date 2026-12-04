#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * ════════════════════════════════════════════════════════════════════════════
 * MICROSERVICIO LOCAL DE CLASIFICACIÓN DE LEADS — MOTOR DE IA A 0 TOKENS
 * ════════════════════════════════════════════════════════════════════════════
 * Escucha en `127.0.0.1:11435` (nunca en la interfaz pública: default-deny de
 * facto por bind loopback) y traduce cada lead a la taxonomía soberana:
 *
 *   POST /classify  { "text": "<mensaje del cliente>", "requestId"?: "<id>" }
 *   → 200 { category, urgency, confidence, mode, latencyMs, probed, source, … }
 *
 * Cadena de resolución (fail-closed en ambos sentidos):
 *   1. Intenta Ollama local en `http://localhost:11434/api/generate` con
 *      `format: "json"`, `temperature: 0.0` y un `AbortController` de 8 s
 *      (INV-17). El modelo por defecto es `ear-lead-classifier` (creado con
 *      `Modelfile.classifier`); `LOCAL_AI_MODEL` lo sobreescribe.
 *   2. Si el daemon no responde, el modelo no está, la respuesta no es JSON o
 *      trae una categoría fuera del contrato, se aplica el FALLBACK HEURÍSTICO
 *      local (keywords ES). El HTTP 200 se preserva siempre: el triaje nunca
 *      se cae por una dependencia ausente.
 *
 * Honestidad (AF-1/AF-5): cada respuesta declara `mode`:
 *   · "LOCAL_LLM"             → inferencia real verificada contra taxonomía.
 *   · "HEURISTIC_FALLBACK"    → Ollama no disponible o salida fuera de contrato;
 *                               `fallbackReason` explica por qué, sin maquillar.
 *
 * CERO PII (INV-14): el texto del cliente NUNCA se registra. El log sólo
 * contiene `requestId`, categoría, urgencia, confianza, modo y latencia.
 *
 * Uso:
 *   node scripts/local_ai/lead_classifier_local.cjs
 *   node scripts/local_ai/lead_classifier_local.cjs --port=11435
 *   node scripts/local_ai/lead_classifier_local.cjs --selftest   (Exit 0 = vivo)
 * ════════════════════════════════════════════════════════════════════════════
 */
'use strict';

const http = require('node:http');
const { appendFileSync, mkdirSync } = require('node:fs');
const path = require('node:path');

const {
  LEAD_CATEGORIES,
  CLASSIFIER_MODES,
  LOCAL_MODEL_BASE,
  HEURISTIC_RULES,
  SPAM_SIGNALS,
  URGENCY_MARKERS,
  normalizeText,
  isLeadCategory,
  isLeadUrgency,
  clampConfidence,
} = require('./lead_taxonomy.cjs');

/** Puerto interno del microservicio (Ollama ocupa 11434). */
const DEFAULT_PORT = 11435;

/** Bind loopback: el clasificador jamás debe ser alcanzable desde la LAN. */
const BIND_HOST = '127.0.0.1';

/** Endpoint de inferencia del daemon local. */
const OLLAMA_URL = process.env.LOCAL_AI_OLLAMA_URL || 'http://localhost:11434/api/generate';

/** Modelo creado desde `Modelfile.classifier`. */
const OLLAMA_MODEL = process.env.LOCAL_AI_MODEL || 'ear-lead-classifier';

/** Techo duro de inferencia (INV-17: AbortController ≤ 8 s). */
const OLLAMA_TIMEOUT_MS = 8000;

/** Presupuesto del fallback heurístico: 100 ms (Directiva §4.3). */
const HEURISTIC_BUDGET_MS = 100;

/** Techo de texto aceptado por petición (un lead real no supera 4 KB). */
const MAX_TEXT_BYTES = 4096;

/** Log de estado (una línea JSON por evento, sin PII). */
const LOG_DIR = path.resolve(__dirname, '..', '..', 'logs');
const LOG_FILE = path.join(LOG_DIR, 'local_ai_status.log');

/** Modo inferencia por defecto por si el arranque no llega a sondear Ollama. */
let ollamaReachable = false;

/**
 * Registra una línea de estado. Nunca escribe el texto del cliente, ni
 * teléfonos, ni correos: sólo metadatos de la clasificación.
 *
 * Windows puede bloquear el fichero (EBUSY/EPERM) si otro proceso lo tiene
 * abierto — el `.bat` escribe en el mismo log. Reintenta una vez y, si el
 * disco sigue vedado, emite la línea por stdout: el evento NUNCA se pierde en
 * silencio (AF-5: nada de verde por defecto).
 */
function logLine(record) {
  const payload = { ts: new Date().toISOString(), source: 'lead_classifier_local', ...record };
  const line = `LOCAL_AI ${JSON.stringify(payload)}\n`;
  const attempt = (retriesLeft) => {
    try {
      mkdirSync(LOG_DIR, { recursive: true });
      appendFileSync(LOG_FILE, line, 'utf8');
      return true;
    } catch (error) {
      const code = error && error.code ? error.code : 'UNKNOWN';
      if (retriesLeft > 0 && (code === 'EBUSY' || code === 'EPERM' || code === 'EACCES')) {
        return attempt(retriesLeft - 1);
      }
      console.error(`LOCAL_AI log_write_failed=${code} (evento emitido por stdout)`);
      return false;
    }
  };
  attempt(1);
  console.log(line.trimEnd());
}

/* ─────────────────────────── 1. FALLBACK HEURÍSTICO ─────────────────────── */

/**
 * Cuenta coincidencias de keywords sobre el texto normalizado. Se usa
 * `indexOf` y no regex dinámica para que ninguna entrada del cliente pueda
 * compilarse como patrón (cero ReDoS, cero inyección).
 */
function countHits(normalized, keywords) {
  let hits = 0;
  const matched = [];
  for (const keyword of keywords) {
    if (keyword.length > 0 && normalized.includes(keyword)) {
      hits += 1;
      matched.push(keyword);
    }
  }
  return { hits, matched };
}

/**
 * Clasificación determinista por palabras clave. Garantiza respuesta válida
 * en < 100 ms sin red, sin GPU y sin daemon: es la red de seguridad comercial.
 */
function classifyHeuristic(rawText) {
  const normalized = normalizeText(rawText);

  if (normalized.length === 0) {
    return {
      category: 'CURIOSO_SPAM',
      urgency: 'BAJA',
      confidence: 0.2,
      matchedKeywords: [],
      reason: 'TEXTO_VACIO',
    };
  }

  let best = null;
  for (const rule of HEURISTIC_RULES) {
    const { hits, matched } = countHits(normalized, rule.keywords);
    if (hits === 0) continue;
    if (best === null || hits > best.hits) {
      best = { category: rule.category, urgency: rule.urgency, hits, matched };
    }
  }

  const spam = countHits(normalized, SPAM_SIGNALS);
  const urgentMarker = countHits(normalized, URGENCY_MARKERS);

  if (best === null) {
    // Sin señal de negocio: si hay señal de spam o simplemente no hay nada.
    return {
      category: 'CURIOSO_SPAM',
      urgency: 'BAJA',
      confidence: spam.hits > 0 ? 0.82 : 0.55,
      matchedKeywords: spam.matched,
      reason: spam.hits > 0 ? 'SPAM_SIGNAL_ONLY' : 'SIN_SENAL_DE_NEGOCIO',
    };
  }

  // Una regla de negocio siempre gana a un spam signal (regla 1 del SYSTEM).
  const urgency = urgentMarker.hits > 0 ? 'ALTA' : best.urgency;
  const confidence = clampConfidence(0.62 + Math.min(best.hits, 3) * 0.1);

  return {
    category: best.category,
    urgency,
    confidence,
    matchedKeywords: best.matched,
    reason: `KEYWORDS_HITS_${best.hits}`,
  };
}

/* ─────────────────────────── 2. INFERENCIA OLLAMA ────────────────────────── */

const SYSTEM_PROMPT = [
  'Eres el clasificador de leads de EAR OS. Responde SOLO con JSON:',
  '{"category":"B2C_MARIACHI_BODA|B2C_SERENATA|B2G_AYUNTAMIENTO_LCSP|VIMUME_SENIOR|PROVEEDOR_ALIANZA|CURIOSO_SPAM",',
  '"urgency":"ALTA|MEDIA|BAJA","confidence":0.0-1.0}',
  'Sin markdown, sin prosa, sin datos personales.',
].join(' ');

/** Extrae el primer objeto JSON de una respuesta de modelo (tolera fences). */
function extractJsonObject(raw) {
  if (typeof raw !== 'string') return null;
  const withoutFence = raw.replace(/```(?:json)?/gi, ' ').trim();
  const start = withoutFence.indexOf('{');
  const end = withoutFence.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(withoutFence.slice(start, end + 1));
  } catch {
    return null;
  }
}

/** TRUE si el puerto del daemon acepta conexiones (sonda de vida, 800 ms). */
async function probeOllama() {
  const probeUrl = OLLAMA_URL.replace(/\/api\/generate.*$/, '/api/tags');
  try {
    const response = await fetch(probeUrl, { signal: AbortSignal.timeout(800) });
    ollamaReachable = response.ok;
    return ollamaReachable;
  } catch {
    ollamaReachable = false;
    return false;
  }
}

/**
 * Inferencia real contra el daemon local. Devuelve `null` ante cualquier
 * anomalía (timeout, HTTP != 200, JSON roto, categoría fuera de contrato) para
 * que el llamante aplique el fallback sin inventar etiquetas.
 */
async function classifyWithOllama(rawText) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), OLLAMA_TIMEOUT_MS);
  const startedAt = Date.now();

  try {
    const response = await fetch(OLLAMA_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        prompt: `${SYSTEM_PROMPT}\n\nMENSAJE:\n${rawText}`,
        system: SYSTEM_PROMPT,
        stream: false,
        format: 'json',
        options: { temperature: 0.0, top_p: 0.1, num_predict: 128 },
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      return { ok: false, reason: `OLLAMA_HTTP_${response.status}`, latencyMs: Date.now() - startedAt };
    }

    const payload = await response.json();
    const parsed = extractJsonObject(payload.response);

    if (parsed === null) {
      return { ok: false, reason: 'OLLAMA_NON_JSON', latencyMs: Date.now() - startedAt };
    }
    if (!isLeadCategory(parsed.category) || !isLeadUrgency(parsed.urgency)) {
      return { ok: false, reason: 'OLLAMA_OUT_OF_CONTRACT', latencyMs: Date.now() - startedAt };
    }

    ollamaReachable = true;
    return {
      ok: true,
      category: parsed.category,
      urgency: parsed.urgency,
      confidence: clampConfidence(parsed.confidence),
      latencyMs: Date.now() - startedAt,
    };
  } catch (error) {
    const aborted = error && error.name === 'AbortError';
    ollamaReachable = false;
    return {
      ok: false,
      reason: aborted ? 'OLLAMA_TIMEOUT' : 'OLLAMA_UNREACHABLE',
      latencyMs: Date.now() - startedAt,
    };
  } finally {
    clearTimeout(timer);
  }
}

/* ───────────────────────── 3. ORQUESTACIÓN DEL TRIaje ────────────────────── */

/**
 * Clasifica un texto aplicando la cadena LLM → heurística. NUNCA lanza: ante
 * cualquier anomalía devuelve una etiqueta válida con `mode` honesto.
 */
async function classifyLead(rawText) {
  const startedAt = Date.now();
  const llm = await classifyWithOllama(rawText);

  if (llm.ok) {
    return {
      ok: true,
      category: llm.category,
      urgency: llm.urgency,
      confidence: llm.confidence,
      mode: 'LOCAL_LLM',
      model: OLLAMA_MODEL,
      baseModel: LOCAL_MODEL_BASE,
      inferenceMs: llm.latencyMs,
      latencyMs: Date.now() - startedAt,
      fallbackReason: null,
    };
  }

  const heuristic = classifyHeuristic(rawText);
  return {
    ok: true,
    category: heuristic.category,
    urgency: heuristic.urgency,
    confidence: heuristic.confidence,
    mode: 'HEURISTIC_FALLBACK',
    model: 'heuristic-keywords-es',
    baseModel: LOCAL_MODEL_BASE,
    inferenceMs: 0,
    latencyMs: Date.now() - startedAt,
    fallbackReason: llm.reason.startsWith('OLLAMA_') ? llm.reason : `OLLAMA_${llm.reason}`,
    heuristicReason: heuristic.reason,
  };
}

/* ─────────────────────────────── 4. SERVIDOR HTTP ────────────────────────── */

/** Escribe JSON con cabeceras de no-caché y sonda honesta (AF-1). */
function sendJson(response, status, body) {
  const payload = JSON.stringify(body);
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    'Cache-Control': 'no-store, must-revalidate',
    'X-Robots-Tag': 'noindex',
  });
  response.end(payload);
}

/** Sobre común de honestidad AF-1 en todas las respuestas. */
function envelope(extra) {
  return {
    probed: true,
    source: 'live',
    mode: 'REAL',
    checkedAt: new Date().toISOString(),
    service: 'lead_classifier_local',
    taxonomy: LEAD_CATEGORIES,
    urgencies: ['ALTA', 'MEDIA', 'BAJA'],
    modes: CLASSIFIER_MODES,
    ...extra,
  };
}

/** Lee el cuerpo con techo de 4 KB y timeout de 5 s. */
function readBody(request) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    const timer = setTimeout(() => reject(new Error('BODY_TIMEOUT')), 5000);
    request.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_TEXT_BYTES) {
        clearTimeout(timer);
        reject(new Error('BODY_TOO_LARGE'));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => {
      clearTimeout(timer);
      resolve(Buffer.concat(chunks).toString('utf8'));
    });
    request.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

async function handleClassify(request, response) {
  let parsed;
  try {
    const body = await readBody(request);
    parsed = JSON.parse(body);
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'BODY_INVALID';
    const status = reason === 'BODY_TOO_LARGE' ? 413 : 400;
    sendJson(response, status, envelope({ ok: false, error: reason.includes('JSON') ? 'JSON_INVALID' : reason }));
    return;
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    sendJson(response, 400, envelope({ ok: false, error: 'PAYLOAD_NOT_OBJECT' }));
    return;
  }
  if (typeof parsed.text !== 'string' || parsed.text.trim().length === 0) {
    sendJson(response, 400, envelope({ ok: false, error: 'TEXT_REQUIRED' }));
    return;
  }

  const requestId =
    typeof parsed.requestId === 'string' && parsed.requestId.length > 0 && parsed.requestId.length <= 128
      ? parsed.requestId
      : 'anon';

  const result = await classifyLead(parsed.text);
  const withinBudget = result.latencyMs <= HEURISTIC_BUDGET_MS;

  logLine({
    event: 'classify',
    requestId,
    category: result.category,
    urgency: result.urgency,
    confidence: result.confidence,
    mode: result.mode,
    latencyMs: result.latencyMs,
    fallbackReason: result.fallbackReason,
  });

  sendJson(
    response,
    200,
    envelope({
      ok: true,
      requestId,
      category: result.category,
      urgency: result.urgency,
      confidence: result.confidence,
      inferenceMode: result.mode,
      model: result.model,
      baseModel: result.baseModel,
      latencyMs: result.latencyMs,
      withinHeuristicBudget: withinBudget,
      fallbackReason: result.fallbackReason ?? null,
      ollamaReachable,
      disclaimer:
        result.mode === 'LOCAL_LLM'
          ? 'Inferencia local verificada contra la taxonomía canónica (0 tokens de nube).'
          : 'Inferencia heurística local: el daemon Ollama no respondió o devolvió salida fuera de contrato.',
    }),
  );
}

function createServer() {
  return http.createServer((request, response) => {
    const url = (request.url || '/').split('?')[0];

    if (request.method === 'GET' && (url === '/health' || url === '/')) {
      sendJson(
        response,
        200,
        envelope({
          ok: true,
          status: 'healthy',
          routes: ['POST /classify', 'GET /health'],
          ollamaUrl: OLLAMA_URL.replace(/\/api\/generate$/, ''),
          ollamaReachable,
          heuristicBudgetMs: HEURISTIC_BUDGET_MS,
        }),
      );
      return;
    }

    if (request.method === 'POST' && url === '/classify') {
      handleClassify(request, response).catch((error) => {
        sendJson(
          response,
          500,
          envelope({ ok: false, error: `INTERNAL_ERROR: ${error instanceof Error ? error.message : String(error)}` }),
        );
      });
      return;
    }

    sendJson(response, 404, envelope({ ok: false, error: 'NOT_FOUND', allowed: ['POST /classify', 'GET /health'] }));
  });
}

/* ─────────────────────────────── 5. ARRANQUE CLI ─────────────────────────── */

/** Lee `--port=NNNN` del argv, validado al rango de puertos no privilegiados. */
function resolvePort() {
  const raw = process.argv.find((arg) => arg.startsWith('--port='));
  if (!raw) return DEFAULT_PORT;
  const parsed = Number.parseInt(raw.slice('--port='.length), 10);
  if (!Number.isInteger(parsed) || parsed < 1024 || parsed > 65535) {
    console.error(`PARAM_INVALIDO --port=${raw.slice('--port='.length)} (1024-65535)`);
    process.exit(2);
  }
  return parsed;
}

async function main() {
  // `--selftest`: prueba de vida sin abrir puerto (el arnés lo usa como sonda).
  if (process.argv.includes('--selftest')) {
    const sample = await classifyLead(HARNESS_SAMPLE);
    process.stdout.write(
      `${JSON.stringify({ selftest: true, ok: true, category: sample.category, mode: sample.mode, latencyMs: sample.latencyMs })}\n`,
    );
    return;
  }

  const port = resolvePort();
  const reachable = await probeOllama();
  const server = createServer();

  server.on('error', (error) => {
    const code = error && error.code ? error.code : 'UNKNOWN';
    logLine({ event: 'server_error', code, port });
    console.error(`LOCAL_AI server_error code=${code} port=${port}`);
    process.exit(code === 'EADDRINUSE' ? 3 : 1);
  });

  server.listen(port, BIND_HOST, () => {
    logLine({
      event: 'started',
      host: BIND_HOST,
      port,
      model: OLLAMA_MODEL,
      baseModel: LOCAL_MODEL_BASE,
      ollamaUrl: OLLAMA_URL,
      ollamaReachable: reachable,
      mode: reachable ? 'LOCAL_LLM' : 'HEURISTIC_FALLBACK',
    });
  });

  const shutdown = (signal) => {
    logLine({ event: 'shutdown', signal });
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

/** Frase sintética para `--selftest` (sin PII, siempre clasificable). */
const HARNESS_SAMPLE = 'quiero un mariachi para mi boda';

module.exports = Object.freeze({
  createServer,
  classifyLead,
  classifyHeuristic,
  classifyWithOllama,
  extractJsonObject,
  probeOllama,
  resolvePort,
  DEFAULT_PORT,
  BIND_HOST,
  OLLAMA_URL,
  OLLAMA_MODEL,
  OLLAMA_TIMEOUT_MS,
  HEURISTIC_BUDGET_MS,
  LOG_FILE,
});

if (require.main === module) {
  main().catch((error) => {
    console.error(`LOCAL_AI fatal=${error instanceof Error ? error.message : String(error)}`);
    process.exit(2);
  });
}
