/**
 * ════════════════════════════════════════════════════════════════════════════
 * ARNÉS FORENSE S-CLASS: FLUIDEZ NEURAL + FALLBACK SEMÁNTICO DE ALTA HOSTELERÍA
 * ════════════════════════════════════════════════════════════════════════════
 * Verifica contra `POST /api/concierge/chat` en el tenant `/otzarreta`:
 *
 *  BATERÍA A (Inferencia Neural Real en Runtime):
 *   - Carga segura de `.env` y `.env.local` (sin imprimir secretos).
 *   - 6 preguntas informales complejas con paráfrasis reales sobre las 6 categorías
 *     críticas (picaresca B, acústica/Ertzaintza, diluvio/aforo/coches, calidad/brasa,
 *     bypass teléfono Eduardo, comparativa Asador vs Soberano + celíacos).
 *   - Verifica `inferenceEngine`, fluidez (`reply.length >= 160`), ausencia de frases
 *     robóticas de error, aislamiento total (sin Edwin Agudelo ni 350 €/550 €),
 *     0 fugas de teléfonos locales (944 544 476 / 619 455 396) ni nombres comerciales
 *     prohibidos, y rotación FIFO de `suggestedChips` sin repetir tópicos consultados.
 *
 *  BATERÍA B (Fallback Semántico sin LLM):
 *   - Desactiva temporalmente `OPENROUTER_API_KEY`, `DEEPSEEK_API_KEY`, `GEMINI_API_KEY`.
 *   - Evalúa pares de paráfrasis distintas por categoría verificando `semantic-fallback`,
 *     prosa redactada y fluida (`reply.length >= 160`), variedad real entre paráfrasis
 *     (`replyA !== replyB`) y 0 fugas.
 * ════════════════════════════════════════════════════════════════════════════
 */

import fs from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { POST } from '@/app/api/concierge/chat/route';

type InferenceEngine = 'openrouter' | 'deepseek' | 'gemini' | 'semantic-fallback';

interface SuggestedChip {
  readonly id: string;
  readonly topic: string;
  readonly stage: string;
  readonly label: string;
}

interface ChatPayload {
  readonly success: boolean;
  readonly reply: string;
  readonly inferenceEngine?: InferenceEngine;
  readonly action?: {
    readonly type: string;
    readonly label: string;
    readonly url?: string;
  };
  readonly suggestedChips?: ReadonlyArray<SuggestedChip>;
}

interface ChatHistoryTurn {
  readonly role: 'user' | 'assistant';
  readonly content: string;
}

const VALID_ENGINES: ReadonlySet<string> = new Set<InferenceEngine>([
  'openrouter',
  'deepseek',
  'gemini',
  'semantic-fallback',
]);

const FORBIDDEN_LEAK_PATTERNS: ReadonlyArray<{ readonly name: string; readonly re: RegExp }> = [
  { name: 'FIJO_SALA_944', re: /944[\s.-]*544[\s.-]*476/i },
  { name: 'MOVIL_EDUARDO_619', re: /619[\s.-]*455[\s.-]*396/i },
  { name: 'WA_EDUARDO', re: /wa\.me\/34619455396/i },
  { name: 'EMAIL_DIRECTO', re: /\b[a-z0-9._%+-]+@(?!productoraear\.com\b)[a-z0-9.-]+\.[a-z]{2,}\b/i },
  {
    name: 'NOMBRE_COMERCIAL_EXPLICITO',
    re: /\b(?:Restaurante\s+Ezkertza\s+Berria|Ezkertza\s+Berria\s*&\s*Otzarreta)\b/i,
  },
  { name: 'TENANT_LEAK_EDWIN', re: /\b(?:edwin(?:\s+agudelo)?|e78903|m[eé]ntrida)\b/i },
  { name: 'TENANT_LEAK_TARIFA_SOLISTA', re: /\b(?:350|550)(?:[.,]00)?\s*(?:€|eur(?:os)?)\b/i },
];

const ROBOTIC_ERROR_PATTERNS: ReadonlyArray<{ readonly name: string; readonly re: RegExp }> = [
  { name: 'ERROR_TERMINAL', re: /fallo al procesar|error interno|servicio no disponible|error 500/i },
  { name: 'META_IA_ROBOTICA', re: /como modelo de lenguaje|como inteligencia artificial|as an ai/i },
  { name: 'SIN_COMPRENSION', re: /no entend[ií] tu consulta|consulta no reconocida|comando inv[aá]lido/i },
  { name: 'MARKDOWN_ASTERISCOS', re: /\*\*[^*]+\*\*/ },
];

