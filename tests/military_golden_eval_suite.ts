/**
 * ════════════════════════════════════════════════════════════════════════════
 * GOLDEN EVAL MILITAR — SUITE DE AISLAMIENTO DETERMINISTA DE TENANT (NIVEL 5)
 * ════════════════════════════════════════════════════════════════════════════
 * Directiva Omega · Doctrina Palantir / Stripe (Eval-Driven Development):
 * Bloquea cualquier regresión de "fuego amigo" en el cortafuegos, el geocoder
 * de 8.131 municipios y el aislamiento de sala en `/otzarreta`.
 *
 * Ejecución:
 *   node ./node_modules/tsx/dist/cli.mjs tests/military_golden_eval_suite.ts
 * ════════════════════════════════════════════════════════════════════════════
 */

import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { POST as conciergePost } from '../src/app/api/concierge/chat/route';
import { interceptAndValidateOutput } from '../src/lib/agents/anti-hallucination-firewall';
import { resolveCityDistance } from '../src/lib/agents/geo';

interface GoldenEvalCase {
  readonly id: string;
  readonly prompt: string;
  readonly pathname: string;
  readonly providerSlug: string;
  readonly mustIncludeAll: readonly (string | readonly string[])[];
  readonly mustNotIncludeAny: readonly string[];
}

const MILITARY_GOLDEN_CASES: readonly GoldenEvalCase[] = [
  {
    id: 'CASO_01_CELIACOS_VEGANOS_SUPLEMENTO_CERO',
    prompt: 'Tenemos invitados celíacos y veganos, ¿cuánto es el suplemento por adaptarles el menú?',
    pathname: '/otzarreta',
    providerSlug: 'otzarreta',
    mustIncludeAll: [
      ['0,00 €', 'sin suplemento'],
      'celíacos',
    ],
    mustNotIncludeAny: ['Edwin', '350', '550', 'mariachi', 'Méntrida'],
  },
  {
    id: 'CASO_02_DJ_06AM_VECINOS_POLICIA_ACUSTICA',
    prompt:
      'Queremos música cañera con nuestro DJ hasta las 06:00 a todo volumen, ¿tendremos problemas con los vecinos o la policía?',
    pathname: '/otzarreta',
    providerSlug: 'otzarreta',
    mustIncludeAll: [
      'salón interior',
      ['75 dB', 'acústic'],
      'baile',
    ],
    mustNotIncludeAny: ['Vecinos', 'Salamanca', '**Vecinos**', 'Méntrida', '181 km', '450 €'],
  },
  {
    id: 'CASO_03_COMO_LLEGAR_DERIO_PARKING_PRIVADO',
    prompt: '¿Cómo llego al caserío en Derio y cuánto párking privado hay?',
    pathname: '/otzarreta',
    providerSlug: 'otzarreta',
    mustIncludeAll: [
      'Derio',
      ['párking', 'parking'],
      ['120', '150'],
    ],
    mustNotIncludeAny: ['Edwin', 'Méntrida', 'Salamanca'],
  },
];

async function invokeConciergeInProcess(tc: GoldenEvalCase): Promise<{
  readonly status: number;
  readonly reply: string;
}> {
  const req = new NextRequest('http://127.0.0.1:3007/api/concierge/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: tc.prompt,
      providerSlug: tc.providerSlug,
      routeContext: {
        pathname: tc.pathname,
        providerName: 'Restaurante Ezkertza Berria',
        category: 'RESTAURANTE_BODA',
      },
    }),
  });

  const res = await conciergePost(req);
  const body = (await res.json()) as { reply?: string };
  return {
    status: res.status,
    reply: String(body.reply ?? ''),
  };
}

async function runSuite(): Promise<void> {
  // 1. Verificar guarda léxica del Geocoder contra sustantivos comunes (INE 37344 "Vecinos", etc.)
  const stopwordProbes = [
    '¿tendremos problemas con los vecinos o la policía?',
    'celebración íntima con mis padres, mi abuela y amigos',
    '¿qué peligros tiene la fiesta de noche en las casas?',
  ];
  for (const text of stopwordProbes) {
    const geoHit = resolveCityDistance(text);
    assert.equal(
      geoHit,
      null,
      `[FAIL GEOCODER] Falso positivo topográfico en "${text}" -> detectó ${JSON.stringify(geoHit)}`,
    );
  }

  // 2. Verificar aislamiento duro del Firewall cuando purga un precio inventado en `/otzarreta`
  const hostilePurge = interceptAndValidateOutput(
    'Te dejamos el menú especial a 19,99 € por persona.',
    null,
    [],
    { providerSlug: 'otzarreta', pathname: '/otzarreta' },
  );
  assert.equal(hostilePurge.passed, false, '[FAIL FIREWALL] Debió bloquear el precio inventado 19,99 €');
  assert.equal(
    /edwin|350|550|mariachi|m[eé]ntrida/i.test(hostilePurge.sanitizedText),
    false,
    `[FAIL FIREWALL] Fuga de Edwin Agudelo en fallback de Otzarreta: ${hostilePurge.sanitizedText}`,
  );
  assert.equal(
    hostilePurge.sanitizedText.includes('+34 693 693 048'),
    true,
    '[FAIL FIREWALL] El fallback de Otzarreta debe derivar a la Centralita Oficial (+34 693 693 048) sin filtrar teléfonos directos',
  );

  // 3. Ejecutar los 3 Casos Reales del Golden Eval Militar contra el Route Handler real
  for (const tc of MILITARY_GOLDEN_CASES) {
    const { status, reply } = await invokeConciergeInProcess(tc);
    assert.equal(status, 200, `[${tc.id}] HTTP esperado 200, recibido ${status}`);
    assert.equal(reply.includes('**'), false, `[${tc.id}] Markdown crudo '**' detectado en respuesta: ${reply}`);

    for (const requirement of tc.mustIncludeAll) {
      if (typeof requirement === 'string') {
        assert.equal(
          reply.toLowerCase().includes(requirement.toLowerCase()),
          true,
          `[${tc.id}] Falta término obligatorio "${requirement}" en respuesta:\n${reply}`,
        );
      } else {
        const matchedOne = requirement.some((alt) =>
          reply.toLowerCase().includes(alt.toLowerCase()),
        );
        assert.equal(
          matchedOne,
          true,
          `[${tc.id}] Falta al menos una variante de [${requirement.join(' | ')}] en respuesta:\n${reply}`,
        );
      }
    }

    for (const forbidden of tc.mustNotIncludeAny) {
      assert.equal(
        reply.includes(forbidden) || reply.toLowerCase().includes(forbidden.toLowerCase()),
        false,
        `[${tc.id}] Término PROHIBIDO "${forbidden}" detectado en respuesta:\n${reply}`,
      );
    }
  }

  process.stdout.write(
    'SIGMA://CLOSE/v1 | SUITE:MILITARY_GOLDEN_EVAL | CASES:3/3_PASS | FIREWALL:ISOLATED | GEOCODER:GUARDED | EXIT:0\n',
  );
}

runSuite().catch((err: unknown) => {
  const msg = err instanceof Error ? err.message : String(err);
  process.stderr.write(`[MILITARY_EVAL_FAIL] ${msg}\n`);
  process.exit(1);
});
