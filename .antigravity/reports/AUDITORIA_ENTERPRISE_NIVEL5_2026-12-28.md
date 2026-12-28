# Auditoría Transversal Enterprise Nivel 5 — EAR OS (Bloque 7)

> **Fecha:** `2026-12-28` · **Commit auditado en producción:** `c2c7b937b386eb0f5d47fa95f439058cf20bb93e` (Bloque 6)
> **GitHub Actions:** Run [`52268568270`](https://github.com/Productoraear/productora-ear-os/actions/runs/52268568270) — `contract-gate=success`, `typecheck-gate=success`, `build-and-push=success`, `production-smoke=success` (sin paso duplicado de Coolify).
> **Salud en vivo:** `https://www.productoraear.com/api/health` → `HTTP 200`, `ok: true`, `buildSha: c2c7b937b386eb0f5d47fa95f439058cf20bb93e`, `ssotHash: cce29f65cdf74dfde75f2f6d4162559bf1fb024116cdfaecb47776e4b3ccbc8f`, `cronConfigured: true`.
> **Regla de hierro respetada:** **0** archivos de aplicación (`src/app/**`, `src/components/**`, `src/lib/**` salvo `control-plane-topology.json`), `prisma/schema.prisma`, `ear-os-ssot.ts` o `package.json` modificados. Todo fallo encontrado se documenta literalmente.

---

## 1. Censo Post-Bloque 6

| Métrica | Valor Literal | Fuente |
|---|---:|---|
| Archivos TypeScript (`src/`) | `2.290` | Censo Bloque 7 |
| Páginas UI (`page.tsx`) | `355` (`271` públicas / `84` internas) | Censo Bloque 7 + `seo_metadata_audit.json` |
| API Routes (`route.ts`) | `280` | Censo Bloque 7 + `control-plane-topology.json` |
| Modelos Prisma | `116` | `prisma/schema.prisma` |
| Rutas `/admin/*` | `39` (`REAL_BD: 16`, `SOLO_LECTURA: 22`, `LOCAL_MOCK: 1`) | [ADMIN_CENSUS_2026-12-28.json](file:///d:/EAR_OS_V2/EAR_OS_V2/.antigravity/reports/ADMIN_CENSUS_2026-12-28.json) |
| Nodos / Aristas Control Plane | `865` nodos / `711` aristas (`CRITICAL: 134`, `HIGH: 271`, `MEDIUM: 460`, `LOW: 0`) | [control-plane-topology.json](file:///d:/EAR_OS_V2/EAR_OS_V2/src/lib/graph/control-plane-topology.json) |
| Nodos / Conexiones Obsidian Map | `217` nodos / `72` conexiones (`103.152` bytes) | [EAR_OS_OBSIDIAN_MAP.html](file:///d:/EAR_OS_V2/EAR_OS_V2/docs/EAR_OS_OBSIDIAN_MAP.html) |

---

## 2. Matriz de 8 Ejes Enterprise Nivel 5

| # | Eje | Veredicto | Evidencia Literal |
|---|---|---|---|
| 1 | **Integridad SSOT & Dinero** | `FAIL (P1)` | `audit:ssot EXIT=0` (`cce29f65...`), `verify:ssot-seal EXIT=0 (17/17)`, `audit:no-clamp-money EXIT=0 (0 violaciones)`, `verify:stripe-contract EXIT=0 (105/105)`. **Fallo real:** `audit:no-magic-money EXIT=1` (`20` literales ejecutables + `109` copy nuevos + `424` congelados). |
| 2 | **Backend, Locks & Concurrencia** | `VERIFICADO_LOCAL` | Bloque 6 `verify_block6_backend_p0.mjs 12/12 PASS` (`activeLockKey` `@unique`, `Serializable`, `1×200 / N-1×409`, `BookingRequest` en PostgreSQL). Deuda de escala P1: `deadLetterQueue` e `InMemoryIdempotencyStore` en memoria. |
| 3 | **Seguridad RBAC, HMAC & ASVS** | `PENDIENTE_CONFIG_EXTERNA` + `FAIL (P1)` | `audit:admin-guard-ast EXIT=0 (77 rutas / 126 handlers / 0 violaciones)`, `audit:public-secrets EXIT=0 (0 fugas)`, `verify:route-gating-hmac EXIT=0 (31/31)`, RBAC live `307 /login` y `401`. **Externos faltantes en Coolify:** `BOOKING_TOKEN_SECRET` (`503 NO_SECRET`) y `STRIPE_WEBHOOK_SECRET` (`400 WEBHOOK_SECRET_MISSING`). **Fallo estático:** `audit:asvs-l3 EXIT=1 (16/17)` (`/api/quote/generate-lock:validación numérica de distancia`). |
| 4 | **Integraciones Externas (Stripe / n8n / WhatsApp)** | `PENDIENTE_CONFIG_EXTERNA` | `n8n.productoraear.com/healthz` → `HTTP 200 (133 ms)` · `POST /api/webhooks/n8n-dispatch` firma falsa → `401 SIGNATURE_MISMATCH` · `GET /api/webhooks/whatsapp-concierge` token inválido → `403` · `POST /api/stripe/webhook` → `400 WEBHOOK_SIGNATURE_MISSING` / `400 WEBHOOK_SECRET_MISSING` · `POST /api/booking/reject` → `400` / `503 NO_SECRET`. |
| 5 | **Embudo IA (`Asesor EAR`)** | `FAIL (P1)` | Sonda live 4 turnos en `c2c7b937`: `allHttp200=true`, `persistedCityOrDate=true`, `noMaitreLeak=true`, `rawMd=false`. **Fallo real (`39/40`):** `"Busco fotografía y finca, no quiero solista"` dispara `explicitSolistaRequested: true` y añade `"Música"` (`src/lib/agents/bookingSlotsEngine.ts:96,114,281-282`), devolviendo `/proveedores?categoria=musica&q=acustico` en Turno 3 y `/reservar/solista?date=2027-07-18&city=Toledo` en Turno 4. Además, Turno 1 (`"Hola, organizo una boda en Toledo"`) cae en `logistics-pricer` imprimiendo desglose oficial antes de pedir fecha/servicios. |
| 6 | **Superficie Pública, UX & Móvil** | `VERIFICADO_PROD` (con hallazgo P2) | Playwright live (`1440×900` y `390×844`): `9/9` rutas desktop con `navCount=1`, `footerCount=1`, `brokenImgs=0`, `CLS=0` (`0.000027` en `/artistas`), `0` `Proveedor Homologado`, `0` `*` en cabecera, `0` lenguaje nupcial en `/b2g` y `/vimume`. Móvil `6/6` con `overflow=false`, `bottomNavCount=0`, `bannerClearsH1=true`. Ficha proveedor: `hasSticky=true`, `hasCentralita=true`, `hasDepositPct=true`, carrito `TU EVENTO (1)`. `CONSOLE_ERRORS=0`. **Hallazgo P2:** `"Boleros S-Class"` visible en `/artistas` (`src/app/(public)/artistas/page.tsx:118,147`). |
| 7 | **SEO, Sitemap & Dominios** | `FAIL (P2)` | `verify:sitemap EXIT=0 (1.714 URLs)`, `verify:domains EXIT=0 (40/40)`. **`audit:seo` stdout `SEO_VERDICT=FAIL`** (aunque retorna `EXIT=0` engañoso): `355` páginas, `23` violaciones (`5` públicas: `/`, `/mariachis`, `/despeinadas`; `18` internas), `193` sin metadata, `271` warnings. |
| 8 | **Mantenibilidad (CISQ, Orphans, Proxy)** | `FAIL (P2)` | **`audit:cisq EXIT=1`**: `896` archivos, `3.952` funciones, `maxCC=523` (`src/app/api/agents/chat/route.ts:797 POST`), `407` violaciones. **`verify:middleware-reachability EXIT=1`**: `TypeError` en `scripts/verify_middleware_reachability.ts:141` (deriva Next.js 16 `proxy.ts`). `audit_orphan_imports.cjs EXIT=0` con `15` imports rotos en zonas excluidas no compiladas. |

---

## 3. Batería Completa de las 22 Compuertas (Literal)

| # | Comando | Exit Code | Resumen Literal |
|---|---|---:|---|
| 1 | `tsc --noEmit` | `0` | Tipado estricto limpio |
| 2 | `npm run audit:ssot` | `0` | `cce29f65...` íntegro (`100.00 %`) |
| 3 | `npm run verify:ssot-seal` | `0` | `17/17 PASS` |
| 4 | `npm run audit:no-clamp-money` | `0` | `295` files, `0` violaciones |
| 5 | `npm run audit:no-magic-money` | **`1`** | `20` código ejecutable + `109` copy nuevo + `424` copy congelado |
| 6 | `npm run audit:repo-coherence` | `0` | `725/5/36`, `0` violaciones |
| 7 | `npm run audit:admin-guard-ast` | `0` | `77` rutas, `126` handlers, `0` violaciones |
| 8 | `npm run audit:cta-matrix` | `0` | PASS |
| 9 | `npm run audit:cls-budget` | `0` | `7/7 PASS` |
| 10 | `npm run verify:confianza` | `0` | PASS |
| 11 | `npm run verify:stripe-contract` | `0` | `105/105 PASS` |
| 12 | `verify_n8n_contract_guards.ts` | `0` | `44/44 PASS` |
| 13 | `npm run audit:omega-rojo` | `0` | `20/20 VERDE` |
| 14 | `npm run audit:asvs-l3` | **`1`** | `16/17 PASS` (`generate-lock:validación numérica de distancia`) |
| 15 | `npm run audit:cisq` | **`1`** | `896` files, `3.952` funcs, `maxCC=523`, `407` violaciones |
| 16 | `npm run audit:public-secrets` | `0` | `0` fugas |
| 17 | `npm run verify:middleware-reachability` | **`1`** | `TypeError` en `scripts/verify_middleware_reachability.ts:141` |
| 18 | `npm run verify:route-gating-hmac` | `0` | `31/31 PASS` |
| 19 | `node scripts/audit_orphan_imports.cjs` | `0` | `15` rotos en zonas excluidas no compiladas |
| 20 | `npm run audit:seo` | `0`* | **Stdout `SEO_VERDICT=FAIL`**: `23` violaciones (`5` públicas, `18` internas), `193` sin metadata |
| 21 | `npm run verify:sitemap` | `0` | `1.714` URLs |
| 22 | `npm run verify:domains` | `0` | `40/40 PASS` |

*\*Nota: `audit:seo` devuelve `EXIT=0` sin `--strict` pese a imprimir `SEO_VERDICT=FAIL`.*

---

## 4. Registro Crudo de Deuda Abierta (`P0 / P1 / P2`)

| ID | Sev | Área | Ubicación / Evidencia | Reproducción / Acción requerida |
|---|---|---|---|---|
| `DEBT-01` | **P0** | Config externa (Coolify) | `POST /api/booking/reject` → `503 NO_SECRET` | Añadir `BOOKING_TOKEN_SECRET` (>= 32 bytes) en Coolify antes de activar cascadas n8n reales. |
| `DEBT-02` | **P0** | Config externa (Coolify) | `POST /api/stripe/webhook` → `400 WEBHOOK_SECRET_MISSING` | Añadir `STRIPE_WEBHOOK_SECRET` real del endpoint webhook en Coolify antes de pasar a Stripe LIVE. |
| `DEBT-03` | **P1** | Chat / Negación de slots | `src/lib/agents/bookingSlotsEngine.ts:96,114,281-282` | Enviar `"Busco fotografía y finca, no quiero solista"` → fija `explicitSolistaRequested: true`, añade `"Música"` y devuelve `/reservar/solista` en Turno 4. |
| `DEBT-04` | **P1** | Chat / Turno 1 prematuro | `POST /api/agents/chat` (`agentUsed: logistics-pricer`) | Enviar `"Hola, organizo una boda en Toledo"` → imprime desglose determinista antes de confirmar fecha/servicio. |
| `DEBT-05` | **P1** | `audit:no-magic-money` | `despeinadas-catalog.ts` (×10), `smart-bundle-matcher.ts` (×3 `15000`), `CartContext.tsx:350`, `b2b-orchestration.ts:43`, `neural-providers.ts:16`, `ProviderProfileDrawer.tsx:548`, `mariachis/page.tsx:353`, `ProviderPortalWave2Tabs.tsx:856`, `PresupuestoExperienceShell.tsx:384` | `EXIT=1`: `20` literales ejecutables + `109` copy nuevos. |
| `DEBT-06` | **P1** | `audit:asvs-l3` | `src/app/api/quote/generate-lock/route.ts` | `16/17`: el check estático `validación numérica de distancia` no reconoce el schema Zod `.finite().nonnegative()` + `if (distanceKm > 5000)`. Alinear auditor AST o añadir guard explícito. |
| `DEBT-07` | **P1** | Resiliencia multi-réplica | `src/lib/services/n8n-dispatcher.ts:100` (`deadLetterQueue = []`) · `src/app/api/reservar/solista/deposit/route.ts:294` (`InMemoryIdempotencyStore`) | Se pierde al reiniciar el contenedor o escalar a >1 réplica; migrar a PostgreSQL/Redis antes de escalado horizontal. |
| `DEBT-08` | **P2** | Fuga visible `"S-Class"` | `src/app/(public)/artistas/page.tsx:118,147` | Playwright detectó `"Boleros S-Class"` / `"boleros S-Class"` en texto público de `/artistas`. |
| `DEBT-09` | **P2** | Admin `LOCAL_MOCK` | `src/app/(admin)/admin/calibrador-proveedores/page.tsx` | Única ruta de las 39 `/admin/*` sin persistencia real en BD. |
| `DEBT-10` | **P2** | `audit:cisq` | `896` archivos / `407` violaciones (`chat/route.ts:797 POST CC=523`) | Descomponer en handlers modulares (también `confirmDateLockPaid` CC=59, `lockDateAtomically` CC=51, `buildHardenedSystemPrompt` CC=47). |
| `DEBT-11` | **P2** | `verify:middleware-reachability` | `scripts/verify_middleware_reachability.ts:141` | `TypeError: Cannot read properties of undefined (reading 'get')` por deriva con Next.js 16 `proxy.ts`. |
| `DEBT-12` | **P2** | `audit:seo` (`5` públicas) | `/`, `/mariachis`, `/despeinadas` + `18` internas + `193` sin metadata | Corregir longitud de `<title>` (50–60) y `description` (140–160). Activar `--strict` en CI cuando proceda. |
| `DEBT-13` | **P2** | Imports rotos excluidos | `audit_orphan_imports.cjs` (`15` en zonas no compiladas) | Limpiar o archivar definitivamente zonas legacy excluidas. |

---

## 5. Org Graph vs. Run Graph

```mermaid
flowchart TD
    subgraph ORG["Org Graph (Declarado)"]
        F["48 agentes · 6 divisiones (omegaFleet.ts)"]
    end
    subgraph RUN["Run Graph (Observado en c2c7b937)"]
        CHAT["/api/agents/chat"] --> LP["logistics-pricer"]
        CHAT --> CGS["concierge-guided-slots"]
        CHAT --> OSD["omni-supervisor-daemon"]
        PROV["/proveedores/[slug]"] --> CART["CartContext · Tu Evento (N)"]
        CART --> MIX["/api/checkout/mixed"]
        MIX --> BR["booking_requests (PostgreSQL)"]
        SOL["/reservar/solista"] --> LOCK["atomicDateLockEngine (Serializable)"]
        BR --> N8N["n8n-dispatcher (HMAC-SHA256)"]
        N8N --> EXT["n8n.productoraear.com (200 OK · 133ms)"]
        EXT --> ACC["/api/booking/accept"]
        EXT --> REJ["/api/booking/reject (503 NO_SECRET)"]
        SOL --> ST["/api/stripe/webhook (WEBHOOK_SECRET_MISSING)"]
    end
```

---

## 6. Censo Completo `/admin/*` (`39` rutas)

Resumen: **`REAL_BD: 16`** · **`SOLO_LECTURA: 22`** · **`LOCAL_MOCK: 1`** ([ADMIN_CENSUS_2026-12-28.json](file:///d:/EAR_OS_V2/EAR_OS_V2/.antigravity/reports/ADMIN_CENSUS_2026-12-28.json)).

| Clasificación | Rutas |
|---|---|
| **`REAL_BD` (16)** | `/admin`, `/admin/arena`, `/admin/artistas`, `/admin/call-center`, `/admin/command-center`, `/admin/compiler`, `/admin/editorial`, `/admin/home-cockpit`, `/admin/legal`, `/admin/mailerfind`, `/admin/proveedores/[slug]`, `/admin/scheduler`, `/admin/telemetria/funnel`, `/admin/video-factory`, `/admin/voice-studio`, `/admin/whatsapp` |
| **`SOLO_LECTURA` (22)** | `/admin/afiliados`, `/admin/agentes`, `/admin/cockpit`, `/admin/components`, `/admin/control`, `/admin/directorio`, `/admin/documentacion`, `/admin/flota`, `/admin/journey-heatmap`, `/admin/licitaciones`, `/admin/manual-operaciones`, `/admin/oracle-compiler`, `/admin/propuestas`, `/admin/propuestas/nueva`, `/admin/proveedores`, `/admin/sentinel`, `/admin/simulador`, `/admin/sourcing`, `/admin/telemetria`, `/admin/tesoreria`, `/admin/training`, `/admin/war-room` |
| **`LOCAL_MOCK` (1)** | `/admin/calibrador-proveedores` |

---

## 7. Checklist Pre-Flight para Pasar Stripe de TEST a LIVE

1. [ ] Configurar **`STRIPE_WEBHOOK_SECRET`** real (modo LIVE `whsec_...`) en Coolify y comprobar que `POST /api/stripe/webhook` con firma inválida responde `400` por firma inválida (no `WEBHOOK_SECRET_MISSING`).
2. [ ] Configurar **`BOOKING_TOKEN_SECRET`** único (>= 32 bytes) en Coolify y comprobar que `POST /api/booking/reject` con token falso responde `401` (no `503 NO_SECRET`).
3. [ ] Confirmar **`STRIPE_SECRET_KEY`** (`sk_live_...`) y **`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`** (`pk_live_...`) emparejados en Coolify.
4. [ ] Confirmar **`N8N_DISPATCH_SECRET`** idéntico en Coolify y n8n (inbound ya devuelve `401 SIGNATURE_MISMATCH`).
5. [ ] Ejecutar **1 pago real de 1 €** (o prueba controlada de reembolso inmediato) en `/reservar/test-1eur` verificando: `checkout.session.completed` → `ProductionEvent` promovido a `PAID_CONFIRMED` + asiento en `commissionLedger` (80/10/10) + idempotencia ante reintento del webhook.
6. [ ] Cerrar **`DEBT-03`** (`"no quiero solista"` en `bookingSlotsEngine.ts`) antes de dirigir tráfico pagado al chat.
7. [ ] Confirmar que `DEBT-07` (cola e idempotencia en memoria) se mantiene con **1 sola réplica** en Coolify o migrar a PostgreSQL/Redis antes de escalar.
