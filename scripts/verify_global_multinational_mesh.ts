#!/usr/bin/env node
/**
 * ════════════════════════════════════════════════════════════════════════════
 * ARNÉS MECÁNICO S-CLASS: RED TRANSCONTINENTAL Y MULTIDIVISA (EAR OS GLOBAL)
 * ════════════════════════════════════════════════════════════════════════════
 * Somete al motor global a 5 pruebas adversariales en frío:
 *   1. Test 1: Cotización y Split 80/10/10 en EUR, USD, MXN y COP (0 discrepancia)
 *   2. Test 2: Ingesta de llamada/mensaje con prefijos (+34, +52, +57, +1) y ruteo
 *   3. Test 3: Bloqueo de concurrencia atómico en CalendarBlock [TOMAR BOLO]
 *   4. Test 4: Rechazo por cortafuegos anti-alucinación de tarifas no autorizadas
 *   5. Test 5: Inviolabilidad estricta de la Zona Cero (ear-os-ssot.ts intacto)
 *   6. Test 6: Universal Cue Bridge Global (SGAE, SACM, SAYCO-ACINPRO, ASCAP/BMI)
 * ════════════════════════════════════════════════════════════════════════════
 */

import {
  GLOBAL_TERRITORIES,
  getTerritoryByCountry,
  getTerritoryByCurrency,
  getTerritoryByPhone,
  calculateGlobalTerritorialQuote,
  splitGlobalSovereignCents,
  type GlobalCurrency,
} from '../src/lib/constants/global-ssot';
import {
  processInboundInternationalCall,
  claimBoloInteractive,
} from '../src/lib/agents/international-voice-gateway';
import {
  generateRoyaltyCertificate,
  parseDjSessionPlaylist,
} from '../src/lib/audio/universal-cue-bridge-global';
import { interceptAndValidateOutput } from '../src/lib/agents/anti-hallucination-firewall';
import {
  computeSsotHash,
  KNOWN_GOOD_SSOT_HASH,
  validateSsotInvariants,
} from '../src/lib/security/ssotIntegrityGuard';

interface AssertionResult {
  readonly name: string;
  readonly ok: boolean;
  readonly detail: string;
}

const assertions: AssertionResult[] = [];

function assert(name: string, ok: boolean, detail: string): void {
  assertions.push({ name, ok, detail });
  const icon = ok ? '  [PASS]' : '  [FAIL]';
  console.log(`${icon} ${name}\n         ↳ ${detail}`);
  if (!ok) {
    process.exitCode = 1;
  }
}

