# Monografía SOTA: Arquitectura de un Sistema Operativo Autónomo de Eventos de 14 Departamentos bajo Gobernanza Constitucional de Nivel 5

- **Sistema:** EAR OS V2 (`productoraear.com`) · Doctrina Omega Diamante v13.0
- **Autoridad:** Edwin Agudelo (Director Generalista / CEO) & Arquitectura Sistémica (Antigravity)
- **Clasificación:** Caso de Estudio Institucional · Constitutional Spec-Driven Development (Nivel 5)
- **Fecha de Consolidación:** 2026-12-02

---

## 1. Tesis Arquitectónica: Por qué falla el *Vibe Coding* en Producción Real

Los sistemas convencionales construidos con agentes conversacionales fracasan al cruzar la frontera hacia dinero real, contratación pública y logística física por tres patologías estructurales:

1. **Alucinación de cifras y contratos:** un LLM sin cortafuegos inventa descuentos, teléfonos o condiciones que el negocio no puede honrar.
2. **Contaminación multi-tenant:** un asistente sin aislamiento espacial mezcla tarifas de un artista con la ficha de una finca o confunde sustantivos comunes (*«vecinos»*) con topónimos homónimos del INE.
3. **Auto-certificación sin evidencia:** un agente que edita código y se declara a sí mismo *«listo y robusto»* sin verificación binaria introduce regresiones silenciosas en producción.

EAR OS resuelve las tres patologías mediante **Ingeniería Constitucional de Nivel 5**: ninguna regla crítica vive en prosa; cada invariante financiero, legal, acústico y territorial está compilado en código determinista, validado por esquemas Zod estrictos y vigilado por compuertas binarias (`Exit Code 0`).

---

## 2. Separación Tripartita de Poderes y Zona Cero

Conforme a `.antigravity/CONSTITUTION.md`, el gobierno del sistema se divide en tres cámaras:

```mermaid
flowchart LR
  CEO["CEO / Director Generalista (Edwin Agudelo)"] -->|"Visión, Capital, Veto SSOT"| ARQ["Arquitecto Sistémico (Antigravity)"]
  ARQ -->|"Specs Zod + ARCHITECT_APPROVAL.json"| OBR["Ejecutor Táctico (Cline · worker_may_self_approve: false)"]
  OBR -->|"PR / Diff + Tests Falsables"| GATES["Arnés 17+ Compuertas (Exit Code 0)"]
  GATES -->|"VERIFICADO"| PROD["Bare-Metal Coolify + PostgreSQL 16"]
```

- **Zona Cero (`src/lib/constants/ear-os-ssot.ts`):** concentra las constantes inviolables del negocio (`350 €` suelo solista, `550 €` tarifa estándar con `100 km`, `100 €` depósito Stripe Price-Lock, `14.250 €` techo B2G Art. 118 LCSP, `12 W/pax`, `< 75 dB SPL`, Split `80/10/10`, Centralita `+34 693 693 048`, 5 macro-verticales). Su integridad se verifica mediante huella SHA-256 en `src/lib/security/ssotIntegrityGuard.ts`.

---

## 3. Orquestación de los 14 Departamentos Operativos y la Flota de 6 Divisiones

El sistema operativo coordina 14 departamentos funcionales mapeados sobre las 6 divisiones de `src/lib/agents/omegaFleet.ts` (48 agentes registrados con cero huérfanos y contratos Zod estrictos):

