import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

let _adminApp: ReturnType<typeof initializeApp> | null = null;

/**
 * Normaliza `FIREBASE_ADMIN_PRIVATE_KEY` a un PEM que `crypto.createPrivateKey`
 * acepta.
 *
 * ── PROBLEMA MEDIDO EN PRODUCCIÓN (Coolify) ─────────────────────────────────
 * La variable llega por el panel de entorno y sufre TRES deformaciones distintas
 * que antes acababan todas en el mismo error opaco:
 *   error:1E08010C:DECODER routines::unsupported
 *
 *   1. `\n` LITERALES (barra + ene) en lugar de saltos reales: el panel guarda
 *      el valor entre comillas y no interpreta los escapes de JSON.
 *   2. TODO EN UNA LÍNEA con espacios donde deberían ir los saltos: al pegar el
 *      JSON del service account sin escapar, los `\n` se convierten en espacios
 *      y el cuerpo base64 queda partido en trozos separados por espacios.
 *   3. CRLF de Windows y espacios de relleno al principio/final.
 *
 * ── CONTRATO ────────────────────────────────────────────────────────────────
 * Función PURA: no lee `process.env`, no lanza, no escribe. Recibe el valor
 * crudo y devuelve el PEM canónico, o `null` si el valor no es reconstruible
 * (así el llamador decide: degradar a "Firebase no configurado" es honesto;
 * inicializar `cert()` con basura produce un error de OpenSSL que nadie sabe
 * leer y tumba la ruta entera).
 *
 * Reglas aplicadas, en este orden:
 *   a) Normalizar finales de línea (CRLF/CR -> LF) y recortar.
 *   b) Convertir los `\n` literales en saltos reales.
 *   c) Si el resultado NO tiene saltos reales pero sí la cabecera y el pie PEM,
 *      reconstruir el bloque: cabecera, cuerpo troceado en líneas de 64
 *      caracteres, y pie. Acepta el cuerpo separado por espacios o tabulaciones.
 *   d) Si ya venía bien formado, devolverlo intacto (idempotente).
 *
 * @param raw Valor crudo de `FIREBASE_ADMIN_PRIVATE_KEY`.
 * @returns PEM canónico terminado en salto de línea, o `null` si es irrecuperable.
 */
export function normalizeFirebasePrivateKey(raw: string | undefined | null): string | null {
  if (typeof raw !== 'string') return null;

  // (a) Finales de línea homogéneos + recorte exterior. Sin esto un PEM con CRLF
  //     deja un `\r` colgando al final de cada línea de base64.
  let pem = raw.replace(/\r\n?/g, '\n').trim();
  if (pem.length === 0) return null;

  // (b) `\n` LITERALES -> salto real. El regex va contra la secuencia barra+ene,
  //     que es exactamente lo que devuelve el panel de Coolify.
  if (pem.includes('\\n')) {
    pem = pem.replace(/\\n/g, '\n').trim();
  }

  const HEADER = '-----BEGIN PRIVATE KEY-----';
  const FOOTER = '-----END PRIVATE KEY-----';
  const RSA_HEADER = '-----BEGIN RSA PRIVATE KEY-----';
  const RSA_FOOTER = '-----END RSA PRIVATE KEY-----';

  // Un panel de entorno puede dejar UN ESPACIO O TAB PEGADO a la cabecera
  // (`"   \t-----BEGIN PRIVATE KEY-----..."`). Como `trim()` sólo recorta los
  // extremos de la CADENA, ese carácter interior sobrevive y `includes(HEADER)`
  // devuelve false: el PEM se declaraba irrecuperable sin serlo.
  //
  // PEOR CASO MEDIDO: si el aplanado sustituye saltos por TABS, los delimitadores
  // se parten por dentro (`-----END\tPRIVATE\tKEY-----`). Se reparan primero los
  // delimitadores rotos y después se limpian los blancos de sus bordes.
  const BLANCO = '[ \\t\\n]+';
  pem = pem
    .replace(/-----BEGIN[ \t\n]+(?:RSA[ \t\n]+)?PRIVATE[ \t\n]+KEY-----/g, (match) =>
      match.includes('RSA') ? RSA_HEADER : HEADER,
    )
    .replace(/-----END[ \t\n]+(?:RSA[ \t\n]+)?PRIVATE[ \t\n]+KEY-----/g, (match) =>
      match.includes('RSA') ? RSA_FOOTER : FOOTER,
    )
    .replace(new RegExp(`${BLANCO}(-----BEGIN (?:RSA )?PRIVATE KEY-----)`, 'g'), '$1')
    .replace(new RegExp(`(-----END (?:RSA )?PRIVATE KEY-----)${BLANCO}`, 'g'), '$1')
    .trim();

  const isPkcs8 = pem.includes(HEADER) && pem.includes(FOOTER);
  const isPkcs1 = pem.includes(RSA_HEADER) && pem.includes(RSA_FOOTER);
  if (!isPkcs8 && !isPkcs1) {
    // Un PEM sin cabecera no es un PEM: mejor `null` que un error de OpenSSL.
    return null;
  }

  const header = isPkcs8 ? HEADER : RSA_HEADER;
  const footer = isPkcs8 ? FOOTER : RSA_FOOTER;

  // (c) ¿El cuerpo vino aplanado? Se extrae lo que hay ENTRE cabecera y pie y se
  //     elimina todo carácter que no sea base64 (espacios, tabulaciones, saltos).
  const bodyStart = pem.indexOf(header) + header.length;
  const bodyEnd = pem.indexOf(footer);
  if (bodyEnd <= bodyStart) return null;

  const body = pem.slice(bodyStart, bodyEnd).replace(/[^A-Za-z0-9+/=]/g, '');
  if (body.length === 0) return null;

  // (d) Reconstrucción canónica: líneas de 64 caracteres, que es el ancho que
  //     emite OpenSSL y el que espera su parser. Aunque el valor ya viniera
  //     correcto, reemitirlo así es idempotente y elimina cualquier residuo.
  const lines: string[] = [];
  for (let i = 0; i < body.length; i += 64) {
    lines.push(body.slice(i, i + 64));
  }

  return `${header}\n${lines.join('\n')}\n${footer}\n`;
}

export const getFirebaseAdminApp = () => {
  if (getApps().length > 0) {
    return getApps()[0];
  }
  if (_adminApp) {
    return _adminApp;
  }

  const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const privateKey = normalizeFirebasePrivateKey(process.env.FIREBASE_ADMIN_PRIVATE_KEY);

  if (projectId && clientEmail && privateKey) {
    _adminApp = initializeApp({
      credential: cert({
        projectId,
        clientEmail,
        privateKey,
      }),
    });
    return _adminApp;
  }

  return null;
};

export const adminAuth = new Proxy({} as ReturnType<typeof getAuth>, {
  get(_target, prop) {
    const app = getFirebaseAdminApp();
    if (!app) {
      if (prop === 'verifyIdToken') {
        return async () => {
          throw new Error('[FIREBASE_ADMIN] No configurado en el servidor');
        };
      }
      return undefined;
    }
    const authInstance = getAuth(app);
    const value = (authInstance as any)[prop];
    return typeof value === 'function' ? value.bind(authInstance) : value;
  }
});

