# Manual Operativo Productora EAR / EAR OS (Post-Bloque 6 · 2026-12-28)

> **Estado del sistema:** Producción viva en `https://www.productoraear.com` (`buildSha: c2c7b937b386eb0f5d47fa95f439058cf20bb93e`) · SSOT SHA-256 `cce29f65cdf74dfde75f2f6d4162559bf1fb024116cdfaecb47776e4b3ccbc8f` (`100.00 %`).
> **Centralita operativa única:** `+34 693 693 048` (`https://wa.me/34693693048`).
> **Base de código:** `2.290` archivos TS/TSX · `355` páginas UI · `280` API routes · `116` modelos Prisma (`2026-12-28`).

<!-- AUTO-SYNC:START -->
> **AUTO-SYNC (2026-12-28T21:46:51.979Z · HEAD `f79ae226`)** — Generado por `scripts/sync_ear_docs_and_graphs.cjs` (0 tokens).

| Métrica / Compuerta | Estado Actual |
|---|---|
| Topología Control Plane | `870` nodos / `712` aristas (`route=356`, `api=281`, `data=119`) |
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

## 1. Identidad, Navegación y Superficie Pública

Tras los Bloques 4A, 4B, 5, 5B y las 40 decisiones selladas del CEO:

- **Marca:** `PRODUCTORA EAR` (isotipo diamante, sin asterisco `*`) y `VIMUME` (colibrí) en `/vimume`.
- **Paleta:** Rojo Productora EAR `#E5412D`, negro profundo `#050609`, blanco `#FFFFFF`, superficie alterna `#F9F9F9`, crema `#FFEEC8` (solo detalles de gala).
- **Tipografía:** `Plus Jakarta Sans` (titulares y cuerpo) + `Fragment Mono` (cifras, precios, etiquetas técnicas).
- **Cabecera única (`navCount === 1`, `footerCount === 1`):**
  1. `Proveedores` (`/proveedores`)
  2. `Proyectos` (`/vimume`)
  3. `Nosotros` (`/nosotros`)
  4. `Presupuesto` (`/presupuesto`)
  5. `Contacto` (`/contacto`)
  - CTA derecho: `Tu Evento (N)` (drawer del carrito `SovereignCartDrawer`) + enlace discreto `Soy Profesional` (`/reclamar-perfil`).
  - Móvil `390px`: barra superior compacta (logo, carrito `(N)`, menú) y **sin barra inferior fija**.
- **Banner RGPD compacto:** no tapa el `<h1>` en móvil (`bannerClearsH1: true`) ni el disparador del chat una vez resuelto.
- **Verticales institucionales:** `/b2g` y `/vimume` operan sobre superficie blanca `#FFFFFF / #F9F9F9`, tono institucional/clínico y **0** referencias nupciales (`hasBridalWords: false` verificado en producción).

---

## 2. Embudo de Compra y Asesor EAR (`/api/agents/chat`)

### 2.1. Carrito Multi-Proveedor (`Tu Evento (N)`)
- Disponible desde `/`, `/proveedores`, `/proveedores/[slug]` (con panel lateral `sticky` y botón `data-testid="provider-detail-add-to-event"`) y `/presupuesto`.
- **Depósito editable por proveedor:** campo `customDepositPct` (`prisma/schema.prisma:1996`, rango `20 %–100 %`) y `depositPct` en `BookingRequest` (`prisma/schema.prisma:2901`). Para **Edwin Agudelo (Paciente Cero)** rige el **50 % de reserva** sobre base `350,00 €` (`175,00 €` base en `DEPOSITO_SOLISTA_50_PCT`).
- **Checkout mixto (`/api/checkout/mixed`):** separa líneas confirmadas (pago inmediato) de líneas pendientes en cola con `oneClickPayUrl`.