| # | Departamento Operativo | División Agéntica | Motor Determinista Principal |
|---|---|---|---|
| 1 | Dirección Ejecutiva y Estrategia CEO | Supervisión (`supervisor`, `omni-supervisor-daemon`) | `.ear_state.json` + Oráculo CEO |
| 2 | Centralita Omnicanal y Triaje Voz/WhatsApp | Comercial (`voice-concierge`, `lead-intake-dispatcher`) | `src/lib/whatsapp/whatsapp-concierge.ts` |
| 3 | Cierre Comercial y Depósito Price-Lock | Comercial (`sales-closer`, `vip-concierge-escalation`) | `src/lib/kernel/idempotency-ledger.ts` |
| 4 | Pricing Dinámico y Logística Territorial | Comercial (`logistics-pricer`, `route-optimizer`) | `src/lib/pricing/logistics.ts` + `geo.ts` |
| 5 | Alianzas B2B de Fincas y Catering | Comercial / VIMUME B2B (`finca-negotiator`, `hospitality-table-agent`) | `src/lib/constants/otzarreta-entity.ts` |
| 6 | Ingeniería Acústica y Cumplimiento Ley 37/2003 | Técnica (`acoustic-rider-guard`, `soundcheck-auditor`) | `12 W/pax` + Fusible `acoustic_violation` (`<= 75 dB`) |
| 7 | Arsenal AV, Sonido Bose e Iluminación 3D | Técnica (`equipment-allocator`, `procurement-inventory`) | Catálogo Zod 652 referencias + Twinkly™ Pro |
| 8 | Flota Táctica y Telemetría de Convoy | Técnica (`convoy-telemetry-sentinel`, `subcontract-dispatcher`) | `src/lib/logistics/rescueFleetEngine.ts` |
| 9 | Contratación Pública B2G (LCSP) | Jurídica/B2G (`b2g-tender-hunter`, `b2g-pliego-compiler`) | Guard Art. 118 LCSP (`<= 14.250 €`) + FACe |
| 10 | Tesorería, Split 80/10/10 y Fiscalidad | Jurídica/Financiera (`split-settlement-dispatcher`, `modelo-182-tax-shield`) | Céntimos enteros Hare-Niemeyer + Ley 49/2002 |
| 11 | Cumplimiento Contractual y Firma Digital | Jurídica (`smart-contract-engine`, `dispute-escrow-arbitrator`) | `src/lib/security/eidas-audit-trail.ts` |
| 12 | Neurología Sonora VIMUME (40 Hz · HITL 5 %) | VIMUME (`vimume-protocol-sentinel`, `clinical-report-generator`) | Freno constitucional HITL obligatorio |
| 13 | Management Artístico Multinacional 360° | Artist Career (`artist-career-manager`, `tour-architect`, `business-affairs-agent`) | Career OS (Wave 53) + `sovereign-artists-roster.ts` |
| 14 | Taxonomía Multiversal, pSEO y Catálogo Vivo | Sector & Ingesta (`vendor-compliance-auditor`, `venue-profiler`) | `universal-taxonomy-router.ts` + `batch_ingestion_daemon.cjs` |

---

## 4. Núcleo de Resiliencia: Cero Floats, Idempotencia UUID v5, eIDAS y Fusibles

1. **Idempotencia Criptográfica (`src/lib/kernel/idempotency-ledger.ts`):**
   - Cada operación de cobro en Stripe o despacho logístico genera una clave **UUID v5 (RFC 4122 §4.3)** sobre su tupla canónica `(domain, entityId, operation, eventDateIso)` y valida la huella **SHA-256** del payload en céntimos enteros.
   - Reintentos idénticos devuelven `REPLAYED_DUPLICATE` sin volver a cobrar; mutaciones hostiles sobre la misma clave fallan en cerrado con `CONFLICT_PAYLOAD_MISMATCH`.
2. **Evidencia Jurídica eIDAS (`src/lib/security/eidas-audit-trail.ts`):**
   - Registra cada aceptación bajo el Reglamento (UE) nº 910/2014 con hash SHA-256 de condiciones, cadena criptográfica append-only (`previousChainHash -> evidenceChainHash`), sello HMAC-SHA-256 y seudonimización estricta de PII (`INV-14`).
3. **Matriz de Fusibles (`.antigravity/CIRCUIT_BREAKER_MATRIX.json`):**
   - `payment_gateway_down` degrada a `payment_deferred` con retención de 72 h y escalado a Centralita.
   - `acoustic_violation` aborta automáticamente cualquier presupuesto sobre `75 dB SPL`.
   - `compilation_error` detiene la ejecución tras un único intento quirúrgico (`max_surgical_attempts: 1`).
4. **Aislamiento de Tenant y Golden Eval Militar (`tests/military_golden_eval_suite.ts`):**
   - Cortafuegos anti-alucinación confinado al catálogo del proveedor activo y lista negra de sustantivos comunes en `geo.ts`, protegidos por pruebas semánticas bloqueantes en CI.

---

## 5. Operación Desatendida del 99 % y FinOps Black-Box Ledger

- **Supervisión 24/7:** `scripts/run_autonomous_fleet_daemon.cjs` sondea `/api/health` con timeouts estrictos de `8 s` (`INV-17`), audita la matriz de fusibles y purga residuos ZTM caducados sin intervención humana.
- **Ingesta Industrial CLI-First (0 Tokens LLM):** `scripts/workers/batch_ingestion_daemon.cjs` procesa miles de proveedores en lotes atómicos de `100` con backpressure de `250 ms` hacia PostgreSQL 16.
- **Disciplina FinOps:** Todo proceso escribe su telemetría estructurada en `.ear_state.json` y emite una única línea de control `SIGMA://...` en stdout, reduciendo en un orden de magnitud el consumo de contexto y coste operativo.

---

## 6. Conclusión Verificable

La elevación 10X demuestra que un sistema agéntico empresarial alcanza fiabilidad de grado institucional únicamente cuando los modelos generativos quedan rodeados por mamparos deterministas: **SSOT sellado, matemática entera en céntimos, idempotencia UUID v5, trazabilidad eIDAS, fusibles explícitos y verificación binaria en `Exit Code 0`**.
