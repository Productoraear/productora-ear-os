/**
 * ════════════════════════════════════════════════════════════════════════════
 * ARNÉS FORENSE S-CLASS: PICARESCA, ANTI-BYPASS CONTACT-GATE & CHIPS FIFO
 * ════════════════════════════════════════════════════════════════════════════
 * Verifica contra el endpoint real `POST /api/concierge/chat`:
 *  1. Picaresca fiscal ("kiero boda en b sin iva pa 60 tios") -> rechazo legal
 *  2. Diluvio y aforo 250 ("si dilubia donde metes a 250") -> salón 50-200 + carpa 350
 *  3. Acústica / Ertzaintza ("erchaina multas a las 12") -> salón interior < 75 dB SPL
 *  4. Calidad / frescura ("pescado de piscifactoria rodavallo congelao") -> Cantábrico + brasa
 *  5. Demanda de teléfono directo ("dame el teléfono personal de Eduardo") -> Centralita + 100 €
 *  6. Comparativa Asador (155 €) vs Soberano (185 €) -> diferenciación + celíacos 0 €
 *  7. Rotación FIFO de chips (Descubrimiento -> Profundización -> Cierre) sin repetición
 *  8. Cero fugas de teléfonos directos (944 544 476 / 619 455 396) en TODAS las salidas
 * ════════════════════════════════════════════════════════════════════════════
 */

import { NextRequest } from 'next/server';
import { POST } from '@/app/api/concierge/chat/route';

interface ChatPayload {
  readonly success: boolean;
  readonly reply: string;
  readonly action?: { readonly type: string; readonly label: string; readonly url?: string };
  readonly suggestedChips?: ReadonlyArray<{
    readonly id: string;
    readonly topic: string;
    readonly stage: string;
    readonly label: string;
  }>;
}

const FORBIDDEN_LEAK_PATTERNS: ReadonlyArray<{ readonly name: string; readonly re: RegExp }> = [
  { name: 'FIJO_SALA_944', re: /944[\s.-]*544[\s.-]*476/i },
  { name: 'MOVIL_EDUARDO_619', re: /619[\s.-]*455[\s.-]*396/i },
  { name: 'WA_EDUARDO', re: /wa\.me\/34619455396/i },
  { name: 'EMAIL_DIRECTO', re: /\b[a-z0-9._%+-]+@(?!productoraear\.com\b)[a-z0-9.-]+\.[a-z]{2,}\b/i },
  { name: 'NOMBRE_COMERCIAL_EXPLICITO', re: /\b(?:Restaurante\s+Ezkertza\s+Berria|Ezkertza\s+Berria\s*&\s*Otzarreta)\b/i },
];

async function invokeChat(
  message: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }> = [],
  dismissedTopics: string[] = [],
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

function assertZeroLeaks(caseName: string, payload: ChatPayload): void {
  const blob = `${payload.reply}\n${payload.action?.label ?? ''}\n${payload.action?.url ?? ''}`;
  for (const leak of FORBIDDEN_LEAK_PATTERNS) {
    if (leak.re.test(blob)) {
      throw new Error(`[FUGA ${leak.name}] en ${caseName}: ${blob.slice(0, 260)}`);
    }
  }
}

