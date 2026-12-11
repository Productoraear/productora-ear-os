# T5 · FASE 2 — DIFF PROPUESTO DE `prisma/schema.prisma` (PARADA `ASK FIRST`)

**Estado: NO EJECUTADO.** Este documento es una propuesta de revisión.
`prisma/schema.prisma` **no se ha modificado** y **no se ha ejecutado ninguna migración**
(`prisma migrate dev` / `prisma db push` / `db:migrate:production`). Pendiente de
aprobación explícita del CEO.

- Fecha: 2026-12-11 · Autor: Cline (Especialista Senior Ejecutor)
- Objetivo T5: persistir `AuditEvent` (append-only, sin PII) y RGPD/DSAR
  (`ConsentRecord`, `DsarRequest`) en PostgreSQL.
- Fichero destino: `prisma/schema.prisma` (2 090 líneas hoy). Se **añade al final**;
  no se toca ningún modelo existente.

---

## 1 · Principios que gobiernan el diff

| Regla | Aplicación en este diff |
|---|---|
| INV-14 · 0 PII en logs/payloads | `AuditEvent.payloadSha256` es el **único** rastro del payload: 64 hex. El payload jamás se escribe. |
| Append-only (EP-4) | `AuditEvent` no tiene `updatedAt`. La inmutabilidad se refuerza con reglas del motor (§4). |
| MONEY-1 · céntimos enteros | Las 3 tablas no manejan dinero. Cero `Float`. |
| AF-1 / AF-5 · anti-fachada | Todo evento lleva `source` (`live`/`static`) y sello temporal. |
| INV-20 · `select` quirúrgico | Índices explícitos con nombre (`idx_...`). |
| No romper producción | Cero `DROP`; cero `NOT NULL` sin `DEFAULT` sobre tablas existentes; solo aditivo. |

---

## 2 · DIFF LITERAL PROPUESTO — se añade al final de `prisma/schema.prisma`

### 2.1 · `AuditEvent` (auditoría append-only sin PII)

```prisma
// ==========================================
// 🛡️ T5 · AUDITORÍA APPEND-ONLY SIN PII (P-07 · F-22)
// ==========================================
// Problema que resuelve: `src/lib/observability/trace-context.ts` produce hoy un
// `AuditEvent` encadenado por SHA-256 (`previousHash` → `eventHash`) que NO se
// persiste en ninguna parte. Un ledger de auditoría en memoria es un adorno: se
// pierde en cada redeploy de Coolify y no sirve como prueba ante una
// reclamación («pagué y no veo mi reserva») ni ante una inspección.
//
// Invariantes:
//   · `payloadSha256` es la ÚNICA huella del payload (INV-14: cero PII).
//   · `previousHash` + `eventHash` encadenan los eventos: la fila N-1 sella la
//     fila N. Manipular una fila rompe la cadena (`verifyAuditChain()`).
//   · `seq` único: ancla de idempotencia (N reintentos = 1 fila, INV-08).
//   · `@@unique([traceId, spanId, action])`: no se duplica el MISMO paso de la
//     MISMA traza cuando el header W3C se reenvía.
//   · Sin `updatedAt`: un evento de auditoría no se edita. Solo se inserta.
model AuditEvent {
  id                  String   @id @default(cuid())
  /// Secuencia monotónica del ledger. Clave de idempotencia.
  seq                 Int      @unique
  /// W3C trace-id (32 hex): correlaciona n8n ⇄ Stripe ⇄ MCP ⇄ interno.
  traceId             String
  /// Span-id (16 hex) que originó la decisión.
  spanId              String
  /// Destino: n8n | stripe | mcp | internal (vocabulario cerrado).
  target              String
  /// Acción auditada (`quote.lock`, `checkout.create`, `dsar.received`, ...).
  action              String
  /// Quién ejecutó: `system` | `ai:<agente>` | `user:<id opaco>` | `cron`. CERO PII.
  actor               String   @default("system")
  /// ALLOW | DENY | ESCALATE_HITL (vocabulario cerrado).
  decision            String
  /// Autonomía declarada del flujo (%). > 90 ⇒ ESCALATE_HITL (AGENTS §2).
  autonomyPct         Int      @default(0)
  /// NOT_REQUIRED | PENDING | APPROVED | REJECTED.
  humanInTheLoopState String   @default("NOT_REQUIRED")
  /// SHA-256 (64 hex) del payload canónico. El payload NO se guarda.
  payloadSha256       String
  /// Hash del evento anterior (64 hex). Semilla = 64 ceros (AUDIT_GENESIS_HASH).
  previousHash        String
  /// SHA-256 del propio evento (64 hex), calculado por `createAuditEvent()`.
  eventHash           String
  /// live | static — AF-1: un evento simulado no puede parecer medido.
  source              String   @default("live")
  decidedAt           DateTime @default(now())

  @@unique([traceId, spanId, action], name: "uniq_auditevent_trace_step")
  @@index([traceId], name: "idx_auditevent_trace")
  @@index([decidedAt], name: "idx_auditevent_decided")
  @@index([decision], name: "idx_auditevent_decision")
  @@index([humanInTheLoopState], name: "idx_auditevent_hitl")
  @@map("audit_events")
}
```