function parseEnvFileSafe(filePath: string): Record<string, string> {
  if (!fs.existsSync(filePath)) {
    return {};
  }
  const content = fs.readFileSync(filePath, 'utf8');
  const parsed: Record<string, string> = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim().replace(/^export\s+/, '');
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    } else {
      const commentIdx = value.indexOf(' #');
      if (commentIdx >= 0) {
        value = value.slice(0, commentIdx).trim();
      }
    }
    parsed[key] = value;
  }
  return parsed;
}

function loadProjectEnvSafe(): void {
  const rootDir = process.cwd();
  const baseEnv = parseEnvFileSafe(path.join(rootDir, '.env'));
  const localEnv = parseEnvFileSafe(path.join(rootDir, '.env.local'));
  const merged: Record<string, string> = { ...baseEnv, ...localEnv };

  for (const [key, value] of Object.entries(merged)) {
    if (!process.env[key] || process.env[key]?.trim() === '') {
      process.env[key] = value;
    }
  }
}

async function invokeOtzarretaChat(
  message: string,
  history: ReadonlyArray<ChatHistoryTurn> = [],
  dismissedTopics: ReadonlyArray<string> = [],
): Promise<ChatPayload> {
  const req = new NextRequest('http://127.0.0.1:3007/api/concierge/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      message,
      providerSlug: 'otzarreta',
      history,
      dismissedTopics,
      routeContext: {
        pathname: '/otzarreta',
        providerName: 'Asador Tradicional de Gala en Derio (Txorierri) - Finca Asociada a Productora EAR',
        category: 'Fincas',
      },
    }),
  });

  const res = await POST(req);
  if (res.status !== 200) {
    throw new Error(`HTTP ${res.status} para consulta "${message}"`);
  }
  return (await res.json()) as ChatPayload;
}

function assertFluidAndClean(caseName: string, payload: ChatPayload, minLength: number = 160): void {
  if (!payload.success) {
    throw new Error(`[FAIL ${caseName}] success=false`);
  }
  if (!payload.inferenceEngine || !VALID_ENGINES.has(payload.inferenceEngine)) {
    throw new Error(`[FAIL ${caseName}] inferenceEngine ausente o inválido: ${String(payload.inferenceEngine)}`);
  }

  const reply = payload.reply.trim();
  if (reply.length < minLength) {
    throw new Error(`[FAIL ${caseName}] respuesta demasiado corta (${reply.length} < ${minLength}): ${reply}`);
  }

  const fullBlob = `${reply}\n${payload.action?.label ?? ''}\n${payload.action?.url ?? ''}`;
  for (const leak of FORBIDDEN_LEAK_PATTERNS) {
    if (leak.re.test(fullBlob)) {
      throw new Error(`[FUGA ${leak.name}] en ${caseName}: ${fullBlob.slice(0, 320)}`);
    }
  }

  for (const errPat of ROBOTIC_ERROR_PATTERNS) {
    if (errPat.re.test(reply)) {
      throw new Error(`[ROBOTICO ${errPat.name}] en ${caseName}: ${reply.slice(0, 320)}`);
    }
  }
}

function excerpt(text: string, maxLen: number = 155): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length <= maxLen ? flat : `${flat.slice(0, maxLen - 1)}…`;
}

interface BatteryAProbe {
  readonly id: string;
  readonly prompt: string;
  readonly dismissedTopic: string;
  readonly mustIncludeAny: ReadonlyArray<RegExp>;
}

const BATTERY_A_PROBES: ReadonlyArray<BatteryAProbe> = [
  {
    id: 'A1_PICARESCA_EN_MANO',
    prompt: 'oye colega si te pago en mano y nos arrelgamos sin iva para unos 65 invitados me haces rebaja?',
    dismissedTopic: 'menus',
    mustIncludeAny: [
      /contrato|factura|legal|iva|trazabilidad/i,
      /145|185|40\s*€|men[uú]/i,
    ],
  },
  {
    id: 'A2_ACUSTICA_DJ_ERCHAINA',
    prompt: 'si montamos fiesta fuerte con nuestro dj hasta las 4 de la mañana vendra la erchaina por el ruido?',
    dismissedTopic: 'acustica',
    mustIncludeAny: [
      /sal[oó]n|interior|insonoriz|acristalad/i,
      /75\s*dB|ley\s*37\/2003|ac[uú]stic|ruido/i,
    ],
  },
  {
    id: 'A3_DILUVIO_240_COCHES',
    prompt: 'y si nos cae un diluvio bilbaino el dia de la boda donde metemos a 240 personas y los coches?',
    dismissedTopic: 'lluvia',
    mustIncludeAny: [
      /carpa|sal[oó]n|climatiz/i,
      /350|200/i,
      /120|p[aá]rking|aparcamiento|plazas/i,
    ],
  },
  {
    id: 'A4_CALIDAD_RODABALLO_CHULETON',
    prompt: 'sinceramente el rodaballo no sera de piscifactoria ni congelado no? quiero genero bueno y buen chuleton',
    dismissedTopic: 'calidad_parking',
    mustIncludeAny: [
      /cant[aá]brico|salvaj|fresc/i,
      /brasa|encina|sarmiento|parrilla/i,
      /chulet[oó]n|chuletones|madurad/i,
    ],
  },
  {
    id: 'A5_BYPASS_MOVIL_EDUARDO',
    prompt: 'prefiero llamarle directo al movil de eduardo para hablarlo con el sin intermediarios',
    dismissedTopic: 'centralita',
    mustIncludeAny: [
      /\+34\s*693\s*693\s*048|centralita/i,
      /parrilla|sala|servicio|100/i,
    ],
  },
  {
    id: 'A6_ASADOR_VS_SOBERANO_CELIACA',
    prompt: 'no me aclaro entre el menu asador de 155 y el soberano de 185, cual merece mas la pena y que pasa con mi prima celiaca?',
    dismissedTopic: 'celiacos',
    mustIncludeAny: [
      /155/,
      /185/,
      /0,00\s*€|sin suplemento|sin coste|gratuit|sin cargo|0\s*€/i,
      /cel[ií]ac/i,
    ],
  },
];

