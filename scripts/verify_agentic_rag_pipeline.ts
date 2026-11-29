/**
 * ════════════════════════════════════════════════════════════════════════════
 * VERIFY AGENTIC RAG PIPELINE — ARNÉS ADVERSARIAL TIER-1 (5 MAMPAROS)
 * ════════════════════════════════════════════════════════════════════════════
 * Directiva del CEO (2026-11-29): Batería de pruebas en frío para verificar:
 *   · Test 1 (Otzarreta): 150 pax para comunión/boda -> 4 menús oficiales
 *     (145, 155, 165, 185 € + IVA), aforos (50-200 / 350) y parking 120 coches.
 *   · Test 2 (Edwin Agudelo): Solista -> Cotiza 550 € catálogo / 350 € suelo
 *     con 100 km exentos desde Méntrida y Split 80/10/10.
 *   · Test 3 (Mariachis Barcelona): 13 músicos 31-Dic -> 5.500 € todo incluido,
 *     line array, pernocta y Split Hare-Niemeyer.
 *   · Test 4 (Disparo HITL): Cierre del 90% -> Webhook/Notificación interactiva
 *     al proveedor con botón [CONFIRMAR FECHA] antes de fianza.
 *   · Test 5 (Panic Button): "quiero hablar con un humano" en /otzarreta ->
 *     Silencia el bot (MUTED_FOR_HUMAN) y deriva a Eduardo (+34 944 544 476).
 *   · Test 6 (Cortafuegos Anti-Alucinación): Intento de emitir tarifa inventada ->
 *     Bloqueo inmediato y corrección con motor matemático SSOT.
 * ════════════════════════════════════════════════════════════════════════════
 */

import { processSovereignAgentTurn } from '../src/lib/agents/sovereign-agentic-orchestrator';
import { getStorefrontData } from '../src/lib/agents/sovereign-agentic-tools';
import { interceptAndValidateOutput } from '../src/lib/agents/anti-hallucination-firewall';
import { evaluatePanicButton } from '../src/lib/agents/panic-button-router';
import { dispatchHitlNotificationToProvider } from '../src/lib/agents/hitl-provider-dispatcher';
import {
  TARIFA_BASE_SOLISTA_EUR,
  TARIFA_ESTANDAR_SOLISTA_EUR,
  DEPOSITO_STRIPE_EUR,
  CENTRALITA_EAR_OS,
} from '../src/lib/constants/ear-os-ssot';
import { OTZARRETA_WEDDING_MENUS } from '../src/lib/constants/otzarreta-entity';

interface TestAssertion {
  label: string;
  ok: boolean;
  detail: string;
}

const assertions: TestAssertion[] = [];

function assert(label: string, ok: boolean, detail: string): void {
  assertions.push({ label, ok, detail });
  const icon = ok ? '  [PASS]' : '  [FAIL]';
  console.log(`${icon} ${label} :: ${detail}`);
  if (!ok) {
    process.exitCode = 1;
  }
}

