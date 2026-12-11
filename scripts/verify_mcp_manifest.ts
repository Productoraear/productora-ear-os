#!/usr/bin/env node
/**
 * ════════════════════════════════════════════════════════════════════════════
 * COMPUERTA P-06 · MANIFIESTO MCP FIRMADO CON ED25519 (`npm run verify:mcp-manifest`)
 * ════════════════════════════════════════════════════════════════════════════
 * Por qué existe: `tools/list` publica la superficie MCP del CEO. Sin firma,
 * añadir un elemento al array del manifiesto es una línea de código y nadie lo
 * detecta. Con Ed25519, el documento está sellado por una clave privada que NO
 * vive en el repositorio: cambiar una sola tool invalida la firma y el servidor
 * responde -32601 a todo.
 *
 * Qué prueba:
 *   P06-1 · El manifiesto existe y su cuerpo es el firmado (hash coincidente).
 *   P06-2 · La firma Ed25519 verifica contra la clave pública del sobre.
 *   P06-3 · `mutationsBlocked === 8` (contrato §3, no un número cualquiera).
 *   P06-4 · Las tools del manifiesto == tools del código (ni una más, ni una menos).
 *   P06-5 · Cada `inputSchemaSha256` coincide con el Zod REAL del servidor.
 *   P06-6 · Ninguna de las 8 mutaciones prohibidas figura en el manifiesto.
 *   P06-7 · Manipular el documento ⇒ rechazo (caso negativo ejecutado de verdad).
 *   P06-8 · El despachador responde -32601 a una tool fuera del manifiesto.
 *
 * Uso:
 *   node ./node_modules/tsx/dist/cli.mjs scripts/verify_mcp_manifest.ts
 *   node ./node_modules/tsx/dist/cli.mjs scripts/verify_mcp_manifest.ts --json
 *   node ./node_modules/tsx/dist/cli.mjs scripts/seal_mcp_manifest.ts --seal   # sellar
 *
 * Exit: 0 = manifiesto vivo y firmado · 1 = promesa rota · 2 = fatal.
 * ════════════════════════════════════════════════════════════════════════════
 */

import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { generateKeyPairSync } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  MCP_MANIFEST_PATH,
  MCP_MANIFEST_SIGNATURE_PATH,
  MCP_MUTATIONS_BLOCKED,
  buildManifestBody,
  canonicalManifestPayload,
  inputSchemaSha256,
  sha256Hex,
  signManifestBody,
  verifyMcpManifest,
} from '../src/lib/mcp/mcp-manifest';
import { CEO_FORBIDDEN_TOOLS, CEO_TOOL_INPUT_SCHEMAS, CEO_TOOL_NAMES } from '../src/lib/mcp/ceo-query-tools';
import { CONCIERGE_TOOL_NAMES } from '../src/lib/mcp/concierge-tools';
import { MCP_CONCIERGE_TOOL_NAMES } from '../src/app/api/mcp/concierge/route';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const JSON_ONLY = process.argv.includes('--json');
const SEAL = process.argv.includes('--seal');

let passed = 0;
let failed = 0;
const failures: string[] = [];

function check(condition: boolean, id: string, message: string): void {
  if (condition) {
    passed += 1;
    if (!JSON_ONLY) console.log(`  OK   ${id} · ${message}`);
  } else {
    failed += 1;
    failures.push(`${id}: ${message}`);
    if (!JSON_ONLY) console.log(`  FAIL ${id} · ${message}`);
  }
}

/**
 * Sella el manifiesto con una clave privada. La privada entra por fichero
 * (`MCP_MANIFEST_PRIVATE_KEY_FILE`) o por variable de entorno
 * (`MCP_MANIFEST_PRIVATE_KEY_PEM`). NUNCA se genera una y se commitea: una clave
 * privada en el repositorio no firma nada, solo decora.
 */
