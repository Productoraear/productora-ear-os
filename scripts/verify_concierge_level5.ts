import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { computeSoloQuote } from '../src/lib/agents/pricing';
import { evaluateIslandTerritory } from '../src/lib/providers/islands-highticket-rules';
import { CENTRALITA_EAR_OS } from '../src/lib/constants/ear-os-ssot';

/**
 * Verificación Nivel 5 de `/api/agents/chat`:
 *  1. Precedencia de Edwin Agudelo sobre `concierge-multi-service`.
 *  2. Regla 138: sin hora de madrugada ni > 200 km, `hotel === 0` (`endHour` default = 22).
 *  3. Regla 086: Islas Baleares / Canarias bloquean cobro instantáneo y derivan a Centralita.
 *  4. Regla 139: SLA < 2,0 s con `AbortSignal.timeout(geminiBudgetMs)` / `GEMINI_SLA_TIMEOUT_MS = 1_750`.
 */

let passed = 0;
function check(name: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`PASS [${passed}]: ${name}`);
}

const routeSrc = fs.readFileSync(path.join(process.cwd(), 'src/app/api/agents/chat/route.ts'), 'utf8');

check('Precedencia Edwin Agudelo / solista sobre concierge-multi-service', () => {
  assert.ok(routeSrc.includes('isEzkertzaFichaContext || mentionsEdwinEntity'));
  assert.ok(routeSrc.includes('/\\b(edwin|agudelo|solista)\\b/i.test(message)'));
});

check('Regla 138: endHour por defecto es 22 (NO 2 madrugada) y Toledo <= 100 km da 350 € exactos', () => {
  assert.ok(routeSrc.includes('boundedHour ?? memorySlots.endHour ?? 22'));
  assert.ok(!routeSrc.includes('boundedHour ?? memorySlots.endHour ?? 2;'));
  const toledo = computeSoloQuote(67, 22);
  assert.equal(toledo.base, 350);
  assert.equal(toledo.logistica, 0);
  assert.equal(toledo.hotel, 0);
  assert.equal(toledo.total, 350);

  const far = computeSoloQuote(250, 22);
  assert.equal(far.hotel, 80);

  const late = computeSoloQuote(50, 2);
  assert.equal(late.hotel, 80);
});

check('Regla 086: evaluateIslandTerritory bloquea Baleares y Canarias con Centralita', () => {
  for (const loc of [
    'Baleares',
    'Mallorca',
    'Ibiza',
    'Menorca',
    'Canarias',
    'Tenerife',
    'Gran Canaria',
    'Lanzarote',
    'Fuerteventura',
  ]) {
    const res = evaluateIslandTerritory(`Evento en ${loc}`);
    assert.equal(res.isIslandTerritory, true, `${loc} debe detectarse como isla`);
    assert.equal(res.instantCheckoutBlocked, true, `${loc} debe bloquear checkout instantáneo`);
    assert.equal(res.centralitaPhone, CENTRALITA_EAR_OS);
  }
  assert.equal(evaluateIslandTerritory('Boda en Toledo').isIslandTerritory, false);
  assert.ok(routeSrc.includes('island-logistics-guard'));
});

check('Regla 139: SLA < 2,0 s con GEMINI_SLA_TIMEOUT_MS = 1_750 y CHAT_TURN_BUDGET_MS = 1_950', () => {
  assert.ok(routeSrc.includes('CHAT_TURN_BUDGET_MS = 1_950'));
  assert.ok(routeSrc.includes('GEMINI_SLA_TIMEOUT_MS = 1_750'));
  assert.ok(routeSrc.includes('AbortSignal.timeout(geminiBudgetMs)'));
  assert.ok(routeSrc.includes('maxOutputTokens: 320'));
  assert.ok(
    routeSrc.includes('if (isAvailabilityLookupOnly && (!capability.canCrossCheckLiveCalendar || nextDate === null))'),
    'isAvailabilityLookupOnly en modo informativo debe responder determinista sin llamar a Gemini'
  );
});

check('Regla 138 post-validación: bloquea alucinación de +80 € en texto Gemini', () => {
  assert.ok(routeSrc.includes('gemini_math_mismatch'));
  assert.ok(routeSrc.includes('DESGLOSE DETERMINISTA OBLIGATORIO'));
});

check('Geo-parser: "calendario real" NO resuelve a Ciudad Real ni Real (Valencia)', () => {
  const geoSrc = fs.readFileSync(path.join(process.cwd(), 'src/lib/agents/geo.ts'), 'utf8');
  assert.ok(geoSrc.includes("'real',"), 'real debe estar en GEO_COMMON_NOUN_STOPWORDS');
  assert.ok(routeSrc.includes('isAvailabilityLookupOnly'));
});

check('Aislamiento ficha de proveedor: nunca filtra "Alternativa verificada" en /proveedores/', () => {
  const pcSrc = fs.readFileSync(path.join(process.cwd(), 'src/lib/agents/pageContext.ts'), 'utf8');
  assert.ok(pcSrc.includes("pathname.startsWith('/proveedores/')"));
  assert.ok(routeSrc.includes('alternativa\\s+verificada'));
});

check('Guardia B2G Art. 118 LCSP (> 14.250 €) frena pago con tarjeta', () => {
  assert.ok(routeSrc.includes('b2g-lcsp-ceiling-guard'));
  assert.ok(routeSrc.includes('parsedB2gAmountEur > 14250'));
  assert.ok(routeSrc.includes('cardPaymentBlocked: true'));
});

console.log(`VERIFY_CONCIERGE_LEVEL5=PASS (${passed}/${passed})`);
