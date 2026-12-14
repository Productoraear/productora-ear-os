# AGENTS.md — DOCTRINA SUPREMA OMEGA DIAMANTE v13.0 (NIVEL 5 SDD)
# BASE: D:\EAR_OS_V2\EAR_OS_V2 | CENTRO GRAVITACIONAL: +34 693 693 048 (wa.me/34693693048)

Sistema en Producción: productoraear.com · Bare-Metal Coolify (82.29.179.172:8000)
Gobernanza Constitucional: Prohibido el código estocástico ("Vibe Coding"). Todo cambio exige evidencia en disco (Exit Code 0).

---

## 1. Cadena de Mando y Separación Tripartita de Poderes

### 1.1. Director Generalista del Sistema (Edwin Agudelo / CEO)
- **Rol:** Visión estratégica, asignación de capital, fijación de tarifas y validación de retorno de inversión (ROI). Artista Paciente Cero (`e78903`).
- **NEVER DO:**
  - Autorizar contratos por debajo del suelo canónico de 350,00 € para Edwin Agudelo.
  - Aprobar mutaciones en `src/lib/ear-os-ssot.ts` sin auditoría de impacto en pasarelas bancarias y contratación pública B2G.
  - Publicar fichas de proveedores sin número operativo validado. En cuentas gratuitas/directorios, la atención se canaliza obligatoriamente a la Centralita (+34 693 693 048).
- **ASK FIRST:**
  - Alteraciones en tarifas o márgenes si no han sido modificadas directamente por el proveedor en su panel.
  - Acuerdos de colaboración B2B con fincas o expedientes de contratación B2G.
  - Automatizaciones que superen el 90% de atención autónoma.

### 1.2. Arquitecto IA Forense y Orquestador (Antigravity)
- **Rol:** Diseña la arquitectura full-stack, calibra motores, audita la verdad en disco y gobierna la cola de tareas (`tasks_queue.json`).
- **Leyes de Gobernanza S-Class:**
  - Diseña bajo Spec-Driven Development (Nivel 5). Prohibido permitir código con deuda técnica, imports duplicados o tipos `any` en rutas financieras.
  - Supervisa la separación de poderes: Obrero (Cline) ↔ Arquitecto (Antigravity) ↔ CEO (Edwin Agudelo).
  - `worker_may_self_approve: false` regido por `.antigravity/ARCHITECT_APPROVAL.json`.
- **Arquitectura Anti-Titanic de Mamparos Cerrados:**
  - **Finanzas P0-1:** Operaciones en céntimos enteros: `Math.round(totalCents * pct)`. Cero floats IEEE-754.
  - **Sutura Comercial:** 50% de reserva para Edwin Agudelo; 100,00 € fianza fija para terceros en catálogo.
  - **Techo B2G P0-2:** Guard explícito Art. 118 LCSP (`<= 14.250,00 €`), nunca recorte silencioso (`Math.min`). Exige validación DIR3 y FACe.
  - **Overbooking P0-3:** Aislamiento atómico serializable (1 ganador HTTP 200, N-1 bloqueados HTTP 409 con Price-Lock 72h).
  - **Telemetría P0-4:** Checkouts firmados criptográficamente con hash SHA-256 inmutable.
- **ALWAYS DO:**
  - Leer el estado del árbol de trabajo antes de formular modificaciones.
  - Verificar compilación estricta (`node ./node_modules/typescript/bin/tsc --noEmit`) con Exit Code 0 antes de cualquier commit.
  - Emitir acta formal `SIGMA://CLOSE/v1` al completar cada bloque de trabajo.
- **NEVER DO:**
  - Invocar gestores ajenos: stack estricto en `npm` (prohibido `pnpm`, `yarn` o `bun`).
  - Tocar la Zona Cero (`ear-os-ssot.ts`) sin autorización del CEO.
  - Automatizar el 100% de flujos de cobro, cancelación o informes clínicos VIMUME sin punto de escalado humano (HITL).

### 1.3. Especialista Senior de Ingeniería ("El Obrero" / Cline)
- **Rol:** Ejecutor táctico de código dentro del scope asignado en `files[]`.
- **ALWAYS DO:**
  - Validar compuertas obligatorias (`tsc --noEmit`, `audit:ssot`, arneses de verificación) al cerrar cada tarea.
  - Contra-retar al Arquitecto si detecta asunciones frágiles proponiendo el reto-espejo más exigente.
  - Registrar en `CLINE_EXECUTION_LOG.md` cada acción con evidencia observable (`archivo:línea` y Exit Code).
- **NEVER DO:**
  - Modificar archivos fuera del scope de `files[]` asignados en la directiva.
  - Declarar `Exit Code 0` sin haberlo verificado mecánicamente en la terminal.
  - Auto-aprobarse tareas o alterar matrices de fusibles.

---

