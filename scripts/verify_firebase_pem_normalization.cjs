#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
 * Î© VERIFICACIÃ“N Â· NORMALIZACIÃ“N PEM DE `FIREBASE_ADMIN_PRIVATE_KEY`
 * â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
 * Problema que cierra: en producciÃ³n la variable llega aplanada (todo en una
 * lÃ­nea, separada por espacios) o con `\n` literales, y `firebase-admin` la
 * pasa a OpenSSL tal cual. El resultado era
 *
 *   error:1E08010C:DECODER routines::unsupported
 *
 * Este arnÃ©s NO cree al normalizador: genera una clave RSA de verdad, la
 * expone a las TRES deformaciones de producciÃ³n y exige que
 * `crypto.createPrivateKey` la acepte y que una firma/verificaciÃ³n real cuadre.
 * Una clave que parsea pero con bytes cambiados tambiÃ©n pasarÃ­a el parseo; la
 * firma es la prueba de que el cuerpo base64 se reconstruyÃ³ carÃ¡cter a carÃ¡cter.
 *
 * Estrategia: se importa la funciÃ³n REAL (`normalizeFirebasePrivateKey` de
 * src/lib/firebaseAdmin.ts) con el loader de alias `@/` del propio repositorio
 * (scripts/lib/ts-alias-loader.mjs). Cero copia de la lÃ³gica: si alguien rompe
 * la funciÃ³n, este arnÃ©s se pone rojo.
 *
 * Exit codes:
 *   0  PASS  todas las aserciones cumplidas
 *   1  FAIL  alguna aserciÃ³n falla
 *   2  SIN_EVIDENCIA  no se pudo cargar la funciÃ³n bajo prueba
 *
 * Uso:
 *   node scripts/verify_firebase_pem_normalization.cjs
 * â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
 */
'use strict';

const crypto = require('node:crypto');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const TARGET_MODULE = path.join(ROOT, 'src', 'lib', 'firebaseAdmin.ts');
const LOADER = path.join(ROOT, 'scripts', 'lib', 'ts-alias-loader.mjs');

let failures = 0;
let assertions = 0;

function check(name, condition, detail) {
  assertions += 1;
  if (condition) {
    console.log(`  PASS  ${name}`);
    return true;
  }
  failures += 1;
  console.log(`  FAIL  ${name}${detail ? ` :: ${detail}` : ''}`);
  return false;
}

/** El cuerpo base64 de un PEM, sin cabecera/pie ni espacios. */
function bodyOf(pem) {
  return pem
    .replace(/-----(BEGIN|END) [A-Z ]*PRIVATE KEY-----/g, '')
    .replace(/[^A-Za-z0-9+/=]/g, '');
}

async function loadNormalizer() {
  const registerLoader = () => {
    const { register } = require('node:module');
    register(LOADER, pathToFileURL('./'));
  };

  const attempt = async () =>
    import(`${pathToFileURL(TARGET_MODULE).href}?t=${Date.now()}`);

  try {
    return await attempt();
  } catch {
    registerLoader();
    return attempt();
  }
}

