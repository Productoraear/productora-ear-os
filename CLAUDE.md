@AGENTS.md
@.antigravity/CONSTITUTION.md

# CLAUDE.md — CONTRATO DE NIVELACIÓN OMEGA DIAMANTE v13.0 (NIVEL 5 SDD)

- **Constitución Suprema:** `.antigravity/CONSTITUTION.md` (Modelo Tripartito CEO ↔ Arquitecto ↔ Obrero · Política Cero Floats en céntimos · Split 80/10/10 · B2G Art. 118 LCSP `<= 14.250 €` · Acústica `12 W/pax` `< 75 dB SPL`).
- **Matriz de Fusibles Operativos:** `.antigravity/CIRCUIT_BREAKER_MATRIX.json` (`payment_gateway_down -> payment_deferred`, `acoustic_violation -> abort > 75 dB`, `compilation_error -> max 1 intento quirúrgico`).
- **Separación Absoluta de Poderes:** `worker_may_self_approve: false` (regido por `.antigravity/ARCHITECT_APPROVAL.json`).
- **Flota y 15 Motores Desatendidos:** `src/lib/agents/omegaFleet.ts` (48 agentes en 6 divisiones con contratos Zod estrictos y 0 `any`), `src/lib/kernel/idempotency-ledger.ts` (UUID v5), `src/lib/security/eidas-audit-trail.ts` (eIDAS SHA-256) y `scripts/run_autonomous_fleet_daemon.cjs`.
- **Protocolo FinOps:** Black-Box Ledger (`.ear_state.json`) y verificación obligatoria con `tsc --noEmit`, `audit_queue_counter_integrity.cjs` y `run_sv_protocol_15_gates.cjs` en `Exit Code 0`.
