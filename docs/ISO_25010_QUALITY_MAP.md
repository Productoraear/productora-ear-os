# Mapa de Calidad ISO/IEC 25010 — EAR OS (Bloque 7 · 2026-12-28)

> **Regla rectora:** Cada característica se apoya exclusivamente en evidencia ejecutable verificada el `2026-12-28` sobre `HEAD c2c7b937b386eb0f5d47fa95f439058cf20bb93e`. No es un certificado externo; los fallos reales y las deudas se exponen literalmente.

<!-- AUTO-SYNC:START -->
> **AUTO-SYNC (2026-12-28T23:33:29.348Z · HEAD `35277727`)** — Generado por `scripts/sync_ear_docs_and_graphs.cjs` (0 tokens).

| Métrica / Compuerta | Estado Actual |
|---|---|
| Topología Control Plane | `870` nodos / `713` aristas (`route=356`, `api=281`, `data=119`) |
| Criticidad Control Plane | `CRITICAL=134` · `HIGH=274` · `MEDIUM=462` · `LOW=0` |
| Modelos Prisma | `119` (incl. `n8n_outbox_events`, `idempotency_key_records`, `n8n_inbound_dedup`) |
| Mapa Obsidian HTML | `103452 bytes` |
| ASVS L3 (estático) | `PASS (17/17)` |
| SEO Metadata | `publicViolations=0, totalViolations=18, verdict=FAIL` |
| CISQ Estructural | `files=896, maxCC=523, violations=407` |
| Omega Rojo Scorecard | `20/20 VERDE` |
| Última Sonda Live | `40/40 PASS (sha=1d201697)` |
<!-- AUTO-SYNC:END -->

---

## 1. Matriz de las 8 Características ISO/IEC 25010