(async () => {
  console.log('--- VERIFICACION: normalizacion PEM de FIREBASE_ADMIN_PRIVATE_KEY ---');

  let normalizeFirebasePrivateKey;
  try {
    const module = await loadNormalizer();
    normalizeFirebasePrivateKey = module.normalizeFirebasePrivateKey;
  } catch (error) {
    console.error(`[SIN_EVIDENCIA] No se pudo importar ${TARGET_MODULE}: ${error.message}`);
    process.exit(2);
  }

  if (typeof normalizeFirebasePrivateKey !== 'function') {
    console.error('[SIN_EVIDENCIA] `normalizeFirebasePrivateKey` no exportada por firebaseAdmin.ts');
    process.exit(2);
  }
  console.log('  OK    funcion bajo prueba cargada desde src/lib/firebaseAdmin.ts');

  // â”€â”€ Clave RSA 2048 real (PKCS#8, formato del service account de Google) â”€â”€â”€â”€
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  const originalBody = bodyOf(privateKey);
  const payload = Buffer.from('ear-os::firebase-admin::pem-normalization');

  /** Firma con el PEM devuelto y verifica con la pÃºblica: prueba byte a byte. */
  function signsCorrectly(pem, label) {
    try {
      const keyObject = crypto.createPrivateKey(pem);
      const signature = crypto.sign('sha256', payload, keyObject);
      const ok = crypto.verify('sha256', payload, crypto.createPublicKey(publicKey), signature);
      return check(`${label} -> createPrivateKey + firma/verificacion OK`, ok);
    } catch (error) {
      return check(`${label} -> createPrivateKey`, false, error.message);
    }
  }

  // Baseline: sin la normalizaciÃ³n, el valor aplanado DEBE fallar. Si no falla,
  // el escenario de producciÃ³n no se estÃ¡ reproduciendo y el test no vale nada.
  const flattened = privateKey.trim().replace(/\n/g, ' ');
  try {
    crypto.createPrivateKey(flattened);
    check(
      'control negativo: PEM aplanado CRUDO es rechazado por OpenSSL',
      false,
      'fue aceptado (escenario invalido)',
    );
  } catch (error) {
    check(
      'control negativo: PEM aplanado CRUDO reproduce error:1E08010C',
      /DECODER|unsupported|error:/i.test(String(error.message)),
      String(error.message),
    );
  }

  // â”€â”€ Caso 1: aplanado con ESPACIOS (el fallo real de Coolify) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const out1 = normalizeFirebasePrivateKey(flattened);
  check('caso 1 (espacios): devuelve un PEM', typeof out1 === 'string' && out1.length > 0);
  if (out1) {
    signsCorrectly(out1, 'caso 1 (espacios)');
    check('caso 1: cuerpo base64 identico al original', bodyOf(out1) === originalBody);
    check(
      'caso 1: lineas de 64 caracteres',
      out1.split('\n').slice(1, -2).every((line) => line.length <= 64 && line.length > 0),
    );
  }

  // â”€â”€ Caso 2: `\n` LITERALES (barra + ene escapada por el panel) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const literal = privateKey.trim().replace(/\n/g, '\\n');
  const out2 = normalizeFirebasePrivateKey(literal);
  check('caso 2 (\\n literales): devuelve un PEM', typeof out2 === 'string' && out2.length > 0);
  if (out2) {
    signsCorrectly(out2, 'caso 2 (\\n literales)');
    check('caso 2: cuerpo base64 identico al original', bodyOf(out2) === originalBody);
  }

  // â”€â”€ Caso 3: CRLF de Windows â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const crlf = privateKey.trim().replace(/\n/g, '\r\n');
  const out3 = normalizeFirebasePrivateKey(crlf);
  check('caso 3 (CRLF): devuelve un PEM', typeof out3 === 'string' && out3.length > 0);
  if (out3) {
    signsCorrectly(out3, 'caso 3 (CRLF)');
    check('caso 3: sin \\r residual', !out3.includes('\r'));
  }

  // â”€â”€ Caso 4: idempotencia (PEM correcto -> mismo PEM) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const out4a = normalizeFirebasePrivateKey(privateKey);
  const out4b = out4a === null ? null : normalizeFirebasePrivateKey(out4a);
  check(
    'caso 4 (idempotente): normalizar dos veces da el mismo PEM',
    out4a !== null && out4a === out4b,
  );
  if (out4a) signsCorrectly(out4a, 'caso 4 (idempotente)');

  // â”€â”€ Caso 5: espacios de relleno + tabulaciones alrededor â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const padded = `   \t${flattened.replace(/ /g, '\t')}   \n`;
  const out5 = normalizeFirebasePrivateKey(padded);
  check('caso 5 (tabs + relleno): devuelve un PEM', typeof out5 === 'string' && out5.length > 0);
  if (out5) signsCorrectly(out5, 'caso 5 (tabs + relleno)');

  // â”€â”€ Caso 6: entradas irrecuperables -> null (nunca excepcion) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  check('caso 6a: null -> null', normalizeFirebasePrivateKey(null) === null);
  check('caso 6b: undefined -> null', normalizeFirebasePrivateKey(undefined) === null);
  check('caso 6c: cadena vacia -> null', normalizeFirebasePrivateKey('   ') === null);
  check(
    'caso 6d: texto sin cabecera PEM -> null',
    normalizeFirebasePrivateKey('esto-no-es-una-clave') === null,
  );

  // â”€â”€ Caso 7: PKCS#1 (`BEGIN RSA PRIVATE KEY`) tambien se acepta â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const pkcs1 = crypto
    .generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
    })
    .privateKey;
  const out7 = normalizeFirebasePrivateKey(pkcs1.trim().replace(/\n/g, ' '));
  check('caso 7 (PKCS#1 aplanado): devuelve un PEM', typeof out7 === 'string' && out7.length > 0);
  if (out7) {
    try {
      crypto.createPrivateKey(out7);
      check('caso 7: PKCS#1 reconstruido parsea con OpenSSL', true);
    } catch (error) {
      check('caso 7: PKCS#1 reconstruido parsea con OpenSSL', false, error.message);
    }
  }

  console.log(`--- RESULTADO: ${assertions - failures}/${assertions} aserciones PASS ---`);
  if (failures > 0) {
    console.error(`PEM_NORMALIZATION=FAIL failures=${failures}`);
    process.exit(1);
  }
  console.log('PEM_NORMALIZATION=PASS');
})();
