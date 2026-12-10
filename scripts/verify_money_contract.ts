/**
 * ============================================================================
 * PRUEBA DE ARNES DEL CONTRATO MONETARIO (F-04 / INV-01..INV-04)
 * ============================================================================
 * Verifica mecanicamente, con Exit Code, las invariantes del money-path:
 *
 *   T1  MONEY-3  Split 80/10/10 EXACTO para totales adversarios (0, 1, 7, 99,
 *                1425000, primos grandes): artista + earOs + vimume === total.
 *   T2  MONEY-4  `guardB2gCeiling` NUNCA recorta: 14.250,01 EUR -> ok:false y
 *                el importe solicitado se devuelve intacto (no Math.min).
 *   T3  MONEY-4  Frontera exacta: 14.250,00 EUR -> ok:true (Art. 118 LCSP).
 *   T4  MONEY-2  IVA 21 % sobre 14.250,00 EUR = 2.992,50 EUR en centimos.
 *   T5  MONEY-1  Rechazo de negativos, decimales de centimo y NaN.
 *   T6  MONEY-5  Tasa de IVA fuera de [0,1] -> error tipado.
 *   T7  INV-01   El suelo SSOT sigue siendo 350,00 EUR y el estandar 550,00.
 *
 * Uso:  npm run verify:money-contract
 * Salida: Exit 0 = PASS (todas las aserciones) - Exit 1 = FAIL.
 * ============================================================================
 */

import {
    MoneyContractError,
    assertCents,
    breakdownWithVat,
    centsToEur,
    eurToCents,
    guardB2gCeiling,
    splitSovereignCents,
    vatCentsFromBase,
} from '../src/lib/ssot-v15/02-contracts/money.contract';
import {
    TARIFA_BASE_SOLISTA_EUR,
    TARIFA_ESTANDAR_SOLISTA_EUR,
    AJUSTE_PREVENTIVO_B2G_EUR,
    LIMITE_B2G_LCSP_EUR,
    SPLIT_SOBERANO,
} from '../src/lib/constants/ear-os-ssot';

let failures = 0;
let checks = 0;

function ok(label: string, condition: boolean, detail = ''): void {
    checks += 1;
    if (condition) {
        console.log(`  PASS ${label}`);
    } else {
        failures += 1;
        console.log(`  FAIL ${label}${detail ? ` -> ${detail}` : ''}`);
    }
}

function expectThrow(label: string, fn: () => unknown, code: string): void {
    checks += 1;
    try {
        fn();
        failures += 1;
        console.log(`  FAIL ${label} -> no lanzo (se esperaba ${code})`);
    } catch (error: unknown) {
        const isMoney = error instanceof MoneyContractError;
        const actual = isMoney ? error.code : 'NO_MONEY_ERROR';
        if (actual === code) {
            console.log(`  PASS ${label}`);
        } else {
            failures += 1;
            console.log(`  FAIL ${label} -> ${actual} (se esperaba ${code})`);
        }
    }
}

const split = {
    artista: SPLIT_SOBERANO.artista,
    earOs: SPLIT_SOBERANO.earOs,
    vimume: SPLIT_SOBERANO.vimume,
};


console.log('=== T1 - MONEY-3 Split Soberano exacto (residuo al ultimo) ===');
const ADVERSARIAL_TOTALS = [0, 1, 2, 3, 7, 99, 101, 33333, 35000, 999999, 1425000, 9999999];
for (const total of ADVERSARIAL_TOTALS) {
    const r = splitSovereignCents(total, split);
    ok(
        `total=${total} => ${r.artistaCents}+${r.earOsCents}+${r.vimumeCents} === ${total}`,
        r.artistaCents + r.earOsCents + r.vimumeCents === total,
    );
}

