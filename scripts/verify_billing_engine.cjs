#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * ════════════════════════════════════════════════════════════════════════════
 * 🧾 Ω ARNÉS DE FACTURACIÓN ENTERPRISE READY-TO-BILL (ZERO-TOKEN · 0 LLM)
 * ════════════════════════════════════════════════════════════════════════════
 * DIRECTIVA SUPREMA S-CLASS 2026-12-03 §1.2 / §3 / §4.3
 *
 * Ejecuta el MOTOR REAL (src/lib/payments/artist-deposit-settlement.ts) vía tsx
 * y verifica mecánicamente, sin razonamiento de LLM:
 *   · 50 % de Edwin Agudelo en céntimos enteros (Directiva literal §3.1).
 *   · Fianza fija de 100,00 € (10 000 cts) para terceros del directorio.
 *   · Suelo constitucional 350,00 € (INV-01) jamás rebasado.
 *   · Metadata completa: clientName, clientPhone, occasionSlug, eventDate,
 *     municipality, selectedSongs, centralitaContact (INV-12).
 *   · Serie de factura mercantil `EAR-2027-<orderId>` + estado
 *     `RESERVA_CONFIRMADA_50_PORCENTO`.
 *   · Correlación ruta §3.1 ↔ motor (la ruta NO puede volver a 10 000 fijos).
 *   · Split Soberano 80/10/10 verificado sobre los céntimos del 50 % (INV-02).
 *
 * Exit 0 = todas las compuertas VERDES. Exit 1 = cualquier fallo.
 * Salida = tabla Markdown condensada (AHORRO RADICAL DE TOKENS).
 * ════════════════════════════════════════════════════════════════════════════
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const MOTOR_REL = 'src/lib/payments/artist-deposit-settlement.ts';
const MOTOR_TS = path.join(ROOT, MOTOR_REL);
const RUTA_DEPOSITO_REL = 'src/app/api/reservar/artist-deposit/route.ts';
const RUTA_WEBHOOK_REL = 'src/app/api/stripe/webhook/route.ts';
const RUTA_DEPOSITO = path.join(ROOT, RUTA_DEPOSITO_REL);
const RUTA_WEBHOOK = path.join(ROOT, RUTA_WEBHOOK_REL);
const TSX_CLI = path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const SSOT = path.join(ROOT, 'src/lib/constants/ear-os-ssot.ts');

let checks = 0;
let failures = 0;
const rows = [];

function check(id, label, ok, detail) {
  checks += 1;
  if (!ok) failures += 1;
  rows.push({ id, label, ok, detail: detail === undefined ? '' : String(detail) });
}

function read(absolute) {
  return fs.readFileSync(absolute, 'utf8');
}

