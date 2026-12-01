/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · ALMACENAMIENTO S3-COMPATIBLE CON PRESIGNED PUT (W53_T18)
 * ════════════════════════════════════════════════════════════════════════════
 * Sustituye el disco local por un bucket S3-compatible (R2, MinIO, AWS…)
 * mediante subida directa con URL prefirmada (SigV4), registrando `MediaAsset`
 * con sha256 y bytes. SIN SDK de AWS: la firma SigV4 es pura (node:crypto).
 *
 * Contrato:
 *   1. ENV (SSOT): S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_ACCESS_KEY_ID,
 *      S3_SECRET_ACCESS_KEY, S3_PUBLIC_BASE_URL (opcional, endpoint por defecto).
 *      Sin la configuración completa NO se firma nada: se declara la falta.
 *   2. SIGV4: `X-Amz-SignedHeaders=host;content-type` y payload
 *      `UNSIGNED-PAYLOAD` (subida directa desde navegador). Expiración
 *      acotada 60..3600 s (por defecto 900 s): la URL no vive para siempre.
 *   3. LÍMITES POR TIPO: IMAGE 10 MB · AUDIO 150 MB · VIDEO 500 MB ·
 *      DOCUMENT 20 MB. Bytes SIEMPRE enteros.
 *   4. FALLBACK LOCAL solo desarrollo: producción sin S3 → el endpoint responde
 *      503, jamás escribe en disco un "verde" falso (AF-5).
 *   5. Cero `any`. Cero secretos en la URL pública: el presign solo firma.
 * ════════════════════════════════════════════════════════════════════════════
 */
import { createHash, createHmac } from 'node:crypto';

export type MediaKind = 'IMAGE' | 'VIDEO' | 'AUDIO' | 'DOCUMENT';

/** Límite duro por tipo de media, en BYTES enteros. */
export const MEDIA_TYPE_LIMITS_BYTES: Readonly<Record<MediaKind, number>> = {
  IMAGE: 10 * 1024 * 1024,
  AUDIO: 150 * 1024 * 1024,
  VIDEO: 500 * 1024 * 1024,
  DOCUMENT: 20 * 1024 * 1024,
};

/** Configuración S3 validada. La URL pública puede diferir del endpoint. */
export interface S3Config {
  readonly endpoint: string;
  readonly region: string;
  readonly bucket: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
  readonly publicBaseUrl: string;
}

/** Carga y valida la configuración S3 desde el entorno. null = no configurada. */
export function loadS3Config(env: NodeJS.ProcessEnv = process.env): S3Config | null {
  const endpoint = env.S3_ENDPOINT;
  const region = env.S3_REGION;
  const bucket = env.S3_BUCKET;
  const accessKeyId = env.S3_ACCESS_KEY_ID;
  const secretAccessKey = env.S3_SECRET_ACCESS_KEY;
  if (
    endpoint === undefined ||
    region === undefined ||
    bucket === undefined ||
    accessKeyId === undefined ||
    secretAccessKey === undefined
  ) {
    return null;
  }
  const base = `https://${endpoint}`;
  const parsed = new URL(base);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  const publicBaseUrl = env.S3_PUBLIC_BASE_URL ?? base;
  return {
    endpoint: base,
    region,
    bucket,
    accessKeyId,
    secretAccessKey,
    publicBaseUrl: publicBaseUrl.replace(/\/+$/, ''),
  };
}

/** El fallback a disco local SOLO existe en desarrollo (prohibido en prod). */
export function isLocalFallbackAllowed(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV !== 'production';
}

/** Deriva el tipo de MediaAsset desde el Content-Type (null = no soportado). */
export function mimeToKind(contentType: string): MediaKind | null {
  if (contentType.startsWith('audio/')) return 'AUDIO';
  if (contentType.startsWith('video/')) return 'VIDEO';
  if (contentType.startsWith('image/')) return 'IMAGE';
  if (
    contentType === 'application/pdf' ||
    contentType === 'application/zip' ||
    contentType.startsWith('text/') ||
    contentType === 'application/msword' ||
    contentType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return 'DOCUMENT';
  }
  return null;
}