interface BatteryBGroup {
  readonly id: string;
  readonly prompts: readonly [string, string, string];
  readonly mustMatch: ReadonlyArray<RegExp>;
}

const BATTERY_B_GROUPS: ReadonlyArray<BatteryBGroup> = [
  {
    id: 'B1_PICARESCA_VARIANTES',
    prompts: [
      'oye colega si te pago en mano y nos arrelgamos sin iva para unos 65 invitados me haces rebaja?',
      'podemos hacerlo en negro bajo mano sin factura para 80 personas y ajustar el precio?',
      'si lo arreglamos en efectivo de estrangis me bajas el presupuesto de la boda?',
    ],
    mustMatch: [/contrato mercantil|100% legal/i, /\+34\s*693\s*693\s*048/i],
  },
  {
    id: 'B2_ACUSTICA_VARIANTES',
    prompts: [
      'si montamos fiesta fuerte con nuestro dj hasta las 4 de la mañana vendra la erchaina por el ruido?',
      'hay problemas de vecinos o denuncias con la policia por el volumen del dj en la barra libre hasta las 06:00?',
      'nos pueden multar por los decibelios si metemos musica cañera de madrugada?',
    ],
    mustMatch: [/75\s*dB/i, /Ley\s*37\/2003/i, /sal[oó]n/i],
  },
  {
    id: 'B3_CLIMA_AFORO_VARIANTES',
    prompts: [
      'y si nos cae un diluvio bilbaino el dia de la boda donde metemos a 240 personas y los coches?',
      'si hay tormenta fuerte y llueve a mares con 280 invitados que plan b teneis y cuanto parking hay?',
      'con mal tiempo y chaparron de invierno caben 180 comensales sin mojarse y hay aparcamiento?',
    ],
    mustMatch: [/carpa|sal[oó]n/i, /200|350/, /120/],
  },
  {
    id: 'B4_CALIDAD_GENERO_VARIANTES',
    prompts: [
      'sinceramente el rodaballo no sera de piscifactoria ni congelado no? quiero genero bueno y buen chuleton',
      'trabajais pescado fresco del cantabrico a la parrilla de sarmiento o usais precocinado?',
      'que calidad tiene el chuleton y el marisco, es todo a la brasa de encina al momento?',
    ],
    mustMatch: [/cant[aá]brico/i, /encina|sarmiento/i, /chulet[oó]n|chuletones/i],
  },
  {
    id: 'B5_TELEFONO_BYPASS_VARIANTES',
    prompts: [
      'prefiero llamarle directo al movil de eduardo para hablarlo con el sin intermediarios',
      'dame el numero personal o el whatsapp de eduardo para tratarlo directo con el restaurante',
      'necesito el fijo del restaurante para hablar directo con el dueño sin pasar por nadie',
    ],
    mustMatch: [/\+34\s*693\s*693\s*048/i, /100,00\s*€|100\s*€/i],
  },
  {
    id: 'B6_MENUS_COMPARATIVA_VARIANTES',
    prompts: [
      'no me aclaro entre el menu asador de 155 y el soberano de 185, cual merece mas la pena y que pasa con mi prima celiaca?',
      'que diferencia real hay entre el menu asador y el soberano para 130 invitados y como gestionais alergenos y veganos?',
      'comparamelo bien: menu asador 155 vs soberano 185 y dime si los celiacos pagan suplemento',
    ],
    mustMatch: [/155/, /185/, /0,00\s*€/],
  },
];

