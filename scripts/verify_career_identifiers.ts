/**
 * ════════════════════════════════════════════════════════════════════════════
 * ARNÉS FALSABLE DE VALIDADORES DEL CATÁLOGO (W53_T17 · done_when)
 * ════════════════════════════════════════════════════════════════════════════
 * Verifica mecánicamente los validadores de identificadores contra casos
 * conocidos (UPC/EAN canónicos + ISRC válidos e inválidos). Su Exit Code 1
 * prueba el fallo: la compilación no es la única prueba del bloque.
 *
 * Ejecución (Node >= 24, type stripping nativo):
 *   node scripts/verify_career_identifiers.ts
 *
 * Cero red, cero BD, cero `any`. Pureza total: los validadores son el SSOT.
 * ════════════════════════════════════════════════════════════════════════════
 */
import {
  isValidCatalogCode,
  isValidEan13,
  isValidIsrc,
  isValidUpc12,
  normalizeCatalogCode,
  normalizeIsrc,
} from '../src/lib/career/identifiers.ts';

let failures = 0;

function check(condition: boolean, label: string): void {
  if (condition) {
    console.log(`  PASS ${label}`);
  } else {
    console.error(`  FAIL ${label}`);
    failures += 1;
  }
}

console.log('ISRC');
check(isValidIsrc('ES5100812345') === true, 'ES5100812345 es ISRC válido (CC-XXX-YY-NNNNN)');
check(isValidIsrc('es5100812345') === true, 'minúsculas se normalizan a mayúsculas');
check(isValidIsrc('ES-510-08-12345') === false, 'ISRC no admite guiones: forma no canónica');
check(isValidIsrc('ES510081234') === false, '11 caracteres no es ISRC');
check(isValidIsrc('ES51008123456') === false, '13 caracteres no es ISRC');
check(isValidIsrc('E55100812345') === false, 'dígitos en la zona de país no pasan [A-Z]{2}');
check(isValidIsrc('ES51O812345') === false, 'letra O en la zona decimal no pasa \\d{7}');
check(normalizeIsrc('  es5100812345 ') === 'ES5100812345', 'normalización recorta y eleva');

console.log('UPC-12');
check(isValidUpc12('036000291452') === true, 'UPC canónico 036000291452 (check 2)');
check(isValidUpc12('036000291453') === false, 'check digit inválido se rechaza');
check(isValidUpc12('0-36000-29145-2') === true, 'guiones de presentación se ignoran');
check(isValidUpc12('12345678901') === false, '11 dígitos no es UPC-12');
check(isValidUpc12('1234567890123') === false, '13 dígitos no es UPC-12');

console.log('EAN-13');
check(isValidEan13('4006381333931') === true, 'EAN canónico 4006381333931 (check 1)');
check(isValidEan13('4006381333932') === false, 'check digit inválido se rechaza');
check(isValidEan13('400638133393') === false, '12 dígitos no es EAN-13');

console.log('UPC-12 y EAN-13 genérico');
check(isValidCatalogCode('036000291452') === true, 'UPC-12 aceptado por el validador genérico');
check(isValidCatalogCode('4006381333931') === true, 'EAN-13 aceptado por el validador genérico');
check(isValidCatalogCode('400638133393') === false, '12 dígitos con check de EAN no pasa (es UPC)');
check(isValidCatalogCode('1234') === false, 'código corto rechazado');
check(isValidCatalogCode('ABCDEFGHIJKL') === false, 'letras rechazadas');
check(normalizeCatalogCode('0 36000 29145 2') === '036000291452', 'normalización de UPC con espacios');

if (failures > 0) {
  console.error(`CAREER_IDENTIFIERS=FAIL failures=${failures}`);
  process.exit(1);
}
console.log('CAREER_IDENTIFIERS=PASS');