### 2.2. Asesor EAR (`bookingSlotsEngine.ts` + `/api/agents/chat`)
- Mantiene slots tipados por turno (`currentPath`, `vertical`, `leadTemp`, `eventType`, `city`, `date`, `guests`, `endTime`, `budgetEur`, `services[]`, `explicitSolistaRequested`).
- **Camaleón por URL:** adapta el tono según la ruta actual (`/b2g` → contratación pública, `/` → flujo general 4 pasos).
- **Deuda abierta detectada en Bloque 7 (ver informe):** negación en `bookingSlotsEngine.ts:96,114,281-282` (`"no quiero solista"` dispara `explicitSolistaRequested = true`). No parcheado en Bloque 7 por regla de auditoría pura.

---

## 3. Blindaje Backend de Cobro, Locks y Cascada n8n (Bloque 6)

### 3.1. Stripe & Webhook (`src/app/api/stripe/webhook/route.ts`)
- Acepta `checkout.session.completed` con `metadata.tipo === 'DEPOSITO_SOLISTA_50_PCT'` (y retrocompatibilidad con `DEPOSITO_SOLISTA_S_CLASS`).
- Promueve el bloqueo en PostgreSQL vía `confirmDateLockPaid` dentro de `criticalTasks` y escribe `commissionLedger` (reparto 80/10/10 en céntimos enteros, sin floats IEEE-754).
- **Fail-closed verificado en producción:**
  - Sin firma → `400 WEBHOOK_SIGNATURE_MISSING`.
  - Con firma falsificada sin secreto → `400 WEBHOOK_SECRET_MISSING` (**pendiente configurar `STRIPE_WEBHOOK_SECRET` en Coolify**).

### 3.2. Locks Atómicos contra Doble Reserva (`atomicDateLockEngine.ts`)
- Campo único en PostgreSQL: `ProductionEvent.activeLockKey String? @unique` (`prisma/schema.prisma:654`). Formato: `artista:<slug>::<date>::FULL_DAY`.
- Ejecución dentro de transacción `Serializable`. Colisiones `P2002`/`P2034` devuelven `PRODUCTION_COLLISION` (`HTTP 409`) sin disparar el circuit breaker.
- Al cancelar, se libera con `activeLockKey: null`.

### 3.3. Cascada n8n 2h y `BookingRequest` (`booking_requests`)
- Modelo persistente en PostgreSQL: `BookingRequest @@map("booking_requests")` (`prisma/schema.prisma:2891`), sustituyendo `.data/` volátil.
- **Reclamación atómica (`POST /api/booking/accept`):** `claimBookingRequestAcceptanceAtomically` (`Serializable`) + `updateMany` estricto con `providerId` y `status: 'PENDING'` → `1 × HTTP 200`, `N-1 × HTTP 409`.
- **Rechazo firmado (`POST /api/booking/reject`):** exige `token` HMAC (`400` sin token). **En producción actualmente devuelve `503 NO_SECRET` al recibir token inválido → pendiente configurar `BOOKING_TOKEN_SECRET` en Coolify.**
- **Despacho saliente (`src/lib/services/n8n-dispatcher.ts`):** firma `HMAC-SHA256(timestamp.rawBody)` vía `buildSignedN8nHeaders` usando `N8N_DISPATCH_SECRET`.
- **Deuda de escalabilidad conocida:** `deadLetterQueue` en memoria (`n8n-dispatcher.ts:100`) e `InMemoryIdempotencyStore` en `src/app/api/reservar/solista/deposit/route.ts:294`.

---

## 4. Verticales Especiales (B2G, VIMUME, Afiliados y Editorial)

| Vertical / Módulo | Ruta(s) | Regla Inmutable / Estado |
|---|---|---|
| **B2G / Ayuntamientos** | `/b2g`, `/ayuntamientos`, `/api/b2g/*` | Techo contrato menor Art. 118 LCSP **`<= 14.250,00 €`** (guard explícito, sin recorte silencioso). Exige DIR3 y FACe. Sin lenguaje nupcial. |
| **VIMUME (Neuroacústica 40 Hz)** | `/vimume`, `/api/vimume/*` | 10 % asignado en Split 80/10/10. Superficie clínica blanca. Informes clínicos bajo HITL total (5 %). |
| **Editorial Spector Pro** | `/nosotros`, `/admin/editorial`, `/api/public/editorial-showcase`, `/api/newsletter` | Modelos `EditorialCaseStudy`, `EditorialTeamMember`, `EditorialMetricBinding`, `NewsletterSubscriber`. Métricas reales de BD (`1.771` proveedores, `52` provincias, `0` PII). |
| **Afiliados y Clawbacks** | `/admin/afiliados`, `/api/admin/affiliates/*` | Protegido por RBAC (`HTTP 401` sin sesión). Tablas `AffiliateClawbackLedger`, `AffiliateInboundCommission`, `AffiliatePayoutBatch`. |