### 2.2 · `ConsentRecord` (RGPD art. 7 — consentimiento demostrable)

```prisma
// ==========================================
// ⚖️ T5 · RGPD — CONSENTIMIENTO PERSISTIDO CON VERSIÓN DE POLÍTICA
// ==========================================
// Problema que resuelve: hoy el alta de afiliados
// (`src/app/api/affiliates/register/route.ts`) escribe `User` en Prisma y el
// resto en una bóveda JSON, SIN ningún registro de consentimiento. El RGPD
// (art. 7) exige poder DEMOSTRAR que el interesado consintió, con la versión
// exacta de la política vigente y el canal por el que lo hizo.
//
// Invariantes:
//   · Inmutable como prueba: `policyVersion` + `policySha256` sellan el texto
//     exacto aceptado; si mañana cambia la política, el histórico sigue siendo
//     válido y demostrable.
//   · `@@unique([subjectRef, policyId, policyVersion])` ⇒ N clics de «acepto» =
//     1 fila por versión (idempotencia).
//   · CERO PII directa: `subjectRef` es la referencia opaca ya existente
//     (`User.id` o `affiliateCode`). El email/teléfono vive en `User`.
//   · `withdrawnAt` sin borrar la fila: la retirada es un HECHO que también hay
//     que poder probar.
model ConsentRecord {
  id            String    @id @default(cuid())
  /// Referencia opaca del interesado (`User.id` / `affiliateCode`). No es PII.
  subjectRef    String
  /// AFFILIATE | PROVIDER | CLIENT | LEAD | ARTIST.
  subjectType   String
  /// `privacy` | `marketing` | `cookies_analytics`.
  policyId      String
  /// Versión semántica del texto aceptado (ej. `2026-12-01`).
  policyVersion String
  /// SHA-256 del texto EXACTO mostrado al usuario. Prueba de qué aceptó.
  policySha256  String
  /// web_form | api | whatsapp | phone | paper.
  channel       String
  /// URL canónica donde se otorgó (trazabilidad comercial, AF-4).
  sourceUrl     String?
  /// live | static (AF-1): no se disfraza un consentimiento importado.
  source        String    @default("live")
  grantedAt     DateTime  @default(now())
  /// Retirada: se marca, nunca se borra el hecho.
  withdrawnAt   DateTime?
  /// CONSENT | CONTRACT | LEGAL_OBLIGATION | LEGITIMATE_INTEREST.
  lawfulBasis   String    @default("CONSENT")

  @@unique([subjectRef, policyId, policyVersion], name: "uniq_consent_subject_policy")
  @@index([subjectRef], name: "idx_consent_subject")
  @@index([policyId, policyVersion], name: "idx_consent_policy")
  @@index([grantedAt], name: "idx_consent_granted")
  @@map("consent_records")
}
```

### 2.3 · `DsarRequest` (RGPD arts. 15-22 — derechos del interesado)

```prisma
// ==========================================
// ⚖️ T5 · RGPD — DSAR (DERECHOS DEL INTERESADO, ARTS. 15-22)
// ==========================================
// Problema que resuelve: no existe canal persistido para acceso, rectificación,
// supresión, portabilidad u oposición. Sin plazo medido (`dueAt`) y sin estado
// `RESOLVED`, el plazo legal de un mes (art. 12.3) es una promesa verbal.
//
// Invariantes:
//   · Plazo SIEMPRE calculado: `dueAt` es obligatorio. Un DSAR sin fecha límite
//     es un DSAR perdido.
//   · `requestType` cerrado por `DSAR_REQUEST_TYPES` (`consent.contract.ts`).
//   · `subjectRef` opaco: el interesado se resuelve contra `User`, no se
//     duplica aquí.
//   · `evidenceSha256`: huella de lo entregado/ejecutado (prueba de respuesta).
model DsarRequest {
  id             String    @id @default(cuid())
  /// Referencia opaca del interesado. CERO PII directa (INV-14).
  subjectRef     String
  /// ACCESS | RECTIFICATION | ERASURE | PORTABILITY | RESTRICTION | OBJECTION.
  requestType    String
  /// RECEIVED | IDENTITY_PENDING | IN_PROGRESS | RESOLVED | REJECTED.
  status         String    @default("RECEIVED")
  /// web_form | api | email | whatsapp | phone.
  channel        String
  /// Texto libre YA redactado de PII por `redactPii()` antes de escribir.
  detailRedacted String?   @db.Text
  receivedAt     DateTime  @default(now())
  /// receivedAt + 1 mes (art. 12.3 RGPD). Obligatorio por diseño.
  dueAt          DateTime
  resolvedAt     DateTime?
  /// SHA-256 del expediente de respuesta entregado.
  evidenceSha256 String?
  /// live | static (AF-1).
  source         String    @default("live")

  @@unique([subjectRef, requestType, receivedAt], name: "uniq_dsar_subject_type_time")
  @@index([status, dueAt], name: "idx_dsar_status_due")
  @@index([subjectRef], name: "idx_dsar_subject")
  @@map("dsar_requests")
}
```

