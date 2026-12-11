/**
 * ════════════════════════════════════════════════════════════════════════════
 * EAR OS v15 · 03-GOVERNANCE · MANIFIESTO MCP FIRMADO (ED25519) — P-06
 * ════════════════════════════════════════════════════════════════════════════
 * Problema que resuelve: `CEO_TOOL_MANIFEST` vive en el mismo módulo que el
 * despachador. Cualquiera con permiso de escritura en el repo podía añadir una
 * herramienta al array y el servidor MCP la publicaba en `tools/list` sin que
 * nadie lo notara. La superficie MCP era CERRADA por código, pero no por
 * CRIPTOGRAFÍA.
 *
 * Diseño:
 *   1. `mcp-tools.manifest.json` — documento sancionado, con la lista de tools,
 *      el hash SHA-256 de cada `inputSchema` y `mutationsBlocked: 8`.
 *   2. `mcp-tools.manifest.sig.json` — firma Ed25519 del documento ANTERIOR
 *      (firma Base64 del cuerpo serializado de forma canónica) más la clave
 *      pública en formato SPKI Base64.
 *   3. `verifyMcpManifest()` — recomputa el hash del cuerpo, verifica la firma y
 *      compara los hashes de `inputSchema` contra los Zod REALES del servidor.
 *      Cualquier divergencia es rechazo, no advertencia.
 *
 * Regla de oro del despachador (fail-closed):
 *   · Tool fuera del manifiesto            ⇒ -32601.
 *   · Tool con `inputSchema` distinto      ⇒ -32601 (hash mismatch).
 *   · Manifiesto ilegible o firma inválida ⇒ -32601 (no hay superficie).
 *
 * Cero red. Cero secretos: la clave pública es, por definición, pública. La
 * privada solo se usa para firmar y NO vive en el repositorio.
 * Módulo de SERVIDOR (`node:crypto`): prohibido en `"use client"` (INV-07).
 * ════════════════════════════════════════════════════════════════════════════
 */

import { createHash, createPrivateKey, createPublicKey, sign, verify as cryptoVerify } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { z } from 'zod';

import {
  CEO_FORBIDDEN_TOOLS,
  CEO_TOOL_INPUT_SCHEMAS,
  CEO_TOOL_NAMES,
  type CeoToolName,
} from '@/lib/mcp/ceo-query-tools';

/** Ruta canónica del manifiesto sancionado y de su firma. */
export const MCP_MANIFEST_PATH = 'src/lib/ssot-v15/03-governance/mcp-tools.manifest.json';
export const MCP_MANIFEST_SIGNATURE_PATH = 'src/lib/ssot-v15/03-governance/mcp-tools.manifest.sig.json';

/** Número de mutaciones que el servidor MCP bloquea por contrato (§3). */
export const MCP_MUTATIONS_BLOCKED = 8 as const;
/** Algoritmo de firma. Ed25519: firma de 64 bytes, clave pública de 32 bytes. */
export const MCP_MANIFEST_ALG = 'Ed25519' as const;
/** Versión del formato del manifiesto. Un cambio de forma exige nueva versión. */
export const MCP_MANIFEST_VERSION = 1 as const;

/** Entrada del manifiesto: una herramienta sancionada. */
export interface McpManifestToolEntry {
  readonly name: string;
  readonly sideEffects: 'read-only';
  /** SHA-256 hex del JSON Schema canónico del `inputSchema` publicado. */
  readonly inputSchemaSha256: string;
}

/** Cuerpo firmado del manifiesto. */
export interface McpManifestBody {
  readonly version: number;
  readonly alg: typeof MCP_MANIFEST_ALG;
  readonly issuedAt: string;
  readonly issuer: string;
  readonly serverName: string;
  readonly mutationsBlocked: number;
  readonly tools: readonly McpManifestToolEntry[];
}

/** Documento completo que se persiste en disco. */
export interface McpManifestDocument {
  readonly body: McpManifestBody;
}

/** Sobre de firma. `publicKeySpkiBase64` permite verificar sin secretos. */
export interface McpManifestSignatureEnvelope {
  readonly alg: typeof MCP_MANIFEST_ALG;
  readonly publicKeySpkiBase64: string;
  /** Firma Base64 de `canonicalManifestPayload(body)`. */
  readonly signature: string;
}

/** Resultado cerrado de la verificación. */
export interface McpManifestVerification {
  readonly ok: boolean;
  readonly reasons: readonly string[];
  /** Tools sancionadas y verificadas. Vacío si `ok === false`. */
  readonly sanctioned: readonly CeoToolName[];
  readonly mutationsBlocked: number;
  readonly bodySha256: string | null;
  readonly checkedAt: string;
}

