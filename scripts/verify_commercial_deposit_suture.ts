/**
 * ════════════════════════════════════════════════════════════════════════════
 * ARNÉS · SUTURA DE DISCURSO COMERCIAL (50 % PRIVADO vs B2G FACe)
 * ════════════════════════════════════════════════════════════════════════════
 * DIRECTIVA SUPREMA S-CLASS 2026-12-03 · §1 Discurso comercial / §2 Canónico 301.
 *
 * Verifica mecánicamente que copy y motor no divergen (INV-01 · INV-03 ·
 * INV-09 · INV-10):
 *  · A1  Eventos privados: el bloqueo de fecha es el 50 % del presupuesto y el
 *        importe ESCALA con el total (nunca una cifra fija de 100 €).
 *  · A2  `calculateDispatchQuote` coincide AL CÉNTIMO con el motor de cobro
 *        `computeArtistDepositSettlement` (cero deriva entre copy y Stripe).
 *  · A3  El suelo de 350 € sigue intacto y el split 80/10/10 cierra.
 *  · A4  B2G conserva la dualidad: pliego Art. 118 LCSP (sin tarjeta) y
 *        bloqueo preventivo con fianza — ambos presentes en el markup real.
 *  · A5  301 canónico: `next.config.ts` colapsa la variante transpuesta
 *        (genero/provincia) en la estructura oficial (provincia/genero).
 *  · A6  Cero residual de «100 €» en el copy de eventos privados renderizado.
 *
 * Exit 0 solo si TODAS las aserciones pasan. Fail-closed.
 * ════════════════════════════════════════════════════════════════════════════
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { calculateDispatchQuote } from '@/lib/logistics/dispatch-calculator';
import { computeArtistDepositSettlement } from '@/lib/payments/artist-deposit-settlement';
import {
  RESERVA_BLOQUEO_PCT,
  TARIFA_BASE_SOLISTA_EUR,
  SPLIT_SOBERANO,
} from '@/lib/constants/ear-os-ssot';
import { ARTIST_OCCASIONS } from '@/lib/artists/artist-occasions';
import { ARTIST_SUBCATEGORIES } from '@/lib/taxonomy/universal-taxonomy-router';

interface Check {
  readonly id: string;
  readonly ok: boolean;
  readonly detail: string;
}

const checks: Check[] = [];
function assert(id: string, ok: boolean, detail: string): void {
  checks.push({ id, ok: Boolean(ok), detail });
}

function read(relPath: string): string {
  return readFileSync(resolve(process.cwd(), relPath), 'utf8');
}

/* ── A1 · El 50 % escala con el presupuesto (no es una cifra fija) ────────── */
const provincias = ['madrid', 'toledo', 'huesca', 'bizkaia', 'valencia'] as const;
const quotes = provincias.map((provincia) => ({
  provincia,
  quote: calculateDispatchQuote({ destination: provincia }),
}));

const todasAlCincuenta = quotes.every(({ quote }) => {
  const expectedCents = Math.round(Math.round(quote.totalEur * 100) * RESERVA_BLOQUEO_PCT);
  return Math.round(quote.depositEur * 100) === expectedCents;
});
assert(
  'A1_EVENTO_PRIVADO_50_PORCIENTO',
  todasAlCincuenta,
  `Bloqueo = ${Math.round(RESERVA_BLOQUEO_PCT * 100)} % del presupuesto en ${quotes.length} provincias.`,
);

const importes = new Set(quotes.map(({ quote }) => quote.depositEur));
assert(
  'A1_NO_ES_CIFRA_FIJA',
  importes.size > 1,
  `Los importes de bloqueo difieren entre presupuestos (${[...importes].join(' / ')} €).`,
);

/* ── A2 · Cero deriva entre el copy (dispatch) y el cobro real (settlement) ── */
const deriva = quotes.filter(({ quote }) => {
  const settlement = computeArtistDepositSettlement({
    artistSlug: 'edwin-agudelo',
    tarifaBaseEur: quote.baseEur,
    suplementoKmEur: quote.travelEur,
    suplementoHotelEur: quote.hotelEur,
    totalPresupuestoEur: quote.totalEur,
    orderId: `EAR-HARNESS-${quote.destination.slug}`,
    occasionSlug: 'bodas',
  });
  return settlement.unitAmountCents !== Math.round(quote.depositEur * 100);
});
assert(
  'A2_COPY_IGUAL_QUE_COBRO',
  deriva.length === 0,
  deriva.length === 0
    ? 'calculateDispatchQuote y computeArtistDepositSettlement coinciden al céntimo.'
    : `Deriva detectada en: ${deriva.map((d) => d.provincia).join(', ')}.`,
);

/* ── A3 · Suelo 350 € y Split 80/10/10 intactos ───────────────────────────── */
const suelo = calculateDispatchQuote({ destination: 'madrid', baseCacheEur: 1 });
assert(
  'A3_SUELO_350_INTACTO',
  suelo.baseEur === TARIFA_BASE_SOLISTA_EUR,
  `Tarifa base nunca baja del suelo canónico: ${suelo.baseEur} €.`,
);

const huesca = calculateDispatchQuote({ destination: 'huesca', endHour: 23 });
const splitCierra =
  Math.abs(huesca.split80 + huesca.splitEarOs10 + huesca.splitVimume10 - huesca.totalEur) < 1e-9 &&
  Math.abs(huesca.split80 / huesca.totalEur - SPLIT_SOBERANO.artista) < 1e-9;