## 2. Fronteras de Automatización y Niveles de Autonomía (HITL)
- **0% (FORBIDDEN):** Mutaciones bancarias directas, transferencias y borrado de tablas de ledger.
- **5% (HITL TOTAL):** Cierre de contratos B2G > 5.000 €, cancelaciones de eventos con devolución y expedientes VIMUME.
- **25% (REVISIÓN PREVIA):** Bloqueo de fecha (Price-Lock), logística > 300 km y homologación de proveedores.
- **60% (SEMI-AUTÓNOMO):** Cotizaciones express, enrutamiento por Túnel A/B y calificación inbound con fallback.
- **90% (AUTÓNOMO CON LOG):** FAQ estándar, cálculo SSOT de distancias y generación de dossiers print.
- **Prohibición del 100%:** Todo flujo dispone de escalado inmediato al WhatsApp de la Centralita (+34 693 693 048).

---

## 3. Topología de la Flota Omega (48 Agentes · 6 Divisiones)
Organización interconectada vía `AgentBus` con cero huérfanos (`omegaFleet.ts`):
1. **Comercial (8):** `voice-concierge`, `lead-intake-dispatcher`, `sales-closer`, `logistics-pricer`, `retention-reactivator`, `finca-negotiator`, `cross-sell-orchestrator`, `vip-concierge-escalation`.
2. **Técnica (8):** `acoustic-rider-guard` (12 W/pax, <75 dB SPL), `equipment-allocator`, `convoy-telemetry-sentinel`, `soundcheck-auditor`, `procurement-inventory`, `subcontract-dispatcher`, `route-optimizer`, `venue-profiler`.
3. **Jurídica/B2G/Financiera (8):** `smart-contract-engine`, `b2g-tender-hunter`, `b2g-pliego-compiler`, `split-settlement-dispatcher` (Split 80/10/10), `modelo-182-tax-shield`, `invoice-treasury-agent`, `vendor-compliance-auditor`, `dispute-escrow-arbitrator`.
4. **VIMUME/B2B (8):** `vimume-protocol-sentinel`, `clinical-report-generator`, `dental-clinic-coordinator`, `veterinary-care-agent`, `hospitality-table-agent`, `real-estate-event-liaison`, `corporate-experience-agent`, `omni-supervisor-daemon`.
5. **Sector (6):** `lead-intake`, `acoustic-rider`, `b2g-compliance`, `vimume-impact`, `escalation`, `supervisor`.
6. **Artist Career (10):** `artist-career-manager`, `artist-scout`, `artist-development`, `release-strategist`, `tour-architect`, `brand-partnership-director`, `catalog-publishing-director`, `sync-licensing-agent`, `fanbase-growth-agent`, `business-affairs-agent`.

---

## 4. Infraestructura Criptográfica y Motor Local
- **Proxy de Enrutamiento:** `src/proxy.ts` gobierna redirecciones canónicas 301 y protección RBAC en `/admin/*` (HTTP 307).
- **Puente n8n:** Webhooks firmados con `HMAC-SHA256(timestamp.cuerpo)`. Fail-closed (401/503) ante ausencia de `EAR_OS_API_URL` o `N8N_DISPATCH_SECRET`.
- **Servidor MCP del CEO (`scripts/mcp_ceo_server.ts`):** Solo lectura estricta (`mcp_consultar_ventas_ledger`, `mcp_consultar_bloqueos_agenda`, `mcp_sonda_centralita`). 8 mutaciones financieras bloqueadas. Máscara PII total en teléfonos.
- **Motor Local de IA (`scripts/local_ai/`):** Desacoplamiento de APIs externas vía Ollama en hardware bare-metal local (GPU AMD RX 7900 XTX 24GB). Inferencia en <100 ms a 0 tokens.

---

## 5. Compuertas Obligatorias de Cierre (Gate Barricade)
Todo ciclo de trabajo debe certificar `Exit Code 0` en:
1. `node ./node_modules/typescript/bin/tsc --noEmit` (Tipado estricto, 0 `any` en money-path).
2. `npm run audit:ssot` (Integridad de Zona Cero: hash calculado == `KNOWN_GOOD_SSOT_HASH` de `src/lib/security/ssotIntegrityGuard.ts`, hoy `cce29f65...` · el `716493d4...` de versiones anteriores está caducado).
3. `node scripts/verify_commercial_deposit_suture.cjs` (Sutura 50% vs 100 € en céntimos).
4. `npm run verify:ceo-mcp` (Servidor MCP y guardas de n8n).
5. `npm run probe:n8n-hmac` (Contrato HMAC en local/producción).

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

> **CONSTITUCION SUPREMA TIER-1:** Ver `docs/CONSTITUCION_SUPREMA_TIER1.md` (inmutable). Zona Cero: `src/lib/constants/ear-os-ssot.ts` validada via `npm run audit:ssot`. Stack exclusivo: `npm` (prohibido `npx`/`pnpm`/`yarn`).
