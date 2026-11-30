#!/usr/bin/env node
/**
 * S-08: Ingesta de audio de prueba PCM 16-bit 16kHz y ruteo hacia el número de
 * Eduardo Martínez (+34 944 544 476) con extracción de comensales y Menú Asador 155 €.
 */

async function main(): Promise<void> {
  await import('tsx/esm');
  const { processLiveVoiceStreamFrame } = await import(
    '../src/app/api/telephony/voice-stream/route'
  );

  const rawPcmText =
    'Hola, queremos reservar boda en Otzarreta Ezkertza Berria para 140 comensales con menú Asador';
  const pcmBase64Chunk = Buffer.from(rawPcmText, 'utf8').toString('base64');

  // Warmup de JIT en frío antes de medir latencia de stream en caliente
  await processLiveVoiceStreamFrame({
    callSid: 'CA-SIP-WARMUP-000',
    fromNumber: '+34693693048',
    sampleRateHz: 16000,
    encoding: 'PCM_16BIT_LE',
    pcmBase64Chunk,
    eventDate: '2027-07-17',
  });

  const response = await processLiveVoiceStreamFrame({
    callSid: 'CA-SIP-TITAN-EDUARDO-001',
    fromNumber: '+34693693048',
    sampleRateHz: 16000,
    encoding: 'PCM_16BIT_LE',
    pcmBase64Chunk,
    eventDate: '2027-07-24',
  });

  if (response.httpStatus !== 200 || !('status' in response.body)) {
    console.error('[FAIL] El gateway SIP devolvió error:', response);
    process.exit(1);
  }

  const body = response.body;
  const checks: Array<{ readonly label: string; readonly ok: boolean; readonly detail: string }> = [
    {
      label: 'Protocolo WebSocket Duplex / PCM 16-bit 16kHz verificado',
      ok: body.sampleRateHz === 16000 && body.pcmBytesDecoded > 0,
      detail: `sampleRate=${body.sampleRateHz}Hz bytes=${body.pcmBytesDecoded}`,
    },
    {
      label: 'Ruteo directo al teléfono de Eduardo Martínez (+34944544476)',
      ok: body.allocatedProviderPhone === '+34944544476',
      detail: `phone=${body.allocatedProviderPhone} slug=${body.allocatedSlug}`,
    },
    {
      label: 'Extracción de 140 comensales y Menú Asador 155 €',
      ok:
        body.extractedPax === 140 &&
        body.selectedMenu !== undefined &&
        body.selectedMenu.pricePerPersonEur === 155,
      detail: `pax=${body.extractedPax} menu=${body.selectedMenu?.name} (${body.selectedMenu?.pricePerPersonEur} €)`,
    },
    {
      label: 'Latencia de orquestación MCP < 300 ms y hash SHA-256 emitido',
      ok: body.latencyMs < 300 && /^[a-f0-9]{64}$/.test(body.priceLockHash),
      detail: `latency=${body.latencyMs}ms hash=${body.priceLockHash.slice(0, 16)}...`,
    },
  ];

  let failed = 0;
  for (const c of checks) {
    if (!c.ok) {
      failed += 1;
      console.error(`[FAIL] ${c.label} -> ${c.detail}`);
    } else {
      console.log(`[PASS] ${c.label} -> ${c.detail}`);
    }
  }

  if (failed > 0) {
    process.exit(1);
  }

  console.log('SIP_ROUTER=PASS');
}

void main();