assert(
  'A3_SPLIT_80_10_10',
  splitCierra,
  `Split ${huesca.split80}/${huesca.splitEarOs10}/${huesca.splitVimume10} cierra sobre ${huesca.totalEur} €.`,
);

const sumaReserva =
  Math.round((huesca.depositEur + huesca.pendingEur) * 100) === Math.round(huesca.totalEur * 100);
assert(
  'A3_RESERVA_MAS_RESTO_CIERRA',
  sumaReserva,
  `${huesca.depositEur} € reserva + ${huesca.pendingEur} € resto = ${huesca.totalEur} €.`,
);

/* ── A4 · Dualidad B2G presente en el markup de /ayuntamientos ────────────── */
const aytoPage = read('src/app/(public)/ayuntamientos/page.tsx');
assert(
  'A4_BOTON_PRIMARIO_FACE',
  aytoPage.includes('Tramitar Pliego Menor Art. 118 LCSP (Facturación FACe / DIR3)'),
  'Botón primario «Tramitar Pliego Menor Art. 118 LCSP (Facturación FACe / DIR3)» presente.',
);
assert(
  'A4_BOTON_SECUNDARIO_FIANZA',
  /Bloqueo Preventivo Institucional \(Fianza/.test(aytoPage),
  'Botón secundario «Bloqueo Preventivo Institucional (Fianza …)» presente.',
);
assert(
  'A4_FIANZA_DESDE_SSOT',
  aytoPage.includes('DEPOSITO_STRIPE_EUR'),
  'La fianza B2G se compone desde el SSOT (cero literal hardcodeado).',
);

const portal = read('src/components/b2g/B2GMunicipalFastTrackPortal.tsx');
assert(
  'A4_ANCLA_TRIPLETA_EXISTE',
  portal.includes('id="tripleta-lcsp"'),
  'El ancla #tripleta-lcsp del botón primario existe en el portal B2G (0 clics muertos · INV-09).',
);

/* ── A5 · 301 canónico del árbol de artistas ──────────────────────────────── */
const nextConfig = read('next.config.ts');
assert(
  'A5_REDIRECT_TRANSPUESTO',
  nextConfig.includes('ARTIST_CANONICAL_REDIRECTS') &&
    nextConfig.includes('/:slug') &&
    nextConfig.includes('permanent: true'),
  'next.config.ts colapsa genero/provincia -> provincia/genero con 301 permanente.',
);

// Las listas locales de la config DEBEN ser idénticas a los SSOT reales.
// Si alguien añade un género u ocasión al SSOT y olvida la config (o al revés),
// el 301 dejaría de cubrir la variante transpuesta y el test lo detecta.
// Se extrae el bloque `[...] as const` y se leen sus literales uno a uno.
function extractBlock(source: string, marker: string): readonly string[] {
  const start = source.indexOf(marker);
  if (start === -1) return [];
  const open = source.indexOf('[', start);
  const close = source.indexOf(']', open);
  if (open === -1 || close === -1) return [];
  const body = source.slice(open + 1, close);
  return [...body.matchAll(/'([^']*)'/g)].map((m) => m[1]);
}

const genresInConfig = extractBlock(nextConfig, 'ARTIST_SUBCATEGORIES_SSOT');
const occasionsInConfig = extractBlock(nextConfig, 'ARTIST_OCCASIONS_SSOT');

assert(
  'A5_GENEROS_SINCRONIZADOS_SSOT',
  genresInConfig.length === ARTIST_SUBCATEGORIES.length &&
    (ARTIST_SUBCATEGORIES as readonly string[]).every((g, i) => genresInConfig[i] === g),
  `La config replica exactamente los ${ARTIST_SUBCATEGORIES.length} géneros del SSOT (${genresInConfig.join(', ')}).`,
);
assert(
  'A5_OCASIONES_SINCRONIZADAS_SSOT',
  occasionsInConfig.length === ARTIST_OCCASIONS.length &&
    (ARTIST_OCCASIONS as readonly string[]).every((o, i) => occasionsInConfig[i] === o),
  `La config replica exactamente las ${ARTIST_OCCASIONS.length} ocasiones del SSOT.`,
);

/* ── A6 · Cero residual de «100 €» en el copy de eventos privados ─────────── */
const checkout = read('src/components/checkout/SovereignFullCheckoutExperience.tsx');
const checkoutSinResidual =
  !/fianzaStripeEur\s*:\s*100\b/.test(checkout) && !/\?\?\s*100\b/.test(checkout);
assert(
  'A6_CHECKOUT_SIN_LITERAL_100',
  checkoutSinResidual,
  'SovereignFullCheckoutExperience no cae a un depósito literal de 100 €.',
);

const nivel3Index = read('src/app/(public)/[vertical]/musica/[nivel3]/page.tsx');
assert(
  'A6_METADATA_SIN_LITERAL_100',
  !nivel3Index.includes('fianza deducible de 100 €'),
  'La meta description del índice regional no anuncia una fianza fija de 100 €.',
);

/* ── Informe final ────────────────────────────────────────────────────────── */
const failures = checks.filter((check) => !check.ok);
for (const check of checks) {
  console.log(`${check.ok ? 'PASS' : 'FAIL'}  ${check.id}  ::  ${check.detail}`);
}
console.log('');
if (failures.length > 0) {
  console.error(`COMMERCIAL_SUTURE=FAIL checks=${checks.length} failures=${failures.length}`);
  process.exit(1);
}
console.log(`COMMERCIAL_SUTURE=PASS checks=${checks.length} failures=0`);