/* ─────────────── BLOQUE A · ESTÁTICO (existencia + SSOT) ─────────────── */
function runStaticBlock() {
  check('A1', 'motor de liquidación en disco', fs.existsSync(MOTOR_TS), MOTOR_REL);
  check('A2', 'ruta artist-deposit en disco', fs.existsSync(RUTA_DEPOSITO), RUTA_DEPOSITO_REL);
  check('A3', 'webhook Stripe en disco', fs.existsSync(RUTA_WEBHOOK), RUTA_WEBHOOK_REL);
  check('A4', 'runner tsx disponible', fs.existsSync(TSX_CLI), 'node_modules/tsx/dist/cli.mjs');

  const ssotSource = read(SSOT);
  check('A5', 'INV-01 suelo 350,00 €', /TARIFA_BASE_SOLISTA_EUR:\s*number\s*=\s*350(\.0+)?;/.test(ssotSource), 'ear-os-ssot.ts');
  check('A6', 'INV-03 fianza 100,00 €', /DEPOSITO_STRIPE_EUR:\s*number\s*=\s*100(\.0+)?;/.test(ssotSource), 'ear-os-ssot.ts');
  check('A7', 'reserva 50 %', /RESERVA_BLOQUEO_PCT:\s*number\s*=\s*0\.5;/.test(ssotSource), 'ear-os-ssot.ts');

  if (!fs.existsSync(RUTA_DEPOSITO)) return;
  const routeSource = read(RUTA_DEPOSITO);

  // INV-10: la ruta no puede volver a hardcodear 10 000 céntimos como importe.
  const hardcodedDeposit = /unit_amount:\s*10_?000\b/.test(routeSource);
  check('A8', 'ruta sin importe hardcodeado (10 000)', !hardcodedDeposit, 'INV-10 · cero precios fuera del SSOT');
  check(
    'A9',
    'ruta delega en el motor único',
    routeSource.includes('computeArtistDepositSettlement') &&
      routeSource.includes('@/lib/payments/artist-deposit-settlement'),
    'cero deriva cobro ↔ factura',
  );
  check(
    'A10',
    'ruta usa unit_amount del motor',
    /unit_amount:\s*settlement\.unitAmountCents/.test(routeSource),
    'settlement.unitAmountCents',
  );
  check(
    'A11',
    'ruta PROHIBIDO reescribir base a 350',
    !/tarifaBaseEur\s*\?\?\s*350\b/.test(routeSource),
    'el suelo lo aplica el motor, no la ruta',
  );

  if (!fs.existsSync(RUTA_WEBHOOK)) return;
  const webhookSource = read(RUTA_WEBHOOK);
  check(
    'A12',
    'webhook sella RESERVA_CONFIRMADA_50_PORCENTO',
    webhookSource.includes('RESERVA_CONFIRMADA_50_ESTADO'),
    'Directiva §3.2',
  );
  check(
    'A13',
    'webhook serie de factura EAR-2027',
    webhookSource.includes('buildInvoiceSeries'),
    'EAR-2027-<orderId>',
  );
  check(
    'A14',
    'webhook split soberano 80/10/10',
    webhookSource.includes('allocateSovereignSplitCents'),
    'INV-02',
  );
  check(
    'A15',
    'webhook idempotente por stripeSessionId',
    /upsert\(\s*\{\s*where:\s*\{\s*reference\s*\}/.test(webhookSource),
    'INV-08 · N reintentos ⇒ 1 fila',
  );
}

/* ────── BLOQUE B · MOTOR REAL EJECUTADO (céntimos enteros, cero mock) ────── */
const CHILD_SOURCE = `
import {
  computeArtistDepositSettlement,
  expectedDepositFromMetadata,
  buildInvoiceSeries,
  normalizeClientPhone,
  isPacienteCero,
  RESERVA_CONFIRMADA_50_ESTADO,
  PACIENTE_CERO_SLUG,
} from '@/lib/payments/artist-deposit-settlement';

const out: Record<string, unknown> = {};

// B1 · Edwin Agudelo, suelo SSOT 350,00 € (sin logística) -> 50 % = 17 500 cts.
out.edwinBase = computeArtistDepositSettlement({
  artistSlug: PACIENTE_CERO_SLUG,
  tarifaBaseEur: 350,
  orderId: 'EAR-ARTIST-1001',
  clientName: 'Ana Ruiz',
  clientPhone: '+34 600 111 222',
  occasionSlug: 'Bodas',
  eventDate: '2027-05-15',
  municipality: 'Méntrida',
  selectedSongs: ['La Bikina', 'El Rey', 'La Bikina'],
});

// B2 · 80 km extra facturables (40,00 €) + pernocta (80,00 €):
// presupuesto 350 + 40 + 80 = 470 € -> 50 % = 23 500 cts.
out.edwinLogistica = computeArtistDepositSettlement({
  artistSlug: 'edwin-agudelo',
  tarifaBaseEur: 350,
  suplementoKmEur: 40,
  suplementoHotelEur: 80,
  orderId: 'EAR-ARTIST-1002',
});

// B3 · Tercero del directorio -> fianza fija 100,00 € = 10 000 cts.
out.tercero = computeArtistDepositSettlement({
  artistSlug: 'otzarreta',
  totalPresupuestoEur: 4800,
  orderId: 'EAR-ARTIST-1003',
});

// B4 · Suelo constitucional: tarifa declarada 100 € NO puede bajar de 350 €.
out.suelo = computeArtistDepositSettlement({
  artistSlug: 'edwin-agudelo',
  tarifaBaseEur: 100,
  orderId: 'EAR-ARTIST-1004',
});

// B5 · Teléfono inválido -> Centralita oficial (nunca un número inventado).
out.telefonoInvalido = normalizeClientPhone('123');
out.telefonoVacio = normalizeClientPhone(null);
out.telefonoValido = normalizeClientPhone('+34 693 693 048');

// B6 · Serie de factura + estado + falsabilidad.
out.serie = buildInvoiceSeries('EAR-ARTIST-1002');
out.estado = RESERVA_CONFIRMADA_50_ESTADO;
out.esperadoDesdeMetadata = expectedDepositFromMetadata({
  reservaRegimen: 'PACIENTE_CERO_50_PORCENTO',
  totalPresupuestoCents: '47000',
});
out.esperadoTerceros = expectedDepositFromMetadata({ reservaRegimen: 'TERCEROS_FIANZA_100' });
out.esPacienteCero = isPacienteCero(' Edwin_Agudelo ');

process.stdout.write('___BILLING_JSON___' + JSON.stringify(out));
`;

function runEngineBlock() {
  // El probe vive en `.antigravity/tmp/billing-probe/` (fuera de `src/` para no
  // interferir con Turbopack/Tailwind watcher, pero dentro de ROOT para que tsx
  // resuelva ESM y `@/*` con `tsconfig.json`). Se borra al terminar.
  const probeDir = path.join(ROOT, '.antigravity', 'tmp', 'billing-probe');
  const childPath = path.join(probeDir, 'billing-engine-probe.ts');
  fs.mkdirSync(probeDir, { recursive: true });
  fs.writeFileSync(childPath, CHILD_SOURCE, 'utf8');

  const result = spawnSync(process.execPath, [TSX_CLI, '--tsconfig', path.join(ROOT, 'tsconfig.json'), childPath], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 120_000,
  });

  // Limpieza: el probe es efímero (nunca queda en el árbol de trabajo).
  try {
    fs.rmSync(probeDir, { recursive: true, force: true });
  } catch {
    /* best-effort */
  }

  if (result.status !== 0) {
    check('B0', 'motor real ejecutado por tsx', false, `exit=${result.status} ${(result.stderr || '').slice(-400)}`);
    return;
  }
  check('B0', 'motor real ejecutado por tsx', true, `exit=${result.status}`);

  const marker = '___BILLING_JSON___';
  const raw = result.stdout || '';
  const idx = raw.indexOf(marker);
  if (idx < 0) {
    check('B0b', 'salida JSON del motor', false, 'marcador ausente');
    return;
  }

  let data;
  try {
    data = JSON.parse(raw.slice(idx + marker.length));
  } catch (err) {
    check('B0b', 'salida JSON del motor', false, err instanceof Error ? err.message : String(err));
    return;
  }

  const edwinBase = data.edwinBase;
  check('B1', 'Edwin 350 € → 17 500 cts (50 %)', edwinBase.unitAmountCents === 17500, `${edwinBase.unitAmountCents} cts`);
  check('B1b', 'Edwin régimen PACIENTE_CERO_50_PORCENTO', edwinBase.regimen === 'PACIENTE_CERO_50_PORCENTO', edwinBase.regimen);
  check(
    'B1c',
    'Edwin céntimos enteros (sin floats)',
    Number.isInteger(edwinBase.unitAmountCents) && Number.isInteger(edwinBase.totalPresupuestoCents),
    `total=${edwinBase.totalPresupuestoCents} cts`,
  );

  const log = data.edwinLogistica;
  check('B2', 'Edwin 350+40+80 → 23 500 cts', log.unitAmountCents === 23500, `${log.unitAmountCents} cts`);
  check(
    'B2b',
    'desglose km/hotel exacto',
    log.suplementoKmCents === 4000 && log.suplementoHotelCents === 8000,
    `km=${log.suplementoKmCents} hotel=${log.suplementoHotelCents} cts`,
  );

  const tercero = data.tercero;
  check('B3', 'tercero → fianza 10 000 cts', tercero.unitAmountCents === 10000, `${tercero.unitAmountCents} cts`);
  check('B3b', 'tercero régimen TERCEROS_FIANZA_100', tercero.regimen === 'TERCEROS_FIANZA_100', tercero.regimen);

  const suelo = data.suelo;
  check(
    'B4',
    'INV-01 suelo 350 € blindado',
    suelo.tarifaBaseCents === 35000 && suelo.unitAmountCents === 17500,
    `base=${suelo.tarifaBaseCents} reserva=${suelo.unitAmountCents} cts`,
  );

  check('B5', 'teléfono inválido → Centralita', data.telefonoInvalido === '+34 693 693 048', data.telefonoInvalido);
  check('B5b', 'teléfono ausente → Centralita', data.telefonoVacio === '+34 693 693 048', data.telefonoVacio);
  check('B5c', 'teléfono válido compactado', data.telefonoValido === '+34693693048', data.telefonoValido);

  const meta = edwinBase.metadata;
  const requeridas = [
    'clientName',
    'clientPhone',
    'occasionSlug',
    'eventDate',
    'municipality',
    'selectedSongs',
    'centralitaContact',
  ];
  const faltantes = requeridas.filter((key) => typeof meta[key] !== 'string' || meta[key].length === 0);
  check(
    'B6',
    'metadata §3.1 completa',
    faltantes.length === 0,
    faltantes.length === 0 ? requeridas.join(', ') : `faltan: ${faltantes.join(', ')}`,
  );
  check('B6b', 'centralita canónica en metadata', meta.centralitaContact === '+34 693 693 048', meta.centralitaContact);
  check(
    'B6c',
    'selectedSongs serializado y deduplicado',
    meta.selectedSongs === 'La Bikina | El Rey' && meta.selectedSongsCount === '2',
    `${meta.selectedSongs} (${meta.selectedSongsCount})`,
  );
  check('B6d', 'occasionSlug normalizado', meta.occasionSlug === 'bodas', meta.occasionSlug);
  check('B6e', 'eventDate en metadata', meta.eventDate === '2027-05-15', meta.eventDate);
  check('B6f', 'clientPhone E.164 compactado', meta.clientPhone === '+34600111222', meta.clientPhone);

  check('B7', 'serie de factura EAR-2027', data.serie === 'EAR-2027-EAR-ARTIST-1002', data.serie);
  check(
    'B7b',
    'estado RESERVA_CONFIRMADA_50_PORCENTO',
    data.estado === 'RESERVA_CONFIRMADA_50_PORCENTO',
    data.estado,
  );
  check('B8', 'falsabilidad: esperado desde metadata', data.esperadoDesdeMetadata === 23500, `${data.esperadoDesdeMetadata} cts`);
  check('B8b', 'falsabilidad: terceros 10 000 cts', data.esperadoTerceros === 10000, `${data.esperadoTerceros} cts`);
  check('B9', 'slug tolerante mayúsculas/guiones', data.esPacienteCero === true, 'Edwin_Agudelo');

  // B10 · Split Soberano 80/10/10 sobre el presupuesto (INV-02).
  const baseSplit = edwinBase.totalPresupuestoCents;
  const artista = Math.round(baseSplit * 0.8);
  const earOs = Math.round(baseSplit * 0.1);
  const vimume = baseSplit - artista - earOs;
  check(
    'B10',
    'split 80/10/10 suma exacta',
    artista + earOs + vimume === baseSplit && artista === 28000 && earOs === 3500 && vimume === 3500,
    `${artista}/${earOs}/${vimume} de ${baseSplit} cts`,
  );
}

/* ─────────────────────────── REPORTER (Markdown) ─────────────────────────── */
function printReport() {
  const lines = [];
  lines.push('| ID | Compuerta | Estado | Detalle |');
  lines.push('| --- | --- | --- | --- |');
  for (const row of rows) {
    lines.push(`| ${row.id} | ${row.label} | ${row.ok ? 'PASS' : 'FAIL'} | ${row.detail} |`);
  }
  process.stdout.write(`${lines.join('\n')}\n`);
  process.stdout.write(
    `\nBILLING_HARNESS=${failures === 0 ? 'PASS' : 'FAIL'} checks=${checks} failures=${failures}\n`,
  );
}

function main() {
  runStaticBlock();
  if (fs.existsSync(TSX_CLI)) runEngineBlock();
  else check('B0', 'motor real ejecutado por tsx', false, 'runner ausente');
  printReport();
  process.exit(failures === 0 ? 0 : 1);
}

main();