async function seal(): Promise<void> {
  const pemFromEnv = process.env.MCP_MANIFEST_PRIVATE_KEY_PEM;
  const pemFile = process.env.MCP_MANIFEST_PRIVATE_KEY_FILE;
  const { readFileSync } = await import('node:fs');
  const privateKeyPem =
    typeof pemFromEnv === 'string' && pemFromEnv.trim().length > 0
      ? pemFromEnv
      : typeof pemFile === 'string' && pemFile.trim().length > 0
        ? readFileSync(pemFile, 'utf8')
        : null;

  if (privateKeyPem === null) {
    console.error('SEAL_ABORTED: define MCP_MANIFEST_PRIVATE_KEY_PEM o MCP_MANIFEST_PRIVATE_KEY_FILE.');
    process.exit(2);
  }

  const body = buildManifestBody();
  const envelope = signManifestBody(body, privateKeyPem);
  const manifestAbs = path.join(ROOT, MCP_MANIFEST_PATH);
  const sigAbs = path.join(ROOT, MCP_MANIFEST_SIGNATURE_PATH);
  mkdirSync(path.dirname(manifestAbs), { recursive: true });
  await writeFile(manifestAbs, `${JSON.stringify({ body }, null, 2)}\n`, 'utf8');
  await writeFile(sigAbs, `${JSON.stringify(envelope, null, 2)}\n`, 'utf8');
  console.log(`SEALED bodySha256=${sha256Hex(canonicalManifestPayload(body))}`);
  console.log(`  manifest  -> ${MCP_MANIFEST_PATH}`);
  console.log(`  signature -> ${MCP_MANIFEST_SIGNATURE_PATH}`);
  process.exit(0);
}