console.log('\n=== T2 - MONEY-4 Guard B2G NO recorta (exceso) ===');
const overCeiling = AJUSTE_PREVENTIVO_B2G_EUR + 0.01;
const breach = guardB2gCeiling(overCeiling, AJUSTE_PREVENTIVO_B2G_EUR);
ok('14.250,01 EUR => ok=false', breach.ok === false);
if (!breach.ok) {
    ok('code = B2G_CEILING_BREACH', breach.code === 'B2G_CEILING_BREACH');
    ok(
        `importe solicitado intacto (${breach.requestedCents} cents, sin recorte)`,
        breach.requestedCents === 1425001,
        `recibido ${breach.requestedCents}`,
    );
    ok('exceso = 1 centimo', breach.excessCents === 1, `recibido ${breach.excessCents}`);
}

console.log('\n=== T3 - MONEY-4 Frontera exacta Art. 118 LCSP ===');
const atCeiling = guardB2gCeiling(AJUSTE_PREVENTIVO_B2G_EUR, AJUSTE_PREVENTIVO_B2G_EUR);
ok('14.250,00 EUR => ok=true', atCeiling.ok === true);
if (atCeiling.ok) {
    ok('amountCents = 1425000', atCeiling.amountCents === 1425000);
}
const wayOver = guardB2gCeiling(50000, AJUSTE_PREVENTIVO_B2G_EUR);
ok('50.000 EUR => ok=false (jamas se sirve un importe recortado)', wayOver.ok === false);
ok(
    `techo legal LCSP = ${LIMITE_B2G_LCSP_EUR} EUR (> techo preventivo)`,
    LIMITE_B2G_LCSP_EUR > AJUSTE_PREVENTIVO_B2G_EUR,
);

console.log('\n=== T4 - MONEY-2 IVA 21% en centimos enteros ===');
const breakdown = breakdownWithVat(1425000, 0.21);
ok('base = 1425000 cents', breakdown.baseCents === 1425000);
ok('IVA = 299250 cents (2.992,50 EUR)', breakdown.vatCents === 299250, `recibido ${breakdown.vatCents}`);
ok('total = 1724250 cents', breakdown.totalCents === 1724250);
ok('IVA sobre 0 = 0', vatCentsFromBase(0, 0.21) === 0);

console.log('\n=== T5 - MONEY-1 Rechazos de importe invalido ===');
expectThrow('assertCents(-1) lanza', () => assertCents(-1), 'MONEY_INVALID_CENTS');
expectThrow('assertCents(10.5) lanza', () => assertCents(10.5), 'MONEY_INVALID_CENTS');
expectThrow('assertCents(NaN) lanza', () => assertCents(Number.NaN), 'MONEY_INVALID_CENTS');
expectThrow(
    'eurToCents(Infinity) lanza',
    () => eurToCents(Number.POSITIVE_INFINITY),
    'MONEY_INVALID_CENTS',
);
ok('eurToCents(350.00) = 35000', eurToCents(350) === 35000);
ok('centsToEur(35000) = 350', centsToEur(35000) === 350);

console.log('\n=== T6 - MONEY-5 Tasa de IVA invalida ===');
expectThrow('IVA 21 (sin normalizar) lanza', () => vatCentsFromBase(100, 21), 'MONEY_INVALID_VAT_RATE');
expectThrow('IVA -0.1 lanza', () => vatCentsFromBase(100, -0.1), 'MONEY_INVALID_VAT_RATE');

console.log('\n=== T7 - INV-01 Suelo SSOT intacto ===');
ok(
    `TARIFA_BASE_SOLISTA_EUR = 350 (recibido ${TARIFA_BASE_SOLISTA_EUR})`,
    TARIFA_BASE_SOLISTA_EUR === 350,
);
ok(
    `TARIFA_ESTANDAR_SOLISTA_EUR = 550 (recibido ${TARIFA_ESTANDAR_SOLISTA_EUR})`,
    TARIFA_ESTANDAR_SOLISTA_EUR === 550,
);
ok(
    'Split Soberano suma exactamente 1',
    Math.abs(split.artista + split.earOs + split.vimume - 1) < 1e-9,
);

console.log('\n-------------------------------------------------------------------');
console.log(`Aserciones: ${checks} - Fallos: ${failures}`);
console.log(failures === 0 ? 'VEREDICTO: PASS' : 'VEREDICTO: FAIL');
console.log('-------------------------------------------------------------------');
process.exit(failures === 0 ? 0 : 1);
