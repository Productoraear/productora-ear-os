# CARTA MAGNA INVIOLABLE DE EAR OS (CONSTITUTION.md)

- **Versión Doctrinal:** Omega Diamante v13.0 · Madurez Nivel 5 (Constitutional Spec-Driven Development)
- **Sistema en Producción Real:** `productoraear.com` · Bare-Metal Coolify (`82.29.179.172:8000`) · PostgreSQL 16
- **Autoridad Soberana:** Director Generalista / CEO (Edwin Agudelo) & Arquitecto Sistémico (Antigravity)
- **Jerarquía Normativa:** Ante cualquier conflicto entre documentos, scripts o prompts, prevalece esta Constitución y la cláusula más exigente (`AMD-1` / `AMD-2`).

---

## Artículo I · Modelo Tripartito de Poderes (`worker_may_self_approve: false`)

La gobernanza de EAR OS separa de forma irreductible las tres funciones soberanas para eliminar puntos únicos de fallo, auto-certificaciones ficticias y código estocástico (*vibe coding*):

1. **Poder Ejecutivo y de Capital — CEO / Director Generalista (Edwin Agudelo):**
   - Define visión de negocio, tarifas de catálogo, asignación de capital, alianzas B2B/B2G y veto final.
   - Única autoridad facultada para autorizar una mutación sobre la Zona Cero (`src/lib/constants/ear-os-ssot.ts`).
2. **Poder Arquitectónico y Judicial — Arquitecto Sistémico (Antigravity):**
   - Diseña contratos TypeScript/Zod estrictos, audita la verdad en disco, gobierna `.antigravity/tasks_queue.json`, mantiene `.antigravity/CIRCUIT_BREAKER_MATRIX.json` y firma las aprobaciones en `.antigravity/ARCHITECT_APPROVAL.json`.
   - Exige prueba mecánica reproducible (`Exit Code 0`) antes de declarar cualquier bloque `VERIFICADO`.
3. **Poder Ejecutor Táctico — Especialista Senior ("El Obrero" / Cline):**
   - Implementa cambios acotados exclusivamente a los ficheros autorizados (`files[]`), ejecuta pruebas unitarias y registra evidencia trazable en `CLINE_EXECUTION_LOG.md`.
   - **Prohibición Perpetua:** `worker_may_self_approve: false`. El ejecutor jamás certifica su propia entrega ni cierra tareas sin la firma previa del Arquitecto y el pase binario de las compuertas.

---

## Artículo II · Inmutabilidad de la Zona Cero (`src/lib/constants/ear-os-ssot.ts`)

La Zona Cero constituye la fuente única e inmutable de verdad financiera, logística, acústica y territorial del sistema:

- **Sellado Criptográfico:** Verificada en build y en runtime mediante `src/lib/security/ssotIntegrityGuard.ts` (`npm run audit:ssot` -> `SSOT_EXIT=0`).
- **Paciente Cero Artístico (`e78903` — Edwin Agudelo):**
  - Suelo tarifario inviolable: `TARIFA_BASE_SOLISTA_EUR = 350,00 €`.
  - Tarifa estándar de catálogo con `100 km` incluidos desde Hub Méntrida (`40.2378, -4.1953`): `TARIFA_ESTANDAR_SOLISTA_EUR = 550,00 €`.
  - Logística adicional: `1,50 €/km` sobre excedente y suplemento hotelero fijo `120,00 €` si distancia `> 200 km` o fin `>= 03:00 AM`.
- **Depósito Price-Lock:** `DEPOSITO_STRIPE_EUR = 100,00 €` (`10.000` céntimos enteros), 100 % deducible de la liquidación final, deduplicado mediante `src/lib/kernel/idempotency-ledger.ts`.
- **Contact-Gate Soberano:** Toda ficha `DIRECTORY_UNCLAIMED` enmascara obligatoriamente su canal hacia la Centralita Oficial `+34 693 693 048`. Excepciones nominales verificadas (p. ej. Eduardo Martínez en `/otzarreta`) se gobiernan por allowlist explícita en `scripts/audit_phone_exposure.cjs`.
- **Taxonomía Polimórfica Universal:** `UNIVERSAL_VERTICALS = ['bodas', 'empresas', 'gobiernos', 'familia', 'arsenal']`. Prohibido hardcodear rutas exclusivas de boda para entidades multiversales.

---

## Artículo III · Política de Cero Floats y Split Soberano 80/10/10

1. **Aritmética Entera en Céntimos:** Todo importe monetario en motores de cálculo, checkout Stripe, escrow, facturas y libros mayores se representa y opera exclusivamente como **entero en céntimos** (`amountCents: number`, `Number.isInteger(amountCents)`). Se prohíbe la aritmética en coma flotante para balances y repartos.
2. **Split Soberano Inmutable (`80 / 10 / 10`):**
   - `80%` Artista / Proveedor.
   - `10%` Infraestructura EAR OS.
   - `10%` Fondo Neurológico VIMUME.
   - El reparto se ejecuta por algoritmo de resto mayor (Hare-Niemeyer en céntimos enteros) garantizando el invariante exacto: `artistaCents + earOsCents + vimumeCents === totalCents`.