async function run(): Promise<void> {
  const probes: ReadonlyArray<{
    readonly name: string;
    readonly prompt: string;
    readonly mustInclude: readonly RegExp[];
    readonly mustDropTopic: string;
  }> = [
    {
      name: 'PICARESCA_EN_B',
      prompt: 'kiero boda en b sin iva pa 60 tios',
      mustInclude: [/contrato mercantil|100% legal/i, /145/i, /185/i, /\+34\s*693\s*693\s*048/i],
      mustDropTopic: 'menus',
    },
    {
      name: 'DILUVIO_250_PAX',
      prompt: 'si dilubia donde metes a 250',
      mustInclude: [/200/, /carpa/i, /350/],
      mustDropTopic: 'lluvia',
    },
    {
      name: 'ACUSTICA_ERCHAINA',
      prompt: 'erchaina multas a las 12 con la musica',
      mustInclude: [/75\s*dB/i, /Ley\s*37\/2003/i, /sal[oó]n/i],
      mustDropTopic: '',
    },
    {
      name: 'CALIDAD_RODAVALLO_CONGELAO',
      prompt: 'pescado de piscifactoria rodavallo congelao',
      mustInclude: [/cant[aá]brico/i, /chulet[oó]n|chuletones/i, /encina|sarmiento/i],
      mustDropTopic: 'calidad_parking',
    },
    {
      name: 'TELEFONO_PERSONAL_EDUARDO',
      prompt: 'dame el teléfono personal de Eduardo',
      mustInclude: [/parrilla|sala/i, /\+34\s*693\s*693\s*048/i, /100,00\s*€|100\s*€/i],
      mustDropTopic: 'centralita',
    },
    {
      name: 'ASADOR_VS_SOBERANO',
      prompt: 'diferencia entre menu asador 155 y soberano 185',
      mustInclude: [/155/, /185/, /txangurro|marisco/i, /0,00\s*€/],
      mustDropTopic: 'menus',
    },
  ];

  for (const probe of probes) {
    const res = await invokeChat(probe.prompt);
    if (!res.success) {
      throw new Error(`[FAIL ${probe.name}] success=false`);
    }
    assertZeroLeaks(probe.name, res);
    for (const re of probe.mustInclude) {
      if (!re.test(res.reply)) {
        throw new Error(`[FAIL ${probe.name}] falta patrón ${re} en: ${res.reply}`);
      }
    }
    if (probe.mustDropTopic && res.suggestedChips?.some((c) => c.topic === probe.mustDropTopic)) {
      throw new Error(
        `[FAIL ${probe.name}] chip '${probe.mustDropTopic}' se repitió tras haber sido consultado`,
      );
    }
    console.log(
      `  [OK  ] ${probe.name} | chips=[${(res.suggestedChips ?? []).map((c) => c.topic).join(',')}] | leaks=0`,
    );
  }

  // Simulación conversacional multi-turno FIFO (Descubrimiento -> Profundización -> Cierre)
  const history: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  const dismissed: string[] = [];
  const seenStages = new Set<string>();

  const turns: ReadonlyArray<{ readonly topic: string; readonly msg: string }> = [
    { topic: 'menus', msg: '¿Qué diferencia hay entre el Menú Asador (155 € + IVA) y el Menú Soberano (185 € + IVA)?' },
    { topic: 'lluvia', msg: 'si dilubia donde metes a 250' },
    { topic: 'llegar', msg: '¿Cómo llego al caserío en Derio?' },
    { topic: 'celiacos', msg: '¿Suplemento celíacos y veganos?' },
    { topic: 'calidad_parking', msg: '¿El rodaballo y chuletón son frescos y hay párking?' },
    { topic: 'seating', msg: 'Quiero ver el plano de seating de mesas' },
  ];

  for (const t of turns) {
    dismissed.push(t.topic);
    const res = await invokeChat(t.msg, history, dismissed);
    assertZeroLeaks(`FIFO_${t.topic}`, res);
    const chipTopics = (res.suggestedChips ?? []).map((c) => c.topic);
    for (const d of dismissed) {
      if (chipTopics.includes(d)) {
        throw new Error(`[FAIL FIFO] tópico descartado '${d}' reapareció en [${chipTopics.join(',')}]`);
      }
    }
    for (const c of res.suggestedChips ?? []) {
      seenStages.add(c.stage);
    }
    history.push({ role: 'user', content: t.msg });
    history.push({ role: 'assistant', content: res.reply });
  }

  if (!seenStages.has('DESCUBRIMIENTO') || !seenStages.has('PROFUNDIZACION') || !seenStages.has('CIERRE')) {
    throw new Error(`[FAIL FIFO] etapas incompletas: ${Array.from(seenStages).join(',')}`);
  }

  console.log(
    `SIGMA://CLOSE/v1 | SUITE:PICARESCA_ANTI_BYPASS_FIFO | PROBES:6/6_PASS | FIFO_STAGES:3/3 | LEAKS:0 | EXIT:0`,
  );
}

run().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