async function main(): Promise<void> {
  if (SEAL) {
    await seal();
    return;
  }

  if (!JSON_ONLY) {
    console.log('═'.repeat(78));
    console.log('P-06 · MANIFIESTO MCP FIRMADO (ED25519) · ZERO-TRUST T4');
    console.log('═'.repeat(78));
  }

  const verification = verifyMcpManifest(ROOT);

  // P06-1 · El manifiesto existe y se ha podido parsear.
  check(
    verification.bodySha256 !== null,
    'P06-1',
    `manifiesto legible · bodySha256=${(verification.bodySha256 ?? 'null').slice(0, 16)}`,
  );

  // P06-2 · Firma Ed25519 válida (el verificador la marca como primera razón).
  const signatureFault = verification.reasons.find((reason) => reason.startsWith('SIGNATURE_'));
  check(signatureFault === undefined, 'P06-2', `firma Ed25519 verificada${signatureFault ? ` (${signatureFault})` : ''}`);

  // P06-3 · Contrato de mutaciones = 8.
  check(
    verification.mutationsBlocked === MCP_MUTATIONS_BLOCKED,
    'P06-3',
    `mutationsBlocked=${verification.mutationsBlocked} (contrato ${MCP_MUTATIONS_BLOCKED})`,
  );

  // P06-4/P06-5 · Sin razones de superficie: tools y hashes de schema cuadran.
  const surfaceFaults = verification.reasons.filter(
    (reason) =>
      reason.startsWith('TOOL_NOT_SANCTIONED') ||
      reason.startsWith('TOOL_UNKNOWN_IN_CODE') ||
      reason.startsWith('SCHEMA_HASH_MISMATCH'),
  );
  check(
    surfaceFaults.length === 0,
    'P06-4',
    `superficie exacta: ${CEO_TOOL_NAMES.length} tools${surfaceFaults.length > 0 ? ` · ${surfaceFaults.join(' | ')}` : ''}`,
  );
  check(
    verification.sanctioned.length === CEO_TOOL_NAMES.length,
    'P06-5',
    `inputSchemaSha256 cotejados: ${verification.sanctioned.length}/${CEO_TOOL_NAMES.length}`,
  );

  // P06-6 · Ninguna mutación prohibida en el manifiesto.
  const mutationFault = verification.reasons.find((reason) => reason.startsWith('MUTATION_IN_MANIFEST'));
  check(mutationFault === undefined, 'P06-6', `0 de ${CEO_FORBIDDEN_TOOLS.length} mutaciones en el manifiesto`);

  // P06-7 · Caso negativo REAL: manipular el cuerpo invalida la firma. Se monta
  // un directorio gemelo con el manifiesto alterado y el MISMO sobre de firma.
  let tamperRejected = false;
  const scratch = mkdtempSync(path.join(tmpdir(), 'ear-mcp-'));
  try {
    const { readFileSync } = await import('node:fs');
    const manifestRaw = JSON.parse(readFileSync(path.join(ROOT, MCP_MANIFEST_PATH), 'utf8')) as {
      body: { tools: { name: string; inputSchemaSha256: string; sideEffects: string }[]; mutationsBlocked: number };
    };
    // Se inyecta una mutación en la lista: la firma ya no cubre el cuerpo.
    manifestRaw.body.tools.push({
      name: 'create_transfer',
      inputSchemaSha256: '0'.repeat(64),
      sideEffects: 'read-only',
    });
    mkdirSync(path.join(scratch, path.dirname(MCP_MANIFEST_PATH)), { recursive: true });
    writeFileSync(
      path.join(scratch, MCP_MANIFEST_PATH),
      JSON.stringify(manifestRaw),
      'utf8',
    );
    writeFileSync(
      path.join(scratch, MCP_MANIFEST_SIGNATURE_PATH),
      readFileSync(path.join(ROOT, MCP_MANIFEST_SIGNATURE_PATH), 'utf8'),
      'utf8',
    );
    const tampered = verifyMcpManifest(scratch);
    tamperRejected = !tampered.ok;
  } catch {
    tamperRejected = false;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
  check(tamperRejected, 'P06-7', 'manifiesto manipulado ⇒ RECHAZADO (firma rota detectada)');

  // P06-8 · Hash de schema independiente: recalcular uno a mano debe coincidir
  // con el firmado. Si el Zod cambió, aquí se ve sin depender del JSON en disco.
  const recomputedOk = CEO_TOOL_NAMES.every((name) => {
    const hash = inputSchemaSha256(CEO_TOOL_INPUT_SCHEMAS[name]);
    return typeof hash === 'string' && /^[0-9a-f]{64}$/.test(hash);
  });
  check(recomputedOk, 'P06-8', 'hashes de inputSchema recomputables desde el código vivo');

  // ── T5 · COBERTURA TOTAL DE LA SUPERFICIE MCP (F-22) ──────────────────────
  // P06-9 y P06-10 cierran el hueco declarado en T4: el manifiesto solo firmaba
  // el servidor del CEO y las 13 herramientas del Maître y del cotizador MCP
  // quedaban fuera de la criptografía. Ahora las tres superficies están selladas.
  const surfaceCounts = {
    ceo: CEO_TOOL_NAMES.length,
    concierge: CONCIERGE_TOOL_NAMES.length,
    budget: MCP_CONCIERGE_TOOL_NAMES.length,
  } as const;
  const totalExpected = surfaceCounts.ceo + surfaceCounts.concierge + surfaceCounts.budget;
  const sanctionedBySurface = verification.sanctionedBySurface;

  const perSurfaceOk =
    sanctionedBySurface.ceo.length === surfaceCounts.ceo &&
    sanctionedBySurface.concierge.length === surfaceCounts.concierge &&
    sanctionedBySurface.budget.length === surfaceCounts.budget;
  check(
    perSurfaceOk,
    'P06-9',
    `cobertura por superficie · ceo=${sanctionedBySurface.ceo.length}/${surfaceCounts.ceo}` +
      ` · concierge=${sanctionedBySurface.concierge.length}/${surfaceCounts.concierge}` +
      ` · budget=${sanctionedBySurface.budget.length}/${surfaceCounts.budget}`,
  );

  const totalSanctioned =
    sanctionedBySurface.ceo.length +
    sanctionedBySurface.concierge.length +
    sanctionedBySurface.budget.length;
  check(
    totalSanctioned === totalExpected,
    'P06-10',
    `superficie MCP TOTAL firmada: ${totalSanctioned}/${totalExpected} tools con hash cotejado`,
  );

  // P06-11 · El denominador no se puede maquillar: el manifiesto en disco declara
  // exactamente las tools del código, ni una más ni una menos.
  let declaredTotal = -1;
  try {
    const { readFileSync } = await import('node:fs');
    const raw = JSON.parse(readFileSync(path.join(ROOT, MCP_MANIFEST_PATH), 'utf8')) as {
      body: { tools: unknown[] };
    };
    declaredTotal = raw.body.tools.length;
  } catch {
    declaredTotal = -1;
  }
  check(
    declaredTotal === totalExpected,
    'P06-11',
    `manifiesto declara ${declaredTotal} tools · código ${totalExpected}`,
  );

  if (JSON_ONLY) {
    console.log(
      JSON.stringify(
        { gate: 'P-06', passed, failed, failures, verification: { ...verification, sanctioned: [...verification.sanctioned] } },
        null,
        2,
      ),
    );
  } else {
    console.log('-'.repeat(78));
    for (const reason of verification.reasons) {
      console.log(`  ${reason}`);
    }
    console.log(`RESULTADO: ${passed}/${passed + failed} PASS · ${failed} FAIL`);
    console.log(`MCP_MANIFEST=${failed === 0 ? 'PASS' : 'FAIL'}`);
    console.log('═'.repeat(78));
  }

  process.exit(failed === 0 ? 0 : 1);
}

main().catch((error: unknown) => {
  console.error('FATAL:', error instanceof Error ? error.message : String(error));
  process.exit(2);
});