/** Nombre de archivo saneado: solo basename, caracteres seguros, <= 120. */
export function safeFileName(raw: string): string {
  const base = raw.split(/[\\/]/).pop() ?? '';
  const cleaned = base.replace(/[^\w.\- ()áéíóúüñÁÉÍÓÚÜÑ]/g, '_').slice(0, 120);
  return cleaned.trim().length > 0 ? cleaned : 'file.bin';
}

/** Extensión del archivo (minúsculas, sin puntos extra) o cadena vacía. */
export function extensionOf(fileName: string): string {
  const match = /\.([A-Za-z0-9]{1,8})$/.exec(fileName);
  return match === null ? '' : `.${match[1].toLowerCase()}`;
}

/** Clave canónica del objeto: artistas/<artistId>/<uuid><ext>. */
export function objectKey(artistId: string, fileName: string, id: string): string {
  return `artists/${encodeURIComponent(artistId)}/${id}${extensionOf(fileName)}`;
}

/** URL pública del objeto (para `MediaAsset.url`). */
export function publicUrlOf(config: S3Config, key: string): string {
  return `${config.publicBaseUrl}/${key}`;
}

// ── SigV4 puro (AWS Signature Version 4): sin SDK, sin red ──────────────────

function hmac(key: Buffer | string, data: string): Buffer {
  return createHmac('sha256', key).update(data, 'utf8').digest();
}

function sha256hex(data: string): string {
  return createHash('sha256').update(data, 'utf8').digest('hex');
}

function toAmzDate(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function toDateStamp(date: Date): string {
  return date.toISOString().slice(0, 10).replace(/-/g, '');
}

/** Codificación URI de SigV4: sin doble-codificar la barra (parametrizable). */
function uriEncode(input: string, encodeSlash: boolean): string {
  return encodeURIComponent(input)
    .replace(/[!'()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`)
    .replace(/%2F/g, encodeSlash ? '%2F' : '/');
}

/** Presigned PUT firmado en este proceso; sin red, sin SDK. */
export interface PresignedUpload {
  readonly method: 'PUT';
  readonly url: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly expiresInSec: number;
}

/**
 * Genera una URL prefirmada para subir un objeto con PUT directo.
 * `X-Amz-Expires` acotado a [60, 3600]s; el payload va `UNSIGNED-PAYLOAD`
 * (el navegador no calcula el hash canónico del cuerpo antes de subir).
 */
export function createPresignedPut(
  config: S3Config,
  input: { readonly key: string; readonly contentType: string; readonly expiresInSec?: number },
  now: Date = new Date(),
): PresignedUpload {
  const expiresInSec = Math.min(Math.max(input.expiresInSec ?? 900, 60), 3600);
  const amzDate = toAmzDate(now);
  const dateStamp = toDateStamp(now);
  const encodedKey = uriEncode(input.key, true);
  const host = new URL(config.endpoint).host;

  const credential = [
    config.accessKeyId,
    dateStamp,
    config.region,
    's3',
    'aws4_request',
  ].join('/');

  const canonicalQuery = [
    'X-Amz-Algorithm=AWS4-HMAC-SHA256',
    `X-Amz-Credential=${uriEncode(credential, true)}`,
    `X-Amz-Date=${amzDate}`,
    `X-Amz-Expires=${expiresInSec}`,
    'X-Amz-SignedHeaders=host;content-type',
  ]
    .sort()
    .join('&');

  const canonicalHeaders = `host:${host}\ncontent-type:${input.contentType}\n`;
  const signedHeaders = 'host;content-type';

  const canonicalRequest = [
    'PUT',
    `/${encodedKey}`,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const scope = `${dateStamp}/${config.region}/s3/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256hex(canonicalRequest)].join(
    '\n',
  );

  const dateKey = hmac(`AWS4${config.secretAccessKey}`, dateStamp);
  const regionKey = hmac(dateKey, config.region);
  const serviceKey = hmac(regionKey, 's3');
  const signingKey = hmac(serviceKey, 'aws4_request');
  const signature = createHmac('sha256', signingKey).update(stringToSign, 'utf8').digest('hex');

  const url = `${config.endpoint}/${encodedKey}?${canonicalQuery}&X-Amz-Signature=${signature}`;
  return {
    method: 'PUT',
    url,
    headers: { 'Content-Type': input.contentType },
    expiresInSec,
  };
}