---

## 5. Consolas de Administración (`/admin/*`)

Censo medido en Bloque 7 ([ADMIN_CENSUS_2026-12-28.json](file:///d:/EAR_OS_V2/EAR_OS_V2/.antigravity/reports/ADMIN_CENSUS_2026-12-28.json)): **`39` rutas** (`REAL_BD: 16`, `SOLO_LECTURA: 22`, `LOCAL_MOCK: 1`).
- Todas las rutas `/admin/*` redirigen sin sesión a `/login` (`HTTP 307` verificado en `/admin` y `/admin/editorial`).
- Todas las APIs `/api/admin/*` responden `HTTP 401` sin sesión (AST verificado: `77` rutas, `126` handlers, `0` violaciones).
- **Única ruta `LOCAL_MOCK` abierta:** `/admin/calibrador-proveedores` (`src/app/(admin)/admin/calibrador-proveedores/page.tsx`).

---

## 6. Variables de Entorno Críticas (Coolify Bare-Metal `82.29.179.172:8000`)

| Variable | Uso real en código | Estado en producción (`2026-12-28`) |
|---|---|---|
| `DATABASE_URL` / `POSTGRES_PRISMA_URL` | PostgreSQL Prisma | `VERIFICADO_PROD` (`/api/health` OK, `1.771` proveedores) |
| `STRIPE_SECRET_KEY` | Checkout y `generate-lock` HMAC | `PENDIENTE_VERIFICAR_LIVE` (modo Test actual) |
| `STRIPE_WEBHOOK_SECRET` | Verificación firma `/api/stripe/webhook` | **`FALTA EN COOLIFY`** (`WEBHOOK_SECRET_MISSING`) |
| `BOOKING_TOKEN_SECRET` | HMAC `/api/booking/accept` y `/reject` | **`FALTA EN COOLIFY`** (`503 NO_SECRET`) |
| `N8N_BASE_URL` | Base webhooks salientes (`https://n8n.productoraear.com`) | `VERIFICADO_PROD` (`/healthz` HTTP `200`, `234 ms`) |
| `N8N_DISPATCH_SECRET` | Firma `HMAC-SHA256` puente `EAR OS ↔ n8n` | `VERIFICADO_PROD` en inbound (`401 SIGNATURE_MISMATCH`) · confirmar par outbound en Coolify |
| `WHATSAPP_VERIFY_TOKEN` | Verificación webhook Meta `/api/webhooks/whatsapp-concierge` | `VERIFICADO_PROD` (`403` ante token inválido; fail-closed activo) |
| `SESSION_SECRET` | Sesiones RBAC y fallback interno | Confirmar valor único >= 32 bytes |

---

## 7. Runbook de Despliegue y Verificación

1. **Pre-push local obligatorio:** `npm run gate:prepush` (`tsc --noEmit`, `audit:ssot`, `audit:no-clamp-money`, `audit:repo-coherence`, `audit:admin-guard-ast`).
2. **Push a `main` → GitHub Actions (`deploy-ghcr.yml`):** esperar `contract-gate`, `typecheck-gate`, `build-and-push` y `production-smoke` en verde (sin paso duplicado de Coolify desde `c2c7b937`).
3. **Confirmar tag en GHCR:** verificar `sha-<commit>` como `:latest` antes de pulsar *Redeploy* en Coolify.
4. **Sonda post-deploy:** comprobar `https://www.productoraear.com/api/health` (`buildSha`, `ok: true`, `ssotHash: cce29f65...`) y ejecutar `node scripts/audit_total_transversal.mjs`.
