# Mapa de Grafos y Dependencias — EAR OS (Bloque 7 · 2026-12-28)

<!-- AUTO-SYNC:START -->
> **AUTO-SYNC (2026-12-29T16:01:07.426Z · HEAD `c0e090e7`)** — Generado por `scripts/sync_ear_docs_and_graphs.cjs` (0 tokens).

| Métrica / Compuerta | Estado Actual |
|---|---|
| Topología Control Plane | `867` nodos / `714` aristas (`route=355`, `api=279`, `data=119`) |
| Criticidad Control Plane | `CRITICAL=134` · `HIGH=273` · `MEDIUM=460` · `LOW=0` |
| Modelos Prisma | `119` (incl. `n8n_outbox_events`, `idempotency_key_records`, `n8n_inbound_dedup`) |
| Mapa Obsidian HTML | `103452 bytes` |
| ASVS L3 (estático) | `PASS (17/17)` |
| SEO Metadata | `publicViolations=0, totalViolations=18, verdict=FAIL` |
| CISQ Estructural | `files=899, maxCC=561, violations=412` |
| Omega Rojo Scorecard | `20/20 VERDE` |
| Última Sonda Live | `40/40 PASS (sha=1d201697)` |
<!-- AUTO-SYNC:END -->

## 1. Artefactos de Grafo Regenerados

| Artefacto | Script generador | Nodos | Aristas / Conexiones | Distribución verificada |
|---|---|---:|---:|---|
| [control-plane-topology.json](file:///d:/EAR_OS_V2/EAR_OS_V2/src/lib/graph/control-plane-topology.json) | `node scripts/build_operational_control_plane.cjs` (`EXIT=0`) | `865` | `711` | `route: 355` · `api: 280` · `data: 116` · `constitutional: 105` · `domain: 5` · `dataset: 4` |
| [EAR_OS_OBSIDIAN_MAP.html](file:///d:/EAR_OS_V2/EAR_OS_V2/docs/EAR_OS_OBSIDIAN_MAP.html) | `node scripts/generate_obsidian_map.cjs` (`EXIT=0`) | `217` | `72` | Visualizador HTML interactivo (`103.152` bytes) |

**Distribución de criticidad en `control-plane-topology.json`:**
- `CRITICAL`: `134` nodos
- `HIGH`: `271` nodos
- `MEDIUM`: `460` nodos
- `LOW`: `0` nodos

---

## 2. Org Graph vs. Run Graph

- **Org Graph (diseño declarado):** 48 agentes en 6 divisiones (Comercial 8, Técnica 8, Jurídica/B2G/Financiera 8, VIMUME/B2B 8, Sector 6, Artist Career 10) registrados en `omegaFleet.ts`.
- **Run Graph (tráfico real medido en producción `c2c7b937`):**

```mermaid
flowchart LR
    U["Cliente / Navegador"] --> N["SpectorNavbar / CartContext (Tu Evento N)"]
    U --> CH["Asesor EAR (/api/agents/chat)"]
    CH --> BS["bookingSlotsEngine.ts"]
    CH --> LP["logistics-pricer / omni-supervisor-daemon"]
    N --> PROV["/proveedores/[slug] (customDepositPct)"]
    N --> MIX["POST /api/checkout/mixed"]
    N --> SOL["POST /api/reservar/solista/deposit"]
    SOL --> LOCK["atomicDateLockEngine.ts (Serializable + activeLockKey)"]
    MIX --> BR["BookingRequest (booking_requests)"]
    BR --> N8N["n8n-dispatcher.ts (HMAC-SHA256)"]
    N8N --> EXT["n8n.productoraear.com (200 OK · 234ms)"]
    EXT --> ACC["POST /api/booking/accept (Serializable)"]
    EXT --> REJ["POST /api/booking/reject (HMAC token · 503 NO_SECRET hoy)"]
    SOL --> ST["Stripe Checkout -> /api/stripe/webhook"]
    MIX --> ST
    ST --> DB[("PostgreSQL (116 modelos)")]
    LOCK --> DB
    ACC --> DB
    U --> WA["Meta WhatsApp -> /api/webhooks/whatsapp-concierge"]
    WA --> CH
```

---

## 3. Contratos de Integración Externa

| Frontera | Endpoint | Firma / Autenticación | Resultado real medido (`2026-12-28`) |
|---|---|---|---|
| **Stripe → EAR OS** | `POST /api/stripe/webhook` | Header `stripe-signature` + `STRIPE_WEBHOOK_SECRET` | Sin firma: `400 WEBHOOK_SIGNATURE_MISSING` · Con firma falsa: `400 WEBHOOK_SECRET_MISSING` (**pendiente secreto**) |
| **n8n → EAR OS (dispatch)** | `POST /api/webhooks/n8n-dispatch` | `x-ear-timestamp` + `x-ear-signature` (`HMAC-SHA256`) | Firma falsa: `401 SIGNATURE_MISMATCH` (`VERIFICADO_PROD`) |
| **EAR OS → n8n** | `https://n8n.productoraear.com/webhook/*` | `buildSignedN8nHeaders` (`N8N_DISPATCH_SECRET`) | `/healthz`: `200 OK` (`234 ms`) |
| **Proveedor → EAR OS (accept/reject)** | `POST /api/booking/accept` · `/api/booking/reject` | `token` HMAC (`BOOKING_TOKEN_SECRET`) | `/reject` sin token: `400` · Con token inválido: **`503 NO_SECRET` (pendiente secreto)** |
| **Meta WhatsApp → EAR OS** | `GET /api/webhooks/whatsapp-concierge` | `hub.verify_token` == `WHATSAPP_VERIFY_TOKEN` | Token inválido: `403` (`VERIFICADO_PROD`, fail-closed) |
| **Admin RBAC** | `/admin/*` · `/api/admin/*` | Cookie/sesión firmada (`SESSION_SECRET`) | Páginas: `307 /login` · APIs: `401` (`VERIFICADO_PROD`) |

---

## 4. Regeneración de Grafos

```powershell
node scripts/build_operational_control_plane.cjs
node scripts/generate_obsidian_map.cjs
```

> **Nota de alcance:** `build_operational_control_plane.cjs` también actualiza `.vault/**`. Antes de hacer commits acotados de código/documentación, revisar `git status -s` para no mezclar artefactos de vault no solicitados.