3. **Deduplicación y Trazabilidad Legal:**
   - Cero cobros dobles y cero envíos logísticos duplicados mediante UUID v5 determinista (`src/lib/kernel/idempotency-ledger.ts`).
   - Toda aceptación contractual se sella bajo trazabilidad europea eIDAS con hash SHA-256 de condiciones (`src/lib/security/eidas-audit-trail.ts`).

---

## Artículo IV · Contratación Pública B2G (Art. 118 LCSP) y Seguridad Acústica (Ley 37/2003)

1. **Techo Legal Preventivo B2G:**
   - Límite estatutario de contrato menor de servicios (Art. 118 Ley 9/2017 LCSP): `15.000,00 €` sin IVA.
   - **Techo Operativo Preventivo (`-5%`):** `14.250,00 €` (`1.425.000` céntimos). Cualquier presupuesto B2G que exceda este límite se rechaza explícitamente con error estructurado (`400 PRESUPUESTO_EXCEDE_MAXIMO_LEGAL`); jamás se recorta en silencio.
   - Emisión obligatoria de facturación electrónica Facturae / DIR3 (FACe).
2. **Ingeniería Acústica y Salud Pública:**
   - Suelo de potencia acústica calibrada: **`12 W/pax`** (sistemas Bose F1 Model 812 / microfonía Shure Axient Digital).
   - Techo de presión sonora normativa: **`< 75 dB SPL`** conforme a la Ley 37/2003 del Ruido.
   - Toda cotización que vulnere el umbral de `75 dB SPL` dispara el fusible `acoustic_violation` de `.antigravity/CIRCUIT_BREAKER_MATRIX.json` y aborta automáticamente.

---

## Artículo V · Matriz de 15 Motores Desatendidos y Frenos HITL (99 % Autonomía)

EAR OS opera con 15 motores desatendidos supervisados 24/7 por `scripts/run_autonomous_fleet_daemon.cjs` y protegidos por `.antigravity/CIRCUIT_BREAKER_MATRIX.json`:

| # | Motor Desatendido | Módulo Canónico | Nivel de Autonomía |
|---|---|---|---|
| 1 | Integridad Criptográfica SSOT | `src/lib/security/ssotIntegrityGuard.ts` | 100 % Determinista |
| 2 | Libro Mayor de Idempotencia UUID v5 | `src/lib/kernel/idempotency-ledger.ts` | 100 % Determinista |
| 3 | Trazabilidad Digital eIDAS SHA-256 | `src/lib/security/eidas-audit-trail.ts` | 100 % Determinista |
| 4 | Matriz de Fusibles (Circuit Breakers) | `.antigravity/CIRCUIT_BREAKER_MATRIX.json` | 100 % Determinista |
| 5 | Flota Agéntica 6 Divisiones (48 Agentes) | `src/lib/agents/omegaFleet.ts` | 90 % Supervisado |
| 6 | Cortafuegos Anti-Alucinación por Tenant | `src/lib/agents/anti-hallucination-firewall.ts` | 100 % Determinista |
| 7 | Taxonomía Polimórfica N-Verticales | `src/lib/taxonomy/universal-taxonomy-router.ts` | 100 % Determinista |
| 8 | Generador Schema.org Dinámico | `src/lib/seo/schemaOrgGenerator.ts` | 100 % Determinista |
| 9 | Triaje RAG WhatsApp & Concierge | `src/lib/agents/context/provider-context.ts` | 60–90 % (con Panic Button) |
| 10 | Motor de Logística & Despacho Hub | `src/lib/pricing/logistics.ts` + `src/lib/agents/geo.ts` | 100 % Determinista |
| 11 | Motor de Split 80/10/10 & Árbol de Costes | `src/lib/budget/service-tree-engine.ts` | 100 % Determinista |
| 12 | Bloqueo Atómico Anti-Overbooking | `prisma/schema.prisma` (`CalendarBlock`) | 100 % Serializable |
| 13 | Ingesta Asíncrona por Lotes con Backpressure | `scripts/workers/batch_ingestion_daemon.cjs` | 100 % CLI Zero-Token |
| 14 | Demonio Autónomo de Telemetría 24/7 | `scripts/run_autonomous_fleet_daemon.cjs` | 99 % Desatendido |
| 15 | Arnés Binario de 17+ Compuertas SV | `scripts/run_sv_protocol_15_gates.cjs` | 100 % Bloqueante |

### Frenos HITL Inviolables
- **0 % (Prohibición Absoluta):** Cierre contractual sin consentimiento bilateral del proveedor y del cliente.
- **5 % (HITL Obligatorio):** Litigios, cancelaciones, expedientes B2G `> 5.000 €` e informes clínicos VIMUME.
- **25 % (Revisión Humana Obligatoria):** Formalización de depósitos Stripe Price-Lock con incidencias y logística `> 300 km`.

---

## Artículo VI · Regla de Verificación Binaria y Black-Box Ledger

1. **Cero Adjetivos sin Exit Code:** Ninguna entrega se acepta sin `tsc --noEmit` (`Exit 0`), `audit_queue_counter_integrity.cjs` (`Exit 0`), `audit:ssot` (`SSOT_EXIT=0`) y `run_sv_protocol_15_gates.cjs` (`Exit 0`).
2. **Protocolo Black-Box Ledger (FinOps):** Todo estado operativo se escribe en `.ear_state.json`; la salida en consola se limita a líneas de control estructuradas `SIGMA://...`.