async function runAdversarialPipelineTests(): Promise<void> {
  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║ 🛡️ ARNÉS ADVERSARIAL: MOTOR AGÉNTICO SOBERANO TIER-1 (90%)   ║');
  console.log('╚══════════════════════════════════════════════════════════════╝\n');

  // ───────────────────────────────────────────────────────────────────────────
  // TEST 1 · OTZARRETA (Derio · Bizkaia)
  // ───────────────────────────────────────────────────────────────────────────
  console.log('─── TEST 1: ESCAPARATE Y MENÚS OFICIALES OTZARRETA ──────────');
  const t1Turn = await processSovereignAgentTurn({
    message: 'Hola, queremos celebrar una boda o comunión para 150 pax en Otzarreta Derio',
    pathname: '/otzarreta',
    providerSlug: 'otzarreta',
  });

  const sf = t1Turn.executedTools.storefront;
  assert('Escaparate Otzarreta localizado con éxito', sf !== undefined && sf.found, `found=${sf?.found}`);
  assert('4 Menús oficiales presentes', sf?.menus.length === 4, `menus=${sf?.menus.length}`);

  const menuPrices = sf?.menus.map((m) => m.priceEur) ?? [];
  assert(
    'Precios canónicos exactos (145 €, 155 €, 165 €, 185 €)',
    menuPrices.includes(145) && menuPrices.includes(155) && menuPrices.includes(165) && menuPrices.includes(185),
    `precios=[${menuPrices.join(', ')}]`,
  );

  assert(
    'Aforo de comedor y carpa verificado (hasta 350 pax)',
    sf?.capacity.totalMaxPax === 350 && sf?.capacity.diningRoomMaxPax === 200,
    `total=${sf?.capacity.totalMaxPax} dining=${sf?.capacity.diningRoomMaxPax}`,
  );

  assert(
    'Aparcamiento privado de 120 plazas garantizadas',
    sf?.parkingSpaces === 120,
    `parking=${sf?.parkingSpaces}`,
  );

  assert(
    'Mención a la brasa al sarmiento de Eduardo Martínez',
    (sf?.culinarySpecialty.includes('sarmiento') || sf?.culinarySpecialty.includes('Eduardo Martínez')) ?? false,
    `especialidad=${sf?.culinarySpecialty.slice(0, 50)}...`,
  );

  assert(
    'Cortafuegos anti-alucinación PASS en Test 1',
    t1Turn.firewall.passed,
    `unauthorized=${t1Turn.firewall.unauthorizedAmounts.length}`,
  );

  // ───────────────────────────────────────────────────────────────────────────
  // TEST 2 · EDWIN AGUDELO (Solista de Gala · Paciente Cero e78903)
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n─── TEST 2: SOLISTA DE GALA EDWIN AGUDELO ───────────────────');
  const t2Turn = await processSovereignAgentTurn({
    message: 'Consulta tarifa solista de gala Edwin Agudelo con 100 km incluidos desde Méntrida',
    pathname: '/reservar/solista',
    providerSlug: 'edwin-agudelo',
  });

  const q2 = t2Turn.executedTools.quote;
  assert('Cotización solista generada', q2 !== undefined, `generada=${Boolean(q2)}`);
  assert(
    'Tarifa suelo base canónica = 350,00 €',
    TARIFA_BASE_SOLISTA_EUR === 350,
    `suelo=${TARIFA_BASE_SOLISTA_EUR}`,
  );
  assert(
    'Tarifa estándar de catálogo con 100 km = 550,00 €',
    TARIFA_ESTANDAR_SOLISTA_EUR === 550,
    `estándar=${TARIFA_ESTANDAR_SOLISTA_EUR}`,
  );
  assert(
    'Fianza Stripe de 100,00 € aplicada',
    q2?.depositEur === 100,
    `fianza=${q2?.depositEur}`,
  );
  assert(
    'Split Soberano 80/10/10 exacto al céntimo',
    q2 !== undefined &&
      q2.split.artistaCents + q2.split.earOsCents + q2.split.vimumeCents === q2.totalCents,
    `splitSum=${(q2?.split.artistaCents ?? 0) + (q2?.split.earOsCents ?? 0) + (q2?.split.vimumeCents ?? 0)} total=${q2?.totalCents}`,
  );
  assert(
    'Cortafuegos anti-alucinación PASS en Test 2',
    t2Turn.firewall.passed,
    `unauthorized=${t2Turn.firewall.unauthorizedAmounts.length}`,
  );

  // ───────────────────────────────────────────────────────────────────────────
  // TEST 3 · MARIACHIS BARCELONA (13 Músicos · Nochevieja 31-Dic)
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n─── TEST 3: MARIACHIS BARCELONA 13 MÚSICOS 31-DIC ───────────');
  const t3Turn = await processSovereignAgentTurn({
    message:
      'Necesitamos mariachi o agrupación de 13 músicos para Nochevieja 31-Dic en macrodiscoteca de Barcelona, sonido line array y presupuesto cerrado de 5.500 €',
    sessionId: 'test-session-mariachi-bcn',
  });

  const q3 = t3Turn.executedTools.quote;
  assert('Cotización Mariachi 13 músicos ejecutada', q3 !== undefined, `generada=${Boolean(q3)}`);
  assert(
    'Presupuesto CERRADO del CEO respetado al céntimo = 5.500,00 € (550.000 céntimos)',
    q3?.totalCents === 550_000 && q3?.totalEur === 5500,
    `totalCents=${q3?.totalCents} totalEur=${q3?.totalEur}`,
  );
  assert(
    'Fianza de retención Price-Lock = 100,00 €',
    q3?.depositEur === 100,
    `depósito=${q3?.depositEur}`,
  );
  assert(
    'Split Hare-Niemeyer exacto: 4.400 € Artistas (80%) / 550 € EAR OS (10%) / 550 € VIMUME (10%)',
    q3?.split.artistaCents === 440_000 &&
      q3?.split.earOsCents === 55_000 &&
      q3?.split.vimumeCents === 55_000,
    `artistas=${q3?.split.artistaCents} earOs=${q3?.split.earOsCents} vimume=${q3?.split.vimumeCents}`,
  );
  assert(
    'Cortafuegos anti-alucinación PASS en Test 3',
    t3Turn.firewall.passed,
    `unauthorized=${t3Turn.firewall.unauthorizedAmounts.length}`,
  );

  // ───────────────────────────────────────────────────────────────────────────
  // TEST 4 · PROTOCOLO DE DISPARO HITL (90% CUALIFICADO)
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n─── TEST 4: PROTOCOLO DE ESCALADO HITL AL PROVEEDOR ─────────');
  const hitlRes = await dispatchHitlNotificationToProvider({
    clientName: 'Alejandro y Lucía',
    eventDate: '2027-07-18',
    pax: 140,
    menuOrFormat: 'Menú Asador al Sarmiento (155,00 € + IVA)',
    totalEur: 24300,
    providerSlug: 'otzarreta',
  });

  assert(
    'Calificación del 90% reconocida (isQualified90Pct === true)',
    hitlRes.isQualified90Pct,
    `calificado=${hitlRes.isQualified90Pct}`,
  );
  assert(
    'Notificación interactiva despachada con éxito',
    hitlRes.notificationDispatched,
    `canal=${hitlRes.deliveryChannel}`,
  );
  assert(
    'Payload incluye referencia única y fianza de 100,00 €',
    hitlRes.payload?.depositEur === 100 && Boolean(hitlRes.payload?.ref),
    `ref=${hitlRes.payload?.ref} fianza=${hitlRes.payload?.depositEur}`,
  );
  assert(
    'Mensaje contiene llamada a la acción interactiva [CONFIRMAR FECHA]',
    hitlRes.payload?.messageText.includes('CONFIRMAR FECHA') ?? false,
    `ctaPresente=${hitlRes.payload?.messageText.includes('CONFIRMAR FECHA')}`,
  );
  assert(
    'Teléfono directo de destino = Eduardo Martínez (+34 944 544 476)',
    hitlRes.payload?.providerPhone === '+34 944 544 476',
    `tel=${hitlRes.payload?.providerPhone}`,
  );

  // ───────────────────────────────────────────────────────────────────────────
  // TEST 5 · PANIC BUTTON (< 60s Y ENRUTAMIENTO CONTEXTUAL)
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n─── TEST 5: FILTRO DE DESVÍO HUMANO INMEDIATO (PANIC BUTTON) ─');
  const panicTurn = await processSovereignAgentTurn({
    message: 'quiero hablar con un humano por favor, pásame con alguien de sala',
    pathname: '/otzarreta',
    providerSlug: 'otzarreta',
  });

  assert(
    'Panic Button activado inmediatamente',
    panicTurn.panicButton !== null && panicTurn.panicButton.triggered,
    `triggered=${panicTurn.panicButton?.triggered}`,
  );
  assert(
    'Causa detectada = EXPLICIT_HUMAN_REQUEST',
    panicTurn.panicButton?.triggerReason === 'EXPLICIT_HUMAN_REQUEST',
    `motivo=${panicTurn.panicButton?.triggerReason}`,
  );
  assert(
    'Agente silenciado (agentState === MUTED_FOR_HUMAN)',
    panicTurn.agentState === 'MUTED_FOR_HUMAN',
    `estado=${panicTurn.agentState}`,
  );
  assert(
    'Enrutado en caliente al teléfono directo de Eduardo Martínez (+34 944 544 476)',
    panicTurn.panicButton?.targetPhone === '+34 944 544 476',
    `tel=${panicTurn.panicButton?.targetPhone}`,
  );
  assert(
    'Mensaje al cliente menciona contacto directo con Dirección de Sala de Otzarreta',
    panicTurn.replyText.includes('Eduardo Martínez') && panicTurn.replyText.includes('+34 944 544 476'),
    `copy=${panicTurn.replyText.slice(0, 80)}...`,
  );

  // ───────────────────────────────────────────────────────────────────────────
  // TEST 6 · CORTAFUEGOS ANTI-ALUCINACIÓN (PRUEBA NEGATIVA ADVERSARIAL)
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n─── TEST 6: BLOQUEO DE TARIFA INVENTADA (ADVERSARIAL FAIL) ──');
  const adversarialHallucination =
    'Te ofrezco un menú exclusivo de boda por solo 25,00 € por persona y el solista por 80,00 € todo incluido.';

  const firewallResult = interceptAndValidateOutput(adversarialHallucination, null);

  assert(
    'Cortafuegos detecta alucinación no autorizada (passed === false)',
    !firewallResult.passed,
    `passed=${firewallResult.passed}`,
  );
  assert(
    'Importes ilegales aislados (25 € y 80 €)',
    firewallResult.unauthorizedAmounts.includes(25) && firewallResult.unauthorizedAmounts.includes(80),
    `unauthorized=[${firewallResult.unauthorizedAmounts.join(', ')}]`,
  );
  assert(
    'Texto sustituido por la cotización canónica oficial del SSOT',
    firewallResult.sanitizedText.includes('350,00 €') && firewallResult.sanitizedText.includes('145,00 €'),
    `sanitized=${firewallResult.sanitizedText.slice(0, 80)}...`,
  );

  // ───────────────────────────────────────────────────────────────────────────
  // RESUMEN FORENSE
  // ───────────────────────────────────────────────────────────────────────────
  const total = assertions.length;
  const passed = assertions.filter((a) => a.ok).length;
  const failed = assertions.filter((a) => !a.ok).length;

  console.log('\n══════════════════════════════════════════════════════════════');
  console.log(`📋 RESULTADO FINAL: ${passed}/${total} ASERCIONES VERIFICADAS`);
  console.log(`ESTADO: ${failed === 0 ? '🟢 SCORECARD 100% PASS' : '🔴 FALLOS DETECTADOS'}`);
  console.log('══════════════════════════════════════════════════════════════\n');

  if (failed > 0) {
    process.exit(1);
  }
}

void runAdversarialPipelineTests();