| # | Característica | Evidencia / Comando | Resultado Literal (`2026-12-28`) | Estado |
|---|---|---|---|---|
| 1 | **Adecuación funcional** | `audit:ssot`, `verify:ssot-seal`, `audit:no-clamp-money`, `verify:stripe-contract`, `audit:no-magic-money`, `audit_total_transversal.mjs` | `SSOT=cce29f65... (EXIT=0)` · `ssot-seal 17/17 (EXIT=0)` · `no-clamp-money 0 violaciones (EXIT=0)` · `stripe-contract 105/105 (EXIT=0)` · **`no-magic-money EXIT=1` (20 literales ejecutables + 109 copy nuevos)** · Bug negación `"no quiero solista"` en `bookingSlotsEngine.ts` | `PARCIAL` |
| 2 | **Eficiencia de desempeño** | `audit:cls-budget`, Playwright live (`1440×900` & `390×844`) | `audit:cls-budget 7/7 (EXIT=0)` · CLS real en vivo: `0` en 8 rutas y `0.000027` en `/artistas` · `n8n /healthz: 234 ms`. **Sin Lighthouse en vivo ni CrUX/RUM de campo (`SIN_EVIDENCIA`).** | `VERIFICADO_LOCAL + LIVE_CLS` |
| 3 | **Compatibilidad** | `tsc --noEmit`, `audit:cta-matrix`, `verify:sitemap`, Playwright desktop/móvil | `tsc EXIT=0` · `cta-matrix EXIT=0` · `sitemap 1.714 URLs (EXIT=0)` · `0` overflow móvil en 6 rutas · `0` imágenes rotas en 9 rutas desktop · `0` errores de consola | `VERIFICADO_PROD` |
| 4 | **Usabilidad** | Playwright live (`desktopRoutes`, `mobileRoutes`, `providerDetail`), `audit:repo-coherence` | `navCount=1`, `footerCount=1`, `bottomNavCount=0`, `bannerClearsH1=true`, ficha con `sticky` + carrito `TU EVENTO (1)`, `repo-coherence 0 violaciones (EXIT=0)`. **Hallazgos reales:** `"Boleros S-Class"` visible en `/artistas/page.tsx:118,147` y `"proveedor homologado"` en respuesta Turn 3 de `omni-supervisor-daemon` | `PARCIAL (P2)` |
| 5 | **Fiabilidad** | Bloque 6 `verify_block6_backend_p0.mjs`, `verify:n8n-contract-guards`, `audit_total_transversal.mjs` | `12/12 PASS` (locks `Serializable`, `1×200 / N-1×409`) · `n8n-contract-guards 44/44 (EXIT=0)`. **Deuda de resiliencia:** `deadLetterQueue` en memoria (`n8n-dispatcher.ts:100`) y `InMemoryIdempotencyStore` (`reservar/solista/deposit/route.ts:294`) | `VERIFICADO_LOCAL (P1 escala)` |
| 6 | **Seguridad** | `audit:admin-guard-ast`, `audit:public-secrets`, `verify:route-gating-hmac`, `audit:asvs-l3`, probes HTTP live | `admin-guard-ast 77 rutas / 126 handlers / 0 violaciones` · `public-secrets 0 fugas` · `route-gating-hmac 31/31` · RBAC live `307`/`401` · **`asvs-l3 EXIT=1 (16/17)`** (`generate-lock:validación numérica de distancia`) · **`BOOKING_TOKEN_SECRET` (`503 NO_SECRET`) y `STRIPE_WEBHOOK_SECRET` (`WEBHOOK_SECRET_MISSING`) faltan en Coolify** | `PARCIAL (P0 config externa + P1 AST)` |
| 7 | **Mantenibilidad** | `audit:cisq`, `audit_orphan_imports.cjs`, `verify:middleware-reachability`, `audit:seo` | **`cisq EXIT=1`**: `896` archivos, `3.952` funciones, `maxCC=523` (`chat/route.ts:797 POST`), `407` violaciones · `orphans EXIT=0` (`15` rotos en zonas excluidas no compiladas) · **`verify:middleware-reachability EXIT=1`** (deriva `proxy.ts` Next 16) · **`audit:seo` stdout `SEO_VERDICT=FAIL`** (`23` violaciones: `5` públicas, `18` internas; `193` sin metadata) | `FAIL (P2)` |
| 8 | **Portabilidad** | `verify:domains`, Docker/GHCR build (`deploy-ghcr.yml` run `52268568270`) | `verify:domains 40/40 (EXIT=0)` · DB-less `next build` `713/713` · GHCR `build-and-push` + `production-smoke` verde (`c2c7b937`) | `VERIFICADO_PROD` |

---

## 2. Prioridades de Saneamiento (Próximos Bloques — NO tocado en Bloque 7)

1. **Configuración externa inmediata (Coolify):** añadir `BOOKING_TOKEN_SECRET` y `STRIPE_WEBHOOK_SECRET` (y validar `N8N_DISPATCH_SECRET` emparejado con n8n).
2. **P1 Funcional / Chat:** corregir detección de negación en `src/lib/agents/bookingSlotsEngine.ts:96,114,281-282` (`"no quiero solista"`), suprimir `"proveedor homologado"` en respuesta de `omni-supervisor-daemon` y quitar `"S-Class"` visible en `src/app/(public)/artistas/page.tsx:118,147`.
3. **P1 Seguridad / Dinero:** revisar `audit:asvs-l3` (`generate-lock:validación numérica de distancia`) y migrar los `20` literales ejecutables de `audit:no-magic-money` a constantes SSOT / exenciones documentadas.
4. **P1 Resiliencia multi-réplica:** persistir `deadLetterQueue` e `InMemoryIdempotencyStore` en PostgreSQL/Redis antes de escalar >1 instancia.
5. **P2 Mantenibilidad & SEO:** actualizar `scripts/verify_middleware_reachability.ts:141` para Next 16 `proxy.ts`, corregir las `5` violaciones SEO públicas (`/`, `/mariachis`, `/despeinadas`), conectar o retirar `/admin/calibrador-proveedores` (`LOCAL_MOCK`) y reducir `CC` de `src/app/api/agents/chat/route.ts:797`.
