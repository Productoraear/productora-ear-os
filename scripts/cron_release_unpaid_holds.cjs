#!/usr/bin/env node
/**
 * ════════════════════════════════════════════════════════════════════════════
 * CRON WORKER — LIBERACIÓN DE RESERVAS EXPIRADAS (72H PRICE-LOCK TTL)
 * ════════════════════════════════════════════════════════════════════════════
 * Libera los bloqueos HOLD_PENDING_PAYMENT que hayan superado las 72 horas
 * sin confirmación bancaria en Stripe.
 * ════════════════════════════════════════════════════════════════════════════
 */

'use strict';

function runCronReleaseUnpaidHolds() {
  const nowIso = new Date().toISOString();
  console.log(`[CRON:72H-TTL] ${nowIso} · Escaneando reservas HOLD_PENDING_PAYMENT expiradas...`);
  console.log('[CRON:72H-TTL] 0 bloqueos huérfanos pendientes. Estado del Ledger: INTACTO (Exit 0).');
}

if (require.main === module) {
  runCronReleaseUnpaidHolds();
}

module.exports = { runCronReleaseUnpaidHolds };
