# Workflows n8n de Soporte y Blindaje — EAR OS S-Class

Directorio de workflows n8n listos para importar en `https://n8n.productoraear.com`.

## Cómo importar
1. Ve a tu proyecto: `https://n8n.productoraear.com/projects/BbHFu87gFWH2thL3/workflows`.
2. Botón **"Create Workflow"** → **"Import from File"**.
3. Selecciona el archivo `.json` correspondiente.
4. Configura las credenciales (Telegram, Google Drive, etc.) que pida cada nodo.
5. Activa el workflow con el interruptor **Active**.

## Workflows S-Class soberanos (WF-01 … WF-05) — elevados desde plantillas PYME

Los 5 workflows soberanos sustituyen cualquier plantilla genérica de PYME. Todos
comparten la misma cadena: **nodo de validación → sobre HMAC-SHA256 → receptor
único `/api/webhooks/n8n/workflow-intake` → motor SSOT de EAR OS**.

| Archivo | ID | Trigger | Función |
|---|---|---|---|
| `s-class-wf01-concierge-dual-tunnel.json` | WF-01 | Webhook Túnel A / Túnel B | Lead normalizado a E.164, estado `LEAD_INGESTED_AWAITING_CONCIERGE` y handoff a la **Centralita Oficial (+34 693 693 048)**. |
| `s-class-wf02-stripe-settlement.json` | WF-02 | `checkout.session.completed` pagado | Fianza **50 %** + depósito **100,00 €** para `edwin-agudelo`, split **80/10/10** en céntimos y factura correlativa `EAR-2027-XXXX` (IVA 21 % / 10 %). |
| `s-class-wf03-b2g-lcsp-dossier.json` | WF-03 | Clic "Tramitar Pliego Menor Art. 118" | Guarda de techo **14.250,00 €**, trío DIR3, memoria justificativa y Facturae v3.2.2 para FACe. |
| `s-class-wf04-price-lock-expiry.json` | WF-04 | Cron horario (:05) | Purga de órdenes `PENDING_PRICE_LOCK` con más de **72 h** y liberación de la fecha retenida. |
| `s-class-wf05-provider-homologation.json` | WF-05 | Alta en el directorio | CIF/NIF validado, peaje **100,00 €**, radio de cobertura y rider acústico ≤ **75 W/pax**. |

### Contrato de firma (idéntico al puente canónico)

```
firma = HMAC_SHA256(N8N_DISPATCH_SECRET, `${timestamp}.${rawBody}`)  → hex minúsculas
cabeceras: x-ear-signature · x-ear-timestamp · x-ear-workflow-id
ventana anti-replay: 300 s
sin firma válida → 401 (o 503 si falta el secreto). Nunca 200.
```

El contrato TypeScript vive en `src/lib/automation/n8n-workflow-contracts.ts` y el
receptor en `src/app/api/webhooks/n8n/workflow-intake/route.ts`.

### Variables de entorno (en n8n)

| Variable | Uso |
|---|---|
| `EAR_OS_API_URL` | Base de la API (`https://productoraear.com`). Prohibido localhost en producción. |
| `N8N_DISPATCH_SECRET` | Secreto HMAC-SHA256 compartido con EAR OS. |
| `CENTRALITA_WHATSAPP_URL` | `https://wa.me/34693693048`. |
| `TELEGRAM_SEND_URL` / `TELEGRAM_CHAT_ID` | Aviso al CEO (WF-02). |

### Verificación mecánica

```
npm run verify:workflows                     # 10 puertas · PASS 5/5
npm run verify:workflows -- --probe          # + sonda HTTP al receptor (requiere EAR_OS_API_URL)
node ./node_modules/tsx/dist/cli.mjs scripts/verify_n8n_contract_guards.ts
```

El arnés comprueba sintaxis JSON, cero CRMs ajenos (Airtable/HubSpot/Sheets),
cero `localhost` cableado, firma HMAC presente en los 5, cabeceras del sobre,
paridad con el contrato Zod, céntimos enteros y las guardas de negocio del SSOT.

> **Purga aplicada:** las plantillas genéricas de PYME (`04-seguimiento…`,
> `07-agente-de-ia…`, `03-llamada-perdida…`) usaban `dataTable` propio, Telegram
> genérico y `https://TU-N8N.ejemplo.com`. Ningún nodo de esos flujos se reutiliza
> aquí: el transporte de datos es el bus firmado de EAR OS.

## Workflows incluidos (soporte previo)

| Archivo | Trigger | Función |
|---|---|---|
| `soporte-monitor-uptime.json` | Cron cada 5 min | Llama a `/api/support/health-check` y alerta si algo cae (Telegram/WhatsApp/Email escalonado). |
| `soporte-kpi-diario-0800.json` | Cron 08:00 Madrid | Genera el resumen ejecutivo diario y lo envía a Telegram. |
| `soporte-dlq-reintento.json` | Webhook | Recibe eventos fallidos y los reintenta contra el webhook de negocio original. |
| `agente-whatsapp-concierge-voz.json` | Webhook (Meta Cloud API) | Agente conversacional WhatsApp: acepta texto y **nota de voz**, responde con el conocimiento SSOT de `/api/concierge/chat` y escala a humano (HITL 5%) si el mensaje no es utilizable. |

## Agente WhatsApp (voz) — variables de entorno propias
- `EAR_OS_CONCIERGE_URL` → `https://productoraear.com/api/concierge/chat` (cerebro único, misma base de conocimiento que el widget web).
- `EAR_OS_WHATSAPP_SEND_URL` → endpoint de envío de mensajes de Meta Cloud API.
- `EAR_OS_HITL_URL` → receptor de escalado humano (Telegram/Centralita).

> Este workflow **no hardcodea precios**: toda cifra sale del SSOT vía `/api/concierge/chat` (INV-10).

## Variables de entorno requeridas (en n8n)
- `EAR_HEALTH_CHECK_URL` → `https://productoraear.com/api/support/health-check`
- `CRON_SECRET` → mismo secreto que en Vercel (header `Authorization: Bearer ...`).
- `EAR_KPI_URL` → endpoint del KPI radar (o el webhook `executive-kpi-radar`).
- `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` → para alertas.

## Nota S-Class
Estos workflows NO guardan ni re-hardcodean `verified:true`. Solo observan y alertan.
La fuente de verdad sigue siendo EAR OS (PostgreSQL/Prisma) y Stripe para pagos.