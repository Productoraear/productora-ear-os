/**
 * ════════════════════════════════════════════════════════════════════════════
 * TEST DE CONTRATO · DEPÓSITO `/reservar/solista` Y LEAD INTAKE n8n
 * ════════════════════════════════════════════════════════════════════════════
 * Cierra los tres defectos P0 medidos en la auditoría de cierre:
 *
 *   C1. El enlace del generador del CEO enviaba el NOMBRE comercial del formato,
 *       no su id → `readLandingAttribution` no lo homologaba y el configurador
 *       caía al perfil por defecto (350 €) aunque se hubiera cotizado 1.300 €.
 *       Contrato: id de formato → `getArtistFormat` devuelve el MISMO perfil.
 *
 *   C2. `totalEstimado` se guardaba tal cual llegaba del navegador. Contrato:
 *       un importe manipulado produce `ok:false` (⇒ HTTP 400) y NUNCA un
 *       presupuesto aceptado; el importe canónico coincide al céntimo.
 *
 *   C3. El generador enviaba a `/api/webhooks/call-center-intake` un cuerpo que
 *       su Zod rechazaba con 400, y el `catch {}` vacío lo convertía en
 *       «Lead registrado en n8n». Contrato: el payload compila con el esquema
 *       y la respuesta se traduce a la verdad (`delivered`/`delivered:null`).
 *
 * Ejecución: node ./node_modules/tsx/dist/cli.mjs src/lib/reservar/__tests__/solista-deposit-contract.test.ts
 * Salida: Exit Code 0 si todas las aserciones pasan; 1 en caso contrario.
 * ════════════════════════════════════════════════════════════════════════════
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

import { getArtistFormat, ARTIST_FORMATS } from '../solista-catalog';
import { MARIACHI_FORMATS } from '../../mariachi/mariachi-formats';
import { readLandingAttribution } from '../landing-attribution';
import {
  SOLISTA_PRESUPUESTO_ERROR_CODE,
  computeSolistaPresupuesto,
  resolveSolistaFormat,
  verifySolistaPresupuesto,
} from '../solista-pricing';
import { buildReservaSolistaLink } from '../solista-link';
import {
  CENTRALITA_E164,
  buildLeadIntakeId,
  buildLeadIntakePayload,
  describeLeadIntakeResponse,
} from '../../whatsapp/lead-intake-contract';
import { TARIFA_BASE_SOLISTA_EUR } from '../../constants/ear-os-ssot';

let passed = 0;
function check(label: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`  PASS ${label}`);
}

/**
 * Espejo EXACTO del `leadIntakeSchema` de
 * `src/app/api/webhooks/call-center-intake/route.ts`. Si alguien cambia el
 * Zod de la ruta y no este espejo, el test deja de probar el contrato real:
 * por eso el mensaje de fallo cita la ruta.
 */
const leadIntakeSchema = z.object({
  leadId: z
    .string()
    .min(8)
    .max(64)
    .regex(/^[A-Za-z0-9_-]+$/),
  channel: z.enum(['whatsapp', 'call']),
  intent: z
    .string()
    .min(3)
    .max(64)
    .regex(/^[a-z0-9_.-]+$/),
  surface: z.enum(['floating_cta', 'mobile_dock', 'inline']).optional(),
  phone: z.string().regex(/^\+[1-9]\d{6,14}$/),
  origin: z
    .string()
    .min(1)
    .max(180)
    .regex(/^\/[A-Za-z0-9\-._~/%]*$/),
  timestamp: z
    .string()
    .min(20)
    .max(32)
    .refine((value) => !Number.isNaN(Date.parse(value))),
});

console.log('CONTRATO DEPÓSITO SOLISTA + LEAD INTAKE n8n');

/* ── C1 · Formato: id → getArtistFormat (mismo perfil, mismo precio) ──────── */
check('C1 cada perfil del catálogo se resuelve por su propio id', () => {
  for (const perfil of ARTIST_FORMATS) {
    const resuelto = getArtistFormat(perfil.id);
    assert.ok(resuelto, `getArtistFormat('${perfil.id}') devolvió null`);
    assert.equal(resuelto?.id, perfil.id);
    assert.equal(resuelto?.baseRate, perfil.baseRate);
  }
});

check('C1 los 4 formatos SSOT mariachi resuelven a un perfil con precio canónico', () => {
  for (const formato of MARIACHI_FORMATS) {
    const perfil = resolveSolistaFormat(formato.id);
    assert.ok(perfil, `Sin perfil del configurador para el formato SSOT '${formato.id}'`);
    assert.equal(perfil?.ssotFormatId, formato.id);
    assert.equal(
      perfil?.baseRate,
      formato.basePrice,
      `Deriva de precio en '${formato.id}': ${perfil?.baseRate} vs ${formato.basePrice}`,
    );
  }
});

check('C1 el enlace viaja con el ID del formato, no con el nombre comercial', () => {
  const enlace = buildReservaSolistaLink({
    formato: 'mariachi-gran-ensamble',
    fecha: '2027-06-12',
    ref: 'wa_ceo',
  });
  const params = new URLSearchParams(enlace.query);

  assert.equal(params.get('landingFormatId'), 'mariachi-gran-ensamble');
  assert.equal(params.get('formato'), 'monumental', 'El id SSOT debe homologarse en ?formato=');
  assert.equal(params.get('fecha'), '2027-06-12');

  // El nombre comercial JAMÁS puede viajar como formato: es lo que rompía la
  // preselección y devolvía la reserva al perfil por defecto de 350 €.
  for (const perfil of ARTIST_FORMATS) {
    assert.ok(
      !enlace.url.includes(encodeURIComponent(perfil.name)),
      `La URL filtró el nombre comercial '${perfil.name}'`,
    );
  }
});

check('C1 ?formato=<id SSOT> preselecciona el perfil correcto en el configurador', () => {
  const attribution = readLandingAttribution('?formato=monumental&landing=mariachi-imperial-bilbao');
  assert.equal(attribution.artistProfileId, 'mariachi-gran-ensamble');
  const perfil = getArtistFormat(attribution.artistProfileId);
  assert.ok(perfil);
  assert.equal(perfil.baseRate, MARIACHI_FORMATS[3].basePrice);
  assert.ok(perfil.baseRate > TARIFA_BASE_SOLISTA_EUR, 'El ensamble debe cotizar por encima del suelo');
});

check('C1 un id desconocido degrada a null sin lanzar (cero bloqueo de venta)', () => {
  assert.equal(getArtistFormat('formato-inexistente'), null);
  assert.equal(resolveSolistaFormat(undefined), null);
  const attribution = readLandingAttribution('?formato=formato-inexistente');
  assert.equal(attribution.artistProfileId, null);
});

/* ── C2 · totalEstimado manipulado ⇒ 400 (ok:false) ───────────────────────── */
check('C2 el presupuesto canónico respeta la tarifa del SSOT', () => {
  const presupuesto = computeSolistaPresupuesto({ formato: 'edwin-solista', distanciaKm: 0 });
  assert.equal(presupuesto.tarifaBaseEur, TARIFA_BASE_SOLISTA_EUR);
  assert.equal(presupuesto.totalCents, Math.round(TARIFA_BASE_SOLISTA_EUR * 100));
});

check('C2 un totalEstimado manipulado se rechaza con el código de máquina', () => {
  const canonico = computeSolistaPresupuesto({ formato: 'mariachi-gran-ensamble', distanciaKm: 0 });
  const veredicto = verifySolistaPresupuesto({
    formato: 'mariachi-gran-ensamble',
    distanciaKm: 0,
    totalEstimado: TARIFA_BASE_SOLISTA_EUR,
  });

  assert.equal(veredicto.ok, false, 'Un importe por debajo del canónico NO puede aceptarse');
  assert.equal(veredicto.reason, 'TOTAL_ESTIMADO_NO_COINCIDE');
  assert.equal(veredicto.canonicoCents, canonico.totalCents);
  assert.equal(veredicto.declaradoCents, Math.round(TARIFA_BASE_SOLISTA_EUR * 100));
  assert.equal(SOLISTA_PRESUPUESTO_ERROR_CODE, 'PRESUPUESTO_NO_COINCIDE_CON_CALCULO_CANONICO');
});

check('C2 el importe canónico exacto SÍ se acepta (sin falsos positivos)', () => {
  const canonico = computeSolistaPresupuesto({ formato: 'mariachi-imperial', distanciaKm: 40 });
  const veredicto = verifySolistaPresupuesto({
    formato: 'mariachi-imperial',
    distanciaKm: 40,
    totalEstimado: canonico.totalEur,
  });
  assert.equal(veredicto.ok, true);
  assert.equal(veredicto.reason, null);
});

check('C2 formato desconocido y total ausente también se rechazan', () => {
  const desconocido = verifySolistaPresupuesto({
    formato: 'no-existe',
    distanciaKm: 0,
    totalEstimado: 350,
  });
  assert.equal(desconocido.ok, false);
  assert.equal(desconocido.reason, 'FORMATO_DESCONOCIDO');

  const ausente = verifySolistaPresupuesto({
    formato: 'edwin-solista',
    distanciaKm: 0,
    totalEstimado: undefined,
  });
  assert.equal(ausente.ok, false);
  assert.equal(ausente.reason, 'TOTAL_ESTIMADO_AUSENTE');
});

check('C2 la logística escala el presupuesto (no es una cifra fija)', () => {
  const cerca = computeSolistaPresupuesto({ formato: 'edwin-solista', distanciaKm: 50 });
  const lejos = computeSolistaPresupuesto({ formato: 'edwin-solista', distanciaKm: 250 });
  assert.equal(cerca.totalCents, cerca.tarifaBaseEur * 100, 'Dentro de franquicia no hay coste de km');
  assert.ok(lejos.totalCents > cerca.totalCents, 'Fuera de franquicia el presupuesto debe subir');
});