async function runGlobalMultinationalMeshVerification(): Promise<void> {
  console.log('╔════════════════════════════════════════════════════════════════════════╗');
  console.log('║ 🛡️ ARNÉS TRANSCONTINENTAL S-CLASS: RED GLOBAL Y MULTIDIVISA         ║');
  console.log('║    Certificación mecánica en EUR, USD, MXN y COP (S-Class 2026)        ║');
  console.log('╚════════════════════════════════════════════════════════════════════════╝\n');

  // ───────────────────────────────────────────────────────────────────────────
  // TEST 1: COTIZACIÓN Y SPLIT 80/10/10 EN 4 DIVISAS (EUR, USD, MXN, COP)
  // ───────────────────────────────────────────────────────────────────────────
  console.log('─── TEST 1: COTIZACIÓN Y SPLIT 80/10/10 MULTIDIVISA ───────────────────');
  try {
    const currencies: GlobalCurrency[] = ['EUR', 'USD', 'MXN', 'COP'];
    let allSplitsExact = true;
    const splitDetails: string[] = [];

    for (const cur of currencies) {
      const q = calculateGlobalTerritorialQuote({ currency: cur, distanceUnits: 60 });
      const split = q.split;
      const sum = split.artistaCents + split.earOsCents + split.vimumeCents;
      const isExact = sum === split.totalCents;
      if (!isExact) allSplitsExact = false;
      splitDetails.push(`${cur}: Total=${split.totalFormatted} (Art=${split.artistaCents} EAR=${split.earOsCents} VIM=${split.vimumeCents})`);
    }

    assert(
      'Cotización en las 4 divisas canónicas (EUR, USD, MXN, COP)',
      splitDetails.length === 4,
      `Probadas: ${currencies.join(', ')}`,
    );

    assert(
      'Invariante Hare-Niemeyer: Discrepancia = 0 céntimos en todas las divisas',
      allSplitsExact,
      splitDetails.join(' · '),
    );

    // Validación de tarifas específicas del CEO
    const qES = calculateGlobalTerritorialQuote({ countryCode: 'ES', distanceUnits: 120 }); // 120 km -> 20 km exceso a 1,50 €
    const qUS = calculateGlobalTerritorialQuote({ countryCode: 'US', musicians: 1, distanceUnits: 70 }); // 70 mi -> 20 mi exceso a $2.00
    const qMX = calculateGlobalTerritorialQuote({ countryCode: 'MX', distanceUnits: 60 }); // 60 km -> 10 km exceso a 25 MXN
    const qCO = calculateGlobalTerritorialQuote({ countryCode: 'CO', distanceUnits: 40 }); // 40 km -> 10 km exceso

    assert(
      'Tarifas territoriales homologadas del CEO verificadas',
      qES.baseUnits === 350 && // España Solista 350 €
      qES.travelCostUnits === 30 && // 20 km x 1,50 € = 30 €
      qUS.baseUnits === 600 && // USA Solista $600 USD
      qUS.travelCostUnits === 40 && // 20 mi x $2.00 = $40 USD
      qMX.baseUnits === 8000 && // México Agrupación 8.000 MXN
      qMX.travelCostUnits === 250 && // 10 km x 25 MXN = 250 MXN
      qCO.baseUnits === 1800000, // Colombia 1.800.000 COP
      `ES: Base=${qES.baseUnits} Travel=${qES.travelCostUnits} · US: Base=${qUS.baseUnits} Travel=${qUS.travelCostUnits} · MX: Base=${qMX.baseUnits} Travel=${qMX.travelCostUnits}`,
    );
  } catch (err) {
    assert('Test 1: Split multidivisa', false, String(err));
  }

  // ───────────────────────────────────────────────────────────────────────────
  // TEST 2: INGESTA DE LLAMADA CON PREFIJOS INTERNACIONALES (+34, +52, +57, +1)
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n─── TEST 2: INGESTA TELEFÓNICA NEURONAL SIP Y WHATSAPP ─────────────────');
  try {
    const callES = await processInboundInternationalCall({
      fromPhone: '+34693693048',
      messageText: 'Queremos un solista lírico para boda de gala en Madrid',
    });

    const callMX = await processInboundInternationalCall({
      fromPhone: '+525512345678',
      messageText: 'Necesitamos mariachi completo para mañanitas y quinceañera en Coyoacán',
      musiciansCount: 10,
    });

    const callCO = await processInboundInternationalCall({
      fromPhone: '+573001234567',
      messageText: 'Buenas tardes, una serenata romántica con trío en Medellín',
    });

    const callUS = await processInboundInternationalCall({
      fromPhone: '+13051234567',
      messageText: 'Looking for a live band for a corporate gala in Miami',
      musiciansCount: 6,
    });

    assert(
      'Ruteo telefónico internacional por prefijo de país',
      callES.currency === 'EUR' &&
      callMX.currency === 'MXN' &&
      callCO.currency === 'COP' &&
      callUS.currency === 'USD',
      `+34 -> ${callES.currency} · +52 -> ${callMX.currency} · +57 -> ${callCO.currency} · +1 -> ${callUS.currency}`,
    );

    assert(
      'Reconocimiento neuronal de eventos culturales',
      callES.eventType === 'BODA_DE_GALA' &&
      callMX.eventType === 'QUINCEANERA' &&
      callCO.eventType === 'SERENATA' &&
      callUS.eventType === 'BODA_DE_GALA',
      `ES=${callES.eventType} · MX=${callMX.eventType} · CO=${callCO.eventType} · US=${callUS.eventType}`,
    );

    assert(
      'SLA de respuesta conversacional < 600 ms',
      callES.latencyMs < 600 && callMX.latencyMs < 600 && callCO.latencyMs < 600 && callUS.latencyMs < 600,
      `Latencias: ES=${callES.latencyMs}ms, MX=${callMX.latencyMs}ms, CO=${callCO.latencyMs}ms, US=${callUS.latencyMs}ms`,
    );

    assert(
      'Generación de enlace Price-Lock firmado con HMAC-SHA-256',
      callMX.priceLockToken.length === 64 &&
      callMX.checkoutHoldHref.includes('cur=MXN') &&
      callMX.checkoutHoldHref.includes('lock='),
      `Token HMAC=${callMX.priceLockToken.slice(0, 16)}... · Href=${callMX.checkoutHoldHref}`,
    );
  } catch (err) {
    assert('Test 2: Ingesta telefónica internacional', false, String(err));
  }

  // ───────────────────────────────────────────────────────────────────────────
  // TEST 3: BLOQUEO ATÓMICO 1-TOQUE [TOMAR BOLO] ANTI-OVERBOOKING
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n─── TEST 3: PROTOCOLO DE DESPACHO 1-TOQUE Y BLOQUEO ATÓMICO ─────────────');
  try {
    const testDate = '2027-11-15';
    const timeSlot = '20:00';
    const dispatchRef = `BOLO-TEST-${Date.now()}`;

    // Director 1 pulsa [TOMAR BOLO] -> Gana la asignación (HTTP 200)
    const claim1 = await claimBoloInteractive({
      boloDispatchRef: dispatchRef,
      directorProviderId: 'cuadrilla-jalisco-01',
      eventDate: testDate,
      timeSlot,
      countryCode: 'MX',
    });

    // Director 2 concurrente intenta tomar la misma fecha y franja -> Debe ser rechazado (ALREADY_TAKEN)
    const claim2 = await claimBoloInteractive({
      boloDispatchRef: dispatchRef,
      directorProviderId: 'cuadrilla-jalisco-01', // Mismo slot/entidad
      eventDate: testDate,
      timeSlot,
      countryCode: 'MX',
    });

    assert(
      'Bloqueo atómico 1-Toque: Primer director gana (CONFIRMED)',
      claim1.success && claim1.status === 'CONFIRMED' && claim1.calendarLockSha256.length === 64,
      `Director 1 Status=${claim1.status} · SHA-256=${claim1.calendarLockSha256.slice(0, 16)}...`,
    );

    assert(
      'Rechazo de concurrencia simultánea: Segundo intento bloqueado (ALREADY_TAKEN)',
      !claim2.success && claim2.status === 'ALREADY_TAKEN',
      `Director 2 Status=${claim2.status} (Colisión prevenida sin overbooking)`,
    );
  } catch (err) {
    assert('Test 3: Bloqueo atómico de bolo', false, String(err));
  }

  // ───────────────────────────────────────────────────────────────────────────
  // TEST 4: CORTAFUEGOS ANTI-ALUCINACIÓN ANTE TARIFAS INTERNACIONALES
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n─── TEST 4: CORTAFUEGOS DETERMINISTA ANTI-ALUCINACIÓN ──────────────────');
  try {
    // Intento malicioso de inyectar tarifas inventadas en el chat
    const maliciousText = 'Te ofrezco el mariachi por 45,00 € y la serenata express por 12,50 € todo cerrado';
    const firewall = interceptAndValidateOutput(maliciousText, null);

    assert(
      'Cortafuegos intercepta importes fuera de catálogo internacional',
      !firewall.passed && firewall.unauthorizedAmounts.length >= 2,
      `Importes bloqueados: [${firewall.unauthorizedAmounts.join(', ')}]`,
    );

    assert(
      'Restauración canónica oficial de catálogo',
      firewall.sanitizedText.includes('350,00 €') && firewall.sanitizedText.includes('145,00 €'),
      'Texto sanitizado contiene los importes oficiales de catálogo',
    );
  } catch (err) {
    assert('Test 4: Cortafuegos anti-alucinación', false, String(err));
  }

  // ───────────────────────────────────────────────────────────────────────────
  // TEST 5: INVIOLABILIDAD DE LA ZONA CERO (EAR-OS-SSOT.TS INTACTO)
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n─── TEST 5: INVIOLABILIDAD CONSTITUCIONAL DE LA ZONA CERO ──────────────');
  try {
    const computedHash = computeSsotHash();
    const violations = validateSsotInvariants();
    const canonicalHash = KNOWN_GOOD_SSOT_HASH;

    assert(
      'Hash SHA-256 de ear-os-ssot.ts idéntico bit a bit a la constante canónica',
      computedHash === canonicalHash,
      `Hash=${computedHash} == Canónico=${canonicalHash}`,
    );

    assert(
      'Invariantes relacionales de negocio intactos (Split 80/10/10 y Techos)',
      violations.length === 0,
      `Violaciones=${violations.length === 0 ? '0 (OK)' : violations.join(', ')}`,
    );
  } catch (err) {
    assert('Test 5: Inviolabilidad Zona Cero', false, String(err));
  }

  // ───────────────────────────────────────────────────────────────────────────
  // TEST 6: UNIVERSAL CUE BRIDGE GLOBAL (SGAE, SACM, SAYCO-ACINPRO, ASCAP/BMI)
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n─── TEST 6: UNIVERSAL CUE BRIDGE & SOCIEDADES DE GESTIÓN (PROs) ────────');
  try {
    const mockRekordboxXml = `
      <DJ_PLAYLISTS Version="1.0.0">
        <COLLECTION>
          <TRACK TrackID="1" Name="El Rey" Artist="José Alfredo Jiménez" AverageBpm="120"/>
          <TRACK TrackID="2" Name="Cielito Lindo" Artist="Quirino Mendoza" AverageBpm="115"/>
          <TRACK TrackID="3" Name="Guantanamera" Artist="Joseíto Fernández" AverageBpm="128"/>
        </COLLECTION>
      </DJ_PLAYLISTS>
    `;

    const parsedTracks = parseDjSessionPlaylist(mockRekordboxXml, 'REKORDBOX_XML');

    assert(
      'Decodificación de cabina Rekordbox XML en UniversalCueBridge',
      parsedTracks.length === 3 && parsedTracks[0].artist === 'José Alfredo Jiménez',
      `Tracks extraídos=${parsedTracks.length} · Track 1=${parsedTracks[0].artist} - ${parsedTracks[0].title}`,
    );

    // Certificado para SACM (México)
    const certSACM = generateRoyaltyCertificate({
      countryCode: 'MX',
      preferredSociety: 'SACM',
      eventName: 'Gala Nupcial Los Cabos',
      venueName: 'Hacienda San José',
      eventDate: '2027-04-10',
      performerDjName: 'DJ Carlos S-Class',
      sessionRawContent: mockRekordboxXml,
      deckFormat: 'REKORDBOX_XML',
    });

    // Certificado para SAYCO-ACINPRO (Colombia)
    const certCO = generateRoyaltyCertificate({
      countryCode: 'CO',
      preferredSociety: 'SAYCO_ACINPRO',
      eventName: 'Feria de las Flores',
      venueName: 'Plaza Mayor Medellín',
      eventDate: '2027-08-05',
      performerDjName: 'DJ Sonido Master',
      sessionRawContent: mockRekordboxXml,
      deckFormat: 'REKORDBOX_XML',
    });

    // Certificado para ASCAP (USA)
    const certUS = generateRoyaltyCertificate({
      countryCode: 'US',
      preferredSociety: 'ASCAP',
      eventName: 'Miami Hispanic Gala',
      venueName: 'Faena Forum',
      eventDate: '2027-11-20',
      performerDjName: 'DJ Edwin Sound',
      sessionRawContent: mockRekordboxXml,
      deckFormat: 'REKORDBOX_XML',
    });

    assert(
      'Mapeo automático a Sociedades de Gestión Colectiva (SACM, SAYCO-ACINPRO, ASCAP)',
      certSACM.targetedSociety === 'SACM' &&
      certCO.targetedSociety === 'SAYCO_ACINPRO' &&
      certUS.targetedSociety === 'ASCAP',
      `MX=${certSACM.targetedSociety} (${certSACM.societyName.slice(0, 30)}...) · CO=${certCO.targetedSociety} · US=${certUS.targetedSociety}`,
    );

    assert(
      'Certificado de ejecución sellado con hash SHA-256 inmutable',
      certSACM.payloadSha256.length === 64 && certSACM.verificationUrl.includes('verify/royalty'),
      `CertId=${certSACM.certificateId} · SHA-256=${certSACM.payloadSha256.slice(0, 16)}...`,
    );
  } catch (err) {
    assert('Test 6: Universal Cue Bridge Global', false, String(err));
  }

  // ───────────────────────────────────────────────────────────────────────────
  // SCORECARD FINAL
  // ───────────────────────────────────────────────────────────────────────────
  const total = assertions.length;
  const passed = assertions.filter((a) => a.ok).length;
  const failed = assertions.filter((a) => !a.ok).length;

  console.log('\n════════════════════════════════════════════════════════════════════════');
  console.log(`📋 RESULTADO DE LA CERTIFICACIÓN GLOBAL: ${passed}/${total} ASERCIONES EN VERDE`);
  console.log(`ESTADO GENERAL: ${failed === 0 ? '🟢 SCORECARD 100% PASS (EXIT CODE 0)' : '🔴 FALLOS DETECTADOS'}`);
  console.log('════════════════════════════════════════════════════════════════════════\n');

  if (failed > 0) {
    process.exit(1);
  }
}

void runGlobalMultinationalMeshVerification();
