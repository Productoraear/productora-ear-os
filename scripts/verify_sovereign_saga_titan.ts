#!/usr/bin/env node
/**
 * ════════════════════════════════════════════════════════════════════════════
 * S-03: ARNÉS DE CERTIFICACIÓN MECÁNICA ADVERSARIAL — SOVEREIGN SAGA TITAN
 * ════════════════════════════════════════════════════════════════════════════
 * Valida 10 escenarios adversariales en frío (10/10 PASS -> Exit Code 0):
 *   [TEST-01] Bloqueo concurrente de 50 peticiones simultáneas sobre la misma fecha
 *             (exactamente 1 obtiene status 200 HOLD; 49 reciben 409 Conflict).
 *   [TEST-02] Aritmética de Split en EUR, USD, MXN y COP: 1.000 iteraciones sin
 *             pérdida de un solo céntimo (residuo === 0).
 *   [TEST-03] Rollback de compensación: Fallo forzado en la pasarela Stripe;
 *             las fechas de los 3 proveedores en la cesta se liberan en < 200 ms.
 *   [TEST-04] Simulación de payload malicioso con inyección de comandos en el intake;
 *             el cortafuegos Zod rechaza con HTTP 400 y registra la IP.
 *   [TEST-05] Pipeline SIP: Ingesta de audio sintético con solicitud de boda en
 *             Otzarreta; la herramienta extrae comensales y devuelve menú Asador 155 €.
 *   [TEST-06] Comprobación de integridad criptográfica de la Zona Cero de ear-os-ssot.ts.
 *   [TEST-07] Evaluación de slots faltantes en INTAKE_EVALUATION (pide sólo el slot ausente).
 *   [TEST-08] Guard de techo legal B2G Art. 118 LCSP (rechazo HTTP 400 si >= 14.500 €).
 *   [TEST-09] Expiración automática de holds de 72 horas (releaseExpiredSagaHolds).
 *   [TEST-10] Determinismo e inmutabilidad del hash SHA-256 Price-Lock y BuyBox sustituta.
 * ════════════════════════════════════════════════════════════════════════════
 */

import type { GlobalCurrency } from '../src/lib/constants/global-ssot';

