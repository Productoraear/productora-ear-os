# Plan de Convergencia EAR OS (Bloque 8 · Nivel 5)

> Documento vivo sincronizado automáticamente por `node scripts/sync_ear_docs_and_graphs.cjs` al cierre de cada bloque.

<!-- AUTO-SYNC:START -->
> **AUTO-SYNC (2026-12-30T11:18:01.678Z · HEAD `94738346`)** — Generado por `scripts/sync_ear_docs_and_graphs.cjs` (0 tokens).

| Métrica / Compuerta | Estado Actual |
|---|---|
| Topología Control Plane | `867` nodos / `716` aristas (`route=355`, `api=279`, `data=119`) |
| Criticidad Control Plane | `CRITICAL=134` · `HIGH=273` · `MEDIUM=460` · `LOW=0` |
| Modelos Prisma | `119` (incl. `n8n_outbox_events`, `idempotency_key_records`, `n8n_inbound_dedup`) |
| Mapa Obsidian HTML | `103482 bytes` |
| ASVS L3 (estático) | `PASS (17/17)` |
| SEO Metadata | `publicViolations=0, totalViolations=18, verdict=FAIL` |
| CISQ Estructural | `files=899, maxCC=561, violations=412` |
| Omega Rojo Scorecard | `20/20 VERDE` |
| Última Sonda Live | `40/40 PASS (sha=1d201697)` |
<!-- AUTO-SYNC:END -->

## 1. Estado de Cierre de Deuda (`DEBT-01` .. `DEBT-13`)

| ID | Sev | Estado tras Bloque 8 | Evidencia |
|---|---|---|---|
| `DEBT-01` | P0 | `PENDIENTE_COOLIFY` (verificado en sonda live) | `BOOKING_TOKEN_SECRET` en Coolify (`POST /api/booking/reject` → `401` esperado vs `503 NO_SECRET`) |
| `DEBT-02` | P0 | `PENDIENTE_COOLIFY` (verificado en sonda live) | `STRIPE_WEBHOOK_SECRET` en Coolify (`POST /api/stripe/webhook` → firma inválida vs `WEBHOOK_SECRET_MISSING`) |
| `DEBT-03` | P1 | `CERRADO_BLOQUE_8` | Negación explícita (`SOLISTA_NEGATION_REGEX` + `stripNegatedClauses`) en `src/lib/agents/bookingSlotsEngine.ts` |
| `DEBT-04` | P1 | `CERRADO_BLOQUE_8` | `isInitialEventGreeting` en `src/app/api/agents/chat/route.ts` enruta saludos iniciales a `concierge-guided-slots` |
| `DEBT-05` | P1 | `ABIERTO` | `audit:no-magic-money`: `20` literales ejecutables + `109` copy nuevos + `424` congelados (fuera de scope Bloque 8) |
| `DEBT-06` | P1 | `CERRADO_BLOQUE_8` | `audit:asvs-l3` `17/17 EXIT=0` (`!Number.isFinite(distanceKm) \|\| distanceKm < 0 \|\| distanceKm > 5000`) |
| `DEBT-07` | P1 | `CERRADO_BLOQUE_8` | Tablas PostgreSQL `n8n_outbox_events`, `idempotency_key_records` y `n8n_inbound_dedup` (migración `20261228123000`) |
| `DEBT-08` | P2 | `CERRADO_BLOQUE_8` | `"Boleros de gala"` en `src/app/(public)/artistas/page.tsx:118,147` (`0` `"S-Class"` visible) |
| `DEBT-09` | P2 | `ABIERTO` | `/admin/calibrador-proveedores` (`LOCAL_MOCK`) pendiente de persistencia o retirada |
| `DEBT-10` | P2 | `ABIERTO` | `audit:cisq` (`407` violaciones, `maxCC=523` en `chat/route.ts:797`) |
| `DEBT-11` | P2 | `CERRADO_BLOQUE_8` | `scripts/verify_middleware_reachability.ts` adaptado a `async function proxy` (Next.js 16) |
| `DEBT-12` | P2 | `CERRADO_BLOQUE_8` (públicas) | `0` violaciones SEO públicas en `/`, `/mariachis`, `/despeinadas` (`18` internas pendientes) |
| `DEBT-13` | P2 | `ABIERTO` | `15` orphan imports en zonas excluidas no compiladas |

## 2. Regla Permanente de Sincronización

Ningún bloque se cierra sin ejecutar:

```powershell
node scripts/sync_ear_docs_and_graphs.cjs
```

Este script regenera `src/lib/graph/control-plane-topology.json` y `docs/EAR_OS_OBSIDIAN_MAP.html` y actualiza de forma determinista (`0 tokens`) los bloques `AUTO-SYNC` de `MANUAL_OPERATIVO_EAR_OS.md`, `MAPA_GRAFOS_Y_DEPENDENCIAS.md`, `ISO_25010_QUALITY_MAP.md` y `PLAN_CONVERGENCIA_EAR_OS.md`.