/** SHA-256 hex de una cadena UTF-8. */
export function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

/** JSON con claves ordenadas: base de la canonicalidad de la firma. */
function stableJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => stableJson(item)).join(',')}]`;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableJson(record[key])}`).join(',')}}`;
}

/**
 * Serialización canónica del cuerpo. Sin canonicidad, la firma dependería del
 * orden de claves que devuelva el parser de JSON.
 */
export function canonicalManifestPayload(body: McpManifestBody): string {
  return stableJson({
    alg: body.alg,
    issuedAt: body.issuedAt,
    issuer: body.issuer,
    mutationsBlocked: body.mutationsBlocked,
    serverName: body.serverName,
    tools: body.tools.map((tool) => ({
      inputSchemaSha256: tool.inputSchemaSha256,
      name: tool.name,
      sideEffects: tool.sideEffects,
    })),
    version: body.version,
  });
}

/**
 * Hash canónico de un `inputSchema` Zod. Se ordenan las claves del JSON Schema
 * porque `z.toJSONSchema` no garantiza un orden estable: sin ordenar, un bump
 * de Zod invalidaría el manifiesto sin que el contrato hubiera cambiado.
 */
export function inputSchemaSha256(schema: z.ZodType): string {
  return sha256Hex(stableJson(z.toJSONSchema(schema) as unknown));
}

/**
 * Construye el cuerpo del manifiesto a partir de los Zod REALES del servidor.
 * Lo usa el sellador (`npm run seal:mcp-manifest`) y el arnés para detectar que
 * el Zod en disco no ha cambiado desde la firma.
 */
export function buildManifestBody(options?: {
  readonly issuedAt?: string;
  readonly issuer?: string;
  readonly serverName?: string;
}): McpManifestBody {
  return {
    version: MCP_MANIFEST_VERSION,
    alg: MCP_MANIFEST_ALG,
    issuedAt: options?.issuedAt ?? new Date().toISOString(),
    issuer: options?.issuer ?? 'EAR-OS-ARCHITECT',
    serverName: options?.serverName ?? 'ear-os-ceo-mcp',
    mutationsBlocked: MCP_MUTATIONS_BLOCKED,
    tools: CEO_TOOL_NAMES.map((name) => ({
      name,
      sideEffects: 'read-only' as const,
      inputSchemaSha256: inputSchemaSha256(CEO_TOOL_INPUT_SCHEMAS[name]),
    })).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)),
  };
}

/** Firma el cuerpo con una clave privada Ed25519 (PEM PKCS#8). */
export function signManifestBody(
  body: McpManifestBody,
  privateKeyPem: string,
): McpManifestSignatureEnvelope {
  const privateKey = createPrivateKey(privateKeyPem);
  const signature = sign(null, Buffer.from(canonicalManifestPayload(body), 'utf8'), privateKey);
  const publicKeySpkiBase64 = createPublicKey(privateKey)
    .export({ type: 'spki', format: 'der' })
    .toString('base64');
  return { alg: MCP_MANIFEST_ALG, publicKeySpkiBase64, signature: signature.toString('base64') };
}

/** Lee y parsea un JSON del repo; `null` si falta o es ilegible. */
function readJson<T>(relPathValue: string, root: string): T | null {
  try {
    return JSON.parse(readFileSync(path.join(root, relPathValue), 'utf8')) as T;
  } catch {
    return null;
  }
}

/**
 * Verifica el manifiesto contra la criptografía y contra los Zod reales.
 * Fail-closed: cualquier duda deja `ok:false` con el motivo literal.
 *
 * @param root Raíz del proyecto (inyectable para el arnés).
 */
export function verifyMcpManifest(root: string = process.cwd()): McpManifestVerification {
  const checkedAt = new Date().toISOString();
  const reasons: string[] = [];

  const document = readJson<McpManifestDocument>(MCP_MANIFEST_PATH, root);
  if (document === null || typeof document.body !== 'object' || document.body === null) {
    return {
      ok: false,
      reasons: [`MANIFEST_MISSING_OR_MALFORMED: ${MCP_MANIFEST_PATH}`],
      sanctioned: [],
      mutationsBlocked: 0,
      bodySha256: null,
      checkedAt,
    };
  }

  const envelope = readJson<McpManifestSignatureEnvelope>(MCP_MANIFEST_SIGNATURE_PATH, root);
  if (
    envelope === null ||
    typeof envelope.signature !== 'string' ||
    typeof envelope.publicKeySpkiBase64 !== 'string'
  ) {
    return {
      ok: false,
      reasons: [`SIGNATURE_ENVELOPE_MISSING: ${MCP_MANIFEST_SIGNATURE_PATH}`],
      sanctioned: [],
      mutationsBlocked: 0,
      bodySha256: null,
      checkedAt,
    };
  }

  const body = document.body;
  const payload = canonicalManifestPayload(body);
  const bodySha256 = sha256Hex(payload);

  // 1. Firma Ed25519 sobre la serialización canónica.
  let signatureValid = false;
  try {
    const publicKey = createPublicKey({
      key: Buffer.from(envelope.publicKeySpkiBase64, 'base64'),
      format: 'der',
      type: 'spki',
    });
    signatureValid = cryptoVerify(
      null,
      Buffer.from(payload, 'utf8'),
      publicKey,
      Buffer.from(envelope.signature, 'base64'),
    );
  } catch (error) {
    reasons.push(`SIGNATURE_UNVERIFIABLE: ${error instanceof Error ? error.name : 'unknown'}`);
  }
  if (!signatureValid && reasons.length === 0) {
    reasons.push('SIGNATURE_INVALID: la firma Ed25519 no cubre el cuerpo del manifiesto.');
  }

  // 2. Contrato de mutaciones: 8 exactas, no un número cualquiera.
  if (body.mutationsBlocked !== MCP_MUTATIONS_BLOCKED) {
    reasons.push(
      `MUTATIONS_BLOCKED_MISMATCH: manifiesto=${String(body.mutationsBlocked)} contrato=${MCP_MUTATIONS_BLOCKED}`,
    );
  }
  if (body.alg !== MCP_MANIFEST_ALG) {
    reasons.push(`ALG_MISMATCH: manifiesto=${String(body.alg)} esperado=${MCP_MANIFEST_ALG}`);
  }

  // 3. La lista sancionada debe coincidir EXACTAMENTE con la del código. Una
  //    tool nueva sin firmar no entra; una tool retirada del manifiesto no existe.
  const manifestNames = body.tools.map((tool) => tool.name).sort();
  const codeNames = [...CEO_TOOL_NAMES].sort();
  const missingInManifest = codeNames.filter((name) => !manifestNames.includes(name));
  const extraInManifest = manifestNames.filter((name) => !codeNames.includes(name as CeoToolName));
  if (missingInManifest.length > 0) {
    reasons.push(`TOOL_NOT_SANCTIONED: ${missingInManifest.join(',')}`);
  }
  if (extraInManifest.length > 0) {
    reasons.push(`TOOL_UNKNOWN_IN_CODE: ${extraInManifest.join(',')}`);
  }

  // 4. Las 8 mutaciones prohibidas no pueden colarse en el manifiesto.
  const smuggled = (CEO_FORBIDDEN_TOOLS as readonly string[]).filter((name) =>
    manifestNames.includes(name),
  );
  if (smuggled.length > 0) {
    reasons.push(`MUTATION_IN_MANIFEST: ${smuggled.join(',')}`);
  }

  // 5. Cada `inputSchema` firmado debe seguir siendo el que el código valida.
  const sanctioned: CeoToolName[] = [];
  for (const tool of body.tools) {
    if (!(codeNames as readonly string[]).includes(tool.name)) continue;
    const name = tool.name as CeoToolName;
    const actual = inputSchemaSha256(CEO_TOOL_INPUT_SCHEMAS[name]);
    if (actual !== tool.inputSchemaSha256) {
      reasons.push(
        `SCHEMA_HASH_MISMATCH: ${name} firma=${tool.inputSchemaSha256.slice(0, 16)} real=${actual.slice(0, 16)}`,
      );
      continue;
    }
    sanctioned.push(name);
  }

  const ok = reasons.length === 0 && signatureValid && sanctioned.length === codeNames.length;
  return {
    ok,
    reasons,
    sanctioned: ok ? Object.freeze([...sanctioned].sort()) : [],
    mutationsBlocked: body.mutationsBlocked,
    bodySha256,
    checkedAt,
  };
}

/** Resultado cerrado de la verificación. */
export interface McpManifestVerification {
  readonly ok: boolean;
  readonly reasons: readonly string[];
  /** Tools sancionadas y verificadas. Vacío si `ok === false`. */
  readonly sanctioned: readonly CeoToolName[];
  readonly mutationsBlocked: number;
  readonly bodySha256: string | null;
  readonly checkedAt: string;
}