async function main(): Promise<void> {
  await import('tsx/esm');
  const sagaMod = await import('../src/lib/agents/orchestration/sovereign-saga-fsm');
  const globalMod = await import('../src/lib/constants/global-ssot');
  const sipMod = await import('../src/app/api/telephony/voice-stream/route');
  const ssotGuardMod = await import('../src/lib/security/ssotIntegrityGuard');

  const {
    executeSovereignSagaIntakeAndPrepare,
    compensateAndRollbackSaga,
    releaseExpiredSagaHolds,
    isProviderDateLocked,
    getSecurityFirewallAuditLog,
    clearSagaLocksForTesting,
    computeSagaPriceLockSha256,
  } = sagaMod;
  const { splitGlobalSovereignCents } = globalMod;
  const { processLiveVoiceStreamFrame } = sipMod;
  const { computeSsotHash, KNOWN_GOOD_SSOT_HASH, validateSsotInvariants } = ssotGuardMod;

  let passedCount = 0;
  const totalTests = 10;

  function recordTest(id: string, title: string, ok: boolean, detail: string): void {
    if (ok) {
      passedCount += 1;
      console.log(`[PASS] [${id}] ${title}\n       ↳ ${detail}`);
    } else {
      console.error(`[FAIL] [${id}] ${title}\n       ↳ ${detail}`);
      process.exitCode = 1;
    }
  }

  clearSagaLocksForTesting();

  // [TEST-01] 50 peticiones simultáneas sobre la misma fecha (1 HTTP 200, 49 HTTP 409)
  const targetDate = '2027-08-14';
  const burstPromises = Array.from({ length: 50 }, (_, idx) =>
    executeSovereignSagaIntakeAndPrepare({
      correlationId: `burst-saga-${String(idx + 1).padStart(2, '0')}`,
      clientIp: `10.0.0.${idx + 1}`,
      channel: 'WEB',
      pax: 150,
      fecha: targetDate,
      municipio: 'Derio',
      currency: 'EUR',
      providerIds: ['restaurante-otzarreta', 'e78903'],
      menuId: 'menu-asador-2027',
    }),
  );
  const burstResults = await Promise.all(burstPromises);
  const winners200 = burstResults.filter((r) => r.httpStatus === 200);
  const conflicts409 = burstResults.filter((r) => r.httpStatus === 409);
  recordTest(
    'TEST-01',
    'Bloqueo concurrente de 50 peticiones simultáneas en 2PC',
    winners200.length === 1 &&
      conflicts409.length === 49 &&
      winners200[0].state === 'HOLD_PENDING_PAYMENT',
    `Ganadores 200 HOLD=${winners200.length} · Bloqueados 409 Conflict=${conflicts409.length}`,
  );

  // [TEST-02] Aritmética de Split en EUR, USD, MXN y COP: 1.000 iteraciones con residuo === 0
  const currencies: readonly GlobalCurrency[] = ['EUR', 'USD', 'MXN', 'COP'];
  let zeroResidueCount = 0;
  for (let i = 1; i <= 1000; i += 1) {
    const cur = currencies[i % currencies.length];
    const totalCents = 15000 + i * 97 + (i % 11);
    const sp = splitGlobalSovereignCents(totalCents, cur);
    if (sp.artistaCents + sp.earOsCents + sp.vimumeCents === sp.totalCents) {
      zeroResidueCount += 1;
    }
  }
  recordTest(
    'TEST-02',
    'Aritmética Hare-Niemeyer 80/10/10 en EUR, USD, MXN y COP (1.000 iteraciones)',
    zeroResidueCount === 1000,
    `Iteraciones exactas sin pérdida de céntimo: ${zeroResidueCount}/1000 (residuo === 0)`,
  );

  // [TEST-03] Rollback de compensación de 3 proveedores en < 200 ms ante fallo Stripe
  const threeProviders = ['restaurante-otzarreta', 'e78903', 'line-array-12w'];
  const rollbackDate = '2027-09-25';
  const prepare3 = await executeSovereignSagaIntakeAndPrepare({
    correlationId: 'saga-3prov-stripe-fail',
    pax: 180,
    fecha: rollbackDate,
    municipio: 'Bilbao',
    currency: 'EUR',
    providerIds: threeProviders,
  });
  const lockedBefore = threeProviders.every((p) => isProviderDateLocked(p, rollbackDate));
  const rollbackRes = await compensateAndRollbackSaga({
    correlationId: 'saga-3prov-stripe-fail',
    reason: 'STRIPE_PAYMENT_INTENT_FAILED',
  });
  const unlockedAfter = threeProviders.every((p) => !isProviderDateLocked(p, rollbackDate));
  recordTest(
    'TEST-03',
    'Rollback de compensación 2PC sobre 3 proveedores en < 200 ms',
    prepare3.httpStatus === 200 &&
      lockedBefore &&
      unlockedAfter &&
      rollbackRes.releasedCount === 3 &&
      rollbackRes.elapsedMs < 200,
    `Liberados=${rollbackRes.releasedCount}/3 proveedores en ${rollbackRes.elapsedMs} ms (< 200 ms)`,
  );

  // [TEST-04] Payload malicioso con inyección de comandos rechazado con HTTP 400 + registro de IP
  const maliciousIp = '203.0.113.66';
  const malResult = await executeSovereignSagaIntakeAndPrepare({
    correlationId: 'saga-malicious-01',
    clientIp: maliciousIp,
    pax: 100,
    fecha: '2027-10-10',
    municipio: 'Madrid; rm -rf / && DROP TABLE users',
  });
  const auditLogs = getSecurityFirewallAuditLog();
  const ipLogged = auditLogs.some((entry) => entry.clientIp === maliciousIp);
  recordTest(
    'TEST-04',
    'Cortafuegos Zod + Anti-Inyección rechaza con HTTP 400 y registra IP atacante',
    malResult.httpStatus === 400 && malResult.state === 'ABORTED' && ipLogged,
    `HTTP=${malResult.httpStatus} · IP registrada=${maliciousIp} · Motivo=${malResult.firewallBlockedReason}`,
  );

  // [TEST-05] Pipeline SIP: Ingesta de audio sintético con solicitud de boda en Otzarreta -> Menú Asador 155 €
  const pcmChunk = Buffer.from(
    'Queremos reservar boda en Otzarreta para 130 comensales con el menú Asador',
    'utf8',
  ).toString('base64');
  const sipRes = await processLiveVoiceStreamFrame({
    callSid: 'CA-TEST05-OTZARRETA-155',
    fromNumber: '+34600112233',
    sampleRateHz: 16000,
    encoding: 'PCM_16BIT_LE',
    pcmBase64Chunk: pcmChunk,
    eventDate: '2027-11-06',
  });
  const sipOk =
    sipRes.httpStatus === 200 &&
    'status' in sipRes.body &&
    sipRes.body.extractedPax === 130 &&
    sipRes.body.selectedMenu?.pricePerPersonEur === 155 &&
    sipRes.body.allocatedProviderPhone === '+34944544476';
  recordTest(
    'TEST-05',
    'Pipeline SIP: Ingesta de audio extrae comensales y devuelve Menú Asador 155 €',
    sipOk,
    sipOk && 'status' in sipRes.body
      ? `Pax=${sipRes.body.extractedPax} · Menú=${sipRes.body.selectedMenu?.name} (${sipRes.body.selectedMenu?.pricePerPersonEur} €) · Tel=${sipRes.body.allocatedProviderPhone}`
      : 'Error en pipeline SIP',
  );

  // [TEST-06] Integridad criptográfica de la Zona Cero de ear-os-ssot.ts
  const currentHash = computeSsotHash();
  const violations = validateSsotInvariants();
  recordTest(
    'TEST-06',
    'Integridad criptográfica SHA-256 de la Zona Cero (ear-os-ssot.ts)',
    currentHash === KNOWN_GOOD_SSOT_HASH && violations.length === 0,
    `SHA-256=${currentHash}`,
  );

  // [TEST-07] Evaluación de slots faltantes en INTAKE_EVALUATION
  const missingSlotRes = await executeSovereignSagaIntakeAndPrepare({
    correlationId: 'saga-missing-slot-07',
    pax: 120,
    fecha: '2027-12-04',
  });
  recordTest(
    'TEST-07',
    'Estado INTAKE_EVALUATION solicita exclusivamente el slot faltante sin emitir presupuesto',
    missingSlotRes.httpStatus === 202 &&
      missingSlotRes.state === 'INTAKE_EVALUATION' &&
      missingSlotRes.missingSlots.length === 1 &&
      missingSlotRes.missingSlots[0] === 'municipio' &&
      missingSlotRes.amountCents === 0,
    `MissingSlots=[${missingSlotRes.missingSlots.join(',')}] · Prompt="${missingSlotRes.promptForMissingSlot}"`,
  );

  // [TEST-08] Guard de techo legal B2G Art. 118 LCSP (< 14.500 EUR)
  const b2gOverflowRes = await executeSovereignSagaIntakeAndPrepare({
    correlationId: 'saga-b2g-ceiling-08',
    channel: 'B2G',
    isB2gMinorContract: true,
    pax: 200,
    fecha: '2027-12-11',
    municipio: 'Toledo',
    providerIds: ['restaurante-otzarreta', 'e78903'],
  });
  recordTest(
    'TEST-08',
    'Guard explícito B2G Art. 118 LCSP rechaza con HTTP 400 cuando excede 14.500 €',
    b2gOverflowRes.httpStatus === 400 &&
      Boolean(b2gOverflowRes.firewallBlockedReason?.includes('PRESUPUESTO_EXCEDE_MAXIMO_LEGAL')),
    `HTTP=${b2gOverflowRes.httpStatus} · Guard=${b2gOverflowRes.firewallBlockedReason}`,
  );

  // [TEST-09] Expiración automática de holds de 72 horas
  const futureNowMs = Date.now() + 73 * 60 * 60 * 1000;
  const expiredCleanup = releaseExpiredSagaHolds(futureNowMs);
  recordTest(
    'TEST-09',
    'Expiración automática de holds tras 72 horas sin confirmación de pago',
    expiredCleanup.releasedLocks >= 1 && !isProviderDateLocked('restaurante-otzarreta', targetDate),
    `Locks liberados por TTL 72h=${expiredCleanup.releasedLocks}`,
  );

  // [TEST-10] Determinismo del hash SHA-256 Price-Lock y propuesta BuyBox de sustitución en 409
  const h1 = computeSagaPriceLockSha256({
    correlationId: 'det-01',
    providerIds: ['e78903', 'restaurante-otzarreta'],
    fecha: '2027-08-21',
    amountCents: 1895000,
    currency: 'EUR',
  });
  const h2 = computeSagaPriceLockSha256({
    correlationId: 'det-01',
    providerIds: ['restaurante-otzarreta', 'e78903'],
    fecha: '2027-08-21',
    amountCents: 1895000,
    currency: 'EUR',
  });
  const hasSubstituteBuyBox = conflicts409.every(
    (c) => c.substituteBuyBox !== undefined && c.substituteBuyBox.checkoutUrl.length > 0,
  );
  recordTest(
    'TEST-10',
    'Determinismo canónico de priceLockSha256 y emisión de BuyBox de sustitución en 409',
    h1 === h2 && /^[a-f0-9]{64}$/.test(h1) && hasSubstituteBuyBox,
    `SHA-256 canónico=${h1.slice(0, 20)}... · BuyBox alternativa=${conflicts409[0]?.substituteBuyBox?.substituteProviderId}`,
  );

  console.log(`\nRESULTADO FINAL: ${passedCount}/${totalTests} PASS`);
  if (passedCount !== totalTests) {
    process.exit(1);
  }
  console.log('SAGA_TITAN=PASS');
}

void main();