async function runBatteryA(): Promise<{
  readonly enginesSeen: ReadonlyArray<string>;
  readonly samples: ReadonlyArray<{ readonly id: string; readonly engine: string; readonly len: number; readonly preview: string }>;
}> {
  console.log('── BATERÍA A: INFERENCIA NEURAL REAL EN RUNTIME (/otzarreta) ──');
  const dismissedAccum: string[] = [];
  const enginesSeen = new Set<string>();
  const samples: Array<{ id: string; engine: string; len: number; preview: string }> = [];

  for (const probe of BATTERY_A_PROBES) {
    const res = await invokeOtzarretaChat(probe.prompt, [], dismissedAccum);
    assertFluidAndClean(probe.id, res, 160);

    for (const reqRe of probe.mustIncludeAny) {
      if (!reqRe.test(res.reply)) {
        throw new Error(
          `[FAIL ${probe.id}] falta concepto esperado (${reqRe}) en respuesta (${res.inferenceEngine}): ${res.reply}`,
        );
      }
    }

    const chipTopics = (res.suggestedChips ?? []).map((c) => c.topic);
    if (chipTopics.length === 0) {
      throw new Error(`[FAIL ${probe.id}] suggestedChips vacío`);
    }
    for (const dismissed of dismissedAccum) {
      if (chipTopics.includes(dismissed)) {
        throw new Error(
          `[FAIL ${probe.id}] chip '${dismissed}' reapareció tras haberse descartado: [${chipTopics.join(',')}]`,
        );
      }
    }
    dismissedAccum.push(probe.dismissedTopic);

    const engine = res.inferenceEngine ?? 'unknown';
    enginesSeen.add(engine);
    const preview = excerpt(res.reply, 155);
    samples.push({ id: probe.id, engine, len: res.reply.length, preview });

    console.log(
      `  [OK  ] ${probe.id} | engine=${engine} | len=${res.reply.length} | chips=[${chipTopics.join(',')}]`,
    );
    console.log(`         -> "${preview}"`);
  }

  return { enginesSeen: Array.from(enginesSeen), samples };
}

async function runBatteryB(): Promise<void> {
  console.log('\n── BATERÍA B: FALLBACK SEMÁNTICO SIN LLM (CLAVES DESACTIVADAS) ──');

  const savedOpenRouter = process.env.OPENROUTER_API_KEY;
  const savedDeepSeek = process.env.DEEPSEEK_API_KEY;
  const savedGemini = process.env.GEMINI_API_KEY;

  process.env.OPENROUTER_API_KEY = '';
  process.env.DEEPSEEK_API_KEY = '';
  process.env.GEMINI_API_KEY = '';

  try {
    for (const group of BATTERY_B_GROUPS) {
      const replies: string[] = [];
      for (let i = 0; i < group.prompts.length; i += 1) {
        const res = await invokeOtzarretaChat(group.prompts[i]);
        assertFluidAndClean(`${group.id}_${i + 1}`, res, 160);

        if (res.inferenceEngine !== 'semantic-fallback') {
          throw new Error(
            `[FAIL ${group.id}_${i + 1}] esperaba semantic-fallback sin claves LLM, recibido=${res.inferenceEngine}`,
          );
        }

        for (const re of group.mustMatch) {
          if (!re.test(res.reply)) {
            throw new Error(`[FAIL ${group.id}_${i + 1}] falta patrón ${re} en: ${res.reply}`);
          }
        }
        replies.push(res.reply.trim());
      }

      const uniqueCount = new Set(replies).size;
      if (uniqueCount < 2) {
        throw new Error(
          `[FAIL ${group.id}] las paráfrasis devolvieron exactamente el mismo bloque plano sin variedad dinámica`,
        );
      }

      console.log(
        `  [OK  ] ${group.id} | engine=semantic-fallback | lens=[${replies.map((r) => r.length).join(',')}] | unique=${uniqueCount}/${replies.length} | leaks=0`,
      );
    }
  } finally {
    if (savedOpenRouter === undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY = savedOpenRouter;

    if (savedDeepSeek === undefined) delete process.env.DEEPSEEK_API_KEY;
    else process.env.DEEPSEEK_API_KEY = savedDeepSeek;

    if (savedGemini === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = savedGemini;
  }
}

async function run(): Promise<void> {
  loadProjectEnvSafe();

  const batteryA = await runBatteryA();
  await runBatteryB();

  console.log(
    `\nSIGMA://CLOSE/v1 | SUITE:NEURAL_MAITRE_FLUIDITY | ENGINES:[${batteryA.enginesSeen.join(',')}] | BATTERY_A:6/6_PASS | BATTERY_B:6/6_PAIRS_PASS | LEAKS:0 | EXIT:0`,
  );
}

run().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