---

## 3 · `migration.sql` que se generaría (referencia, NO creado aún)

Directorio previsto: `prisma/migrations/<timestamp>_add_audit_consent_dsar/migration.sql`
— 3 `CREATE TABLE` + 10 `CREATE UNIQUE INDEX` / `CREATE INDEX` sobre `audit_events`,
`consent_records`, `dsar_requests`.

**Solo aditivo:** ninguna tabla existente se altera, ningún `DROP`. Rollback =
`DROP TABLE` de las 3 tablas nuevas (reversible en < 1 min, CHG-2).

---

## 4 · Endurecimiento append-only (requiere OK del CEO)

PostgreSQL permite `UPDATE`/`DELETE` sobre una tabla normal. Para que
`audit_events` sea append-only en el MOTOR y no solo por convención:

```sql
CREATE RULE audit_events_no_update AS ON UPDATE TO audit_events DO INSTEAD NOTHING;
CREATE RULE audit_events_no_delete AS ON DELETE TO audit_events DO INSTEAD NOTHING;
```

Son 2 líneas y convierten la promesa en garantía del motor. **Recomiendo aprobarlas.**

---

## 5 · Riesgos declarados (Premortem, INC-2)

1. **¿Objetivo exacto?** Sí: persistir el `AuditEvent` que hoy se pierde y abrir
   canal RGPD/DSAR real. No es un primo cosmético: las 3 tablas tienen claves de
   idempotencia y sello de versión de política.
2. **Asunciones frágiles:** (a) `seq Int @unique` exige generador monotónico en
   aplicación (`MAX(seq)+1` transaccional + reintento), no `autoincrement`, para
   que el ledger encadene sin huecos. (b) `subjectRef` asume un id opaco previo;
   si el alta llega sin `User.id`, se usa el `affiliateCode` ya emitido.
3. **Alternativa descartada:** reutilizar `ProviderAuditLog` o
   `B2bBookingAuditLog` como ledger global. Descartada: ambas son hijas de una
   entidad (`providerId`, `orderId`) y no admiten eventos transversales
   (`internal`, `mcp`) ni la cadena `previousHash`/`eventHash` que ya calcula
   `trace-context.ts`.
4. **¿Qué se rompería en producción?** Nada existente: migración puramente
   aditiva. El riesgo real es un `migrate dev` que reescriba historia; por eso se
   ejecutará con `prisma migrate deploy` contra `POSTGRES_URL_NON_POOLING`.
5. **Consecuencia aceptada:** 3 tablas nuevas y un índice único por
   `(traceId, spanId, action)`. Coste de almacenamiento despreciable (filas
   < 400 bytes, cero payload).

---

## 6 · Qué se ejecutará TRAS la aprobación (FASE 3)

1. `prisma migrate deploy` con las 3 tablas + reglas append-only.
2. `trace-context.ts` → puerto `AuditEventStore` con `prisma.auditEvent.create`
   (solo `insert`), sin tocar la aritmética pura ya verificada.
3. `src/lib/ssot-v15/02-contracts/consent.contract.ts` + `npm run verify:rgpd-consent`
   exigiendo consentimiento persistido (versión de política + canal DSAR) en el
   alta de afiliados/proveedores.

---

## 7 · Firma de la parada

```
ASK_FIRST :: prisma/schema.prisma
estado     : PROPUESTA (0 escrituras en schema, 0 migraciones ejecutadas)
tablas     : audit_events · consent_records · dsar_requests
naturaleza : aditiva (CREATE TABLE + INDEX) · sin DROP · sin ALTER
requiere   : aprobación explícita del CEO antes de tocar la base de datos
```