check('C2 la ruta de depósito invoca el guard antes de tocar la base de datos', () => {
  const ruta = readFileSync(
    path.join(process.cwd(), 'src/app/api/reservar/solista/deposit/route.ts'),
    'utf8',
  );
  assert.ok(ruta.includes('verifySolistaPresupuesto'), 'La ruta no llama al guard canónico');
  assert.ok(ruta.includes('SOLISTA_PRESUPUESTO_ERROR_CODE'), 'La ruta no expone el errorCode');
  const guardIdx = ruta.indexOf('verifySolistaPresupuesto(');
  const lockIdx = ruta.indexOf('lockDateAtomically(');
  assert.ok(guardIdx > 0 && lockIdx > guardIdx, 'El guard debe ejecutarse ANTES del candado de fecha');
});

/* ── C3 · Payload n8n válido contra el Zod real ───────────────────────────── */
check('C3 el payload del generador compila con el esquema del intake', () => {
  const payload = buildLeadIntakePayload({
    leadId: buildLeadIntakeId('2027-06-12-mariachi-gran-ensamble-1700000000000'),
    channel: 'whatsapp',
    intent: 'whatsapp.price_lock_generator',
    surface: 'inline',
    origin: 'https://productoraear.com/admin/whatsapp?tab=generador',
  });

  const parsed = leadIntakeSchema.safeParse(payload);
  assert.equal(
    parsed.success,
    true,
    `El payload rompe el Zod del intake: ${JSON.stringify(parsed.error?.issues)}`,
  );

  // Minimización INV-14: ni teléfono del cliente, ni nombre, ni importe.
  assert.equal(payload.phone, CENTRALITA_E164, 'Debe viajar la línea pública de centralita en E.164');
  assert.ok(!JSON.stringify(payload).includes('clientName'), 'El payload no arrastra el nombre del cliente');
  assert.equal(payload.origin, '/admin/whatsapp', 'El origen viaja sin query ni fragmento');
});

check('C3 el esquema rechaza la forma antigua del generador (regresión)', () => {
  const antiguo = {
    source: 'WHATSAPP_PRICE_LOCK_GENERATOR_ADMIN',
    clientName: 'Lead VIP WhatsApp',
    format: 'Edwin Agudelo (Tenor Lírico)',
    baseRate: 350,
  };
  assert.equal(leadIntakeSchema.safeParse(antiguo).success, false);
  // `buildLeadIntakeId` garantiza el mínimo de 8 caracteres del esquema aunque
  // la semilla sea corta o vacía.
  const idCorto = buildLeadIntakeId('abc');
  assert.ok(idCorto.length >= 8, `leadId demasiado corto: ${idCorto}`);
  assert.equal(leadIntakeSchema.safeParse({ ...antiguo, leadId: idCorto }).success, false);
});

check('C3 la respuesta se traduce a la verdad: sin "registrado" si no se entregó', () => {
  const entregado = describeLeadIntakeResponse(202, { delivered: true, deduplicated: false });
  assert.equal(entregado.ok, true);
  assert.match(entregado.message, /Lead registrado en n8n/);

  const diferido = describeLeadIntakeResponse(202, { delivered: null, deduplicated: false });
  assert.equal(diferido.delivered, null);
  assert.ok(!/Lead registrado/.test(diferido.message), 'Diferido no puede anunciar registro');

  const fallido = describeLeadIntakeResponse(202, { delivered: false, deduplicated: false });
  assert.equal(fallido.ok, false);
  assert.ok(!/Lead registrado/.test(fallido.message), 'Un fallo no puede anunciar registro');

  const rechazado = describeLeadIntakeResponse(400, { error: 'invalid_schema' });
  assert.equal(rechazado.ok, false);
  assert.match(rechazado.message, /n8n no registró el lead/);
});

check('C3 el componente no conserva el catch vacío ni el estado n8nSent', () => {
  const componente = readFileSync(
    path.join(process.cwd(), 'src/components/admin/WhatsAppPriceLockGenerator.tsx'),
    'utf8',
  );
  assert.ok(!/n8nSent/.test(componente), 'El estado n8nSent (verde falso) sigue presente');
  assert.ok(
    componente.includes('describeLeadIntakeResponse'),
    'El componente debe traducir la respuesta real de la ruta',
  );
});

/* ── Informe ─────────────────────────────────────────────────────────────── */
const EXPECTED_CHECKS = 15;
console.log(`\n${passed}/${EXPECTED_CHECKS} aserciones · contrato de depósito e intake coherente.`);
if (passed !== EXPECTED_CHECKS) {
  // Un check borrado por accidente no puede pasar desapercibido (AF-5).
  console.error(`Esperadas ${EXPECTED_CHECKS} aserciones, ejecutadas ${passed}.`);
  process.exit(1);
}
