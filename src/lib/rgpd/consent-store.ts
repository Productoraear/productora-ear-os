/**
 * ════════════════════════════════════════════════════════════════════════════
 * EAR OS · RGPD · PUERTO DE ESCRITURA (consent_records · dsar_requests · audit_events)
 * ════════════════════════════════════════════════════════════════════════════
 * Problema que resuelve: `consent.contract.ts` demuestra la SEMÁNTICA (RGPD-1..4)
 * pero es puro y no escribe nada. Sin este puerto, el alta de afiliados y
 * proveedores seguiría sin dejar prueba persistida del consentimiento, y el
 * «plazo de un mes» del DSAR sería una promesa verbal.
 *
 * Contrato de este módulo:
 *   · Sólo INSERT (append-only). Cero `update`/`delete` sobre `audit_events`.
 *   · Idempotencia real: la escritura usa la clave única del motor
 *     (`uniq_consent_subject_policy` / `uniq_dsar_subject_type_time`), de modo
 *     que N reintentos producen 1 fila (INV-08).
 *   · CERO PII (INV-14): sólo viaja `subjectRef` opaco y el `payloadSha256`.
 *   · Módulo de SERVIDOR (`@/lib/prisma`): prohibido en `"use client"` (INV-07).
 * ════════════════════════════════════════════════════════════════════════════
 */

import { prisma } from '@/lib/prisma';

import {
  assertConsentRecord,
  buildDsarRequest,
  resolveDsarDueAt,
  type ConsentRecordInput,
  type ConsentRecordParsed,
  type DsarChannel,
  type DsarRequestParsed,
  type DsarRequestType,
  type DsarStatus,
} from '@/lib/ssot-v15/02-contracts/consent.contract';

/** Resultado de una escritura idempotente (nunca lanza por conflicto). */
export interface PersistResult {
  /** `true` si la fila se creó en esta llamada; `false` si ya existía. */
  readonly inserted: boolean;
  /** Identificador de la fila (creada o preexistente). */
  readonly id: string;
}

/** Detección de la violación de unicidad de Prisma sin depender de su clase. */
function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const candidate = error as { code?: unknown };
  return candidate.code === 'P2002';
}

/**
 * Persiste una concesión de consentimiento. Idempotente por
 * `(subjectRef, policyId, policyVersion)`: repetir el clic no duplica la prueba.
 */
export async function recordConsent(input: ConsentRecordInput): Promise<PersistResult> {
  const consent: ConsentRecordParsed = assertConsentRecord(input);
  try {
    const created = await prisma.consentRecord.create({
      data: {
        subjectRef: consent.subjectRef,
        subjectType: consent.subjectType,
        policyId: consent.policyId,
        policyVersion: consent.policyVersion,
        policySha256: consent.policySha256,
        channel: consent.channel,
        sourceUrl: consent.sourceUrl ?? null,
        source: consent.source,
        grantedAt: new Date(consent.grantedAt),
        withdrawnAt: consent.withdrawnAt === undefined ? null : new Date(consent.withdrawnAt),
        lawfulBasis: consent.lawfulBasis,
      },
      select: { id: true },
    });
    return { inserted: true, id: created.id };
  } catch (error: unknown) {
    // P2002 = restricción única ⇒ el consentimiento YA estaba probado.
    // No se reescribe el hecho: se devuelve la fila existente.
    if (isUniqueViolation(error)) {
      const existing = await prisma.consentRecord.findUnique({
        where: {
          uniq_consent_subject_policy: {
            subjectRef: consent.subjectRef,
            policyId: consent.policyId,
            policyVersion: consent.policyVersion,
          },
        },
        select: { id: true },
      });
      if (existing !== null) return { inserted: false, id: existing.id };
    }
    throw error;
  }
}

/**
 * Marca la RETIRADA de un consentimiento (RGPD art. 7.3). La fila NO se borra:
 * el hecho de haber consentido sigue siendo demostrable.
 */
export async function withdrawConsent(options: {
  readonly subjectRef: string;
  readonly policyId: ConsentRecordParsed['policyId'];
  readonly policyVersion: string;
  readonly withdrawnAt?: string;
}): Promise<PersistResult> {
  const updated = await prisma.consentRecord.update({
    where: {
      uniq_consent_subject_policy: {
        subjectRef: options.subjectRef,
        policyId: options.policyId,
        policyVersion: options.policyVersion,
      },
    },
    data: { withdrawnAt: new Date(options.withdrawnAt ?? new Date().toISOString()) },
    select: { id: true },
  });
  return { inserted: false, id: updated.id };
}

/**
 * Registra una solicitud DSAR con su plazo legal ya calculado (`dueAt`).
 * Idempotente por `uniq_dsar_subject_type_time`.
 */
export async function recordDsarRequest(input: {
  readonly subjectRef: string;
  readonly requestType: DsarRequestType;
  readonly channel: DsarChannel;
  readonly detailRedacted?: string;
  readonly receivedAt: string;
}): Promise<PersistResult> {
  const request: DsarRequestParsed = buildDsarRequest(input);
  try {
    const created = await prisma.dsarRequest.create({
      data: {
        subjectRef: request.subjectRef,
        requestType: request.requestType,
        status: request.status,
        channel: request.channel,
        detailRedacted: request.detailRedacted ?? null,
        receivedAt: new Date(request.receivedAt),
        // RGPD-3: el plazo NUNCA es opcional, se deriva del contrato.
        dueAt: new Date(resolveDsarDueAt(request.receivedAt)),
        source: request.source,
      },
      select: { id: true },
    });
    return { inserted: true, id: created.id };
  } catch (error: unknown) {
    if (isUniqueViolation(error)) {
      const existing = await prisma.dsarRequest.findFirst({
        where: {
          subjectRef: request.subjectRef,
          requestType: request.requestType,
          receivedAt: new Date(request.receivedAt),
        },
        select: { id: true },
      });
      if (existing !== null) return { inserted: false, id: existing.id };
    }
    throw error;
  }
}

/** Cierra un DSAR dejando la huella del expediente entregado (prueba de respuesta). */
export async function resolveDsarRequest(options: {
  readonly id: string;
  readonly status: Extract<DsarStatus, 'RESOLVED' | 'REJECTED'>;
  readonly evidenceSha256?: string;
  readonly resolvedAt?: string;
}): Promise<PersistResult> {
  const resolved = await prisma.dsarRequest.update({
    where: { id: options.id },
    data: {
      status: options.status,
      resolvedAt: new Date(options.resolvedAt ?? new Date().toISOString()),
      evidenceSha256: options.evidenceSha256 ?? null,
    },
    select: { id: true },
  });
  return { inserted: false, id: resolved.id };
}

/**
 * Append-only: un evento de auditoría NUNCA se actualiza ni se borra.
 * `payloadSha256` es el único rastro del payload (INV-14: cero PII).
 */
export async function appendAuditEvent(input: {
  readonly seq: number;
  readonly traceId: string;
  readonly spanId: string;
  readonly target: string;
  readonly action: string;
  readonly decision: string;
  readonly autonomyPct: number;
  readonly payloadSha256: string;
  readonly previousHash: string;
  readonly eventHash: string;
  readonly decidedAt: string;
}): Promise<PersistResult> {
  const created = await prisma.auditEvent.create({
    data: {
      seq: input.seq,
      traceId: input.traceId,
      spanId: input.spanId,
      target: input.target,
      action: input.action,
      decision: input.decision,
      autonomyPct: input.autonomyPct,
      payloadSha256: input.payloadSha256,
      previousHash: input.previousHash,
      eventHash: input.eventHash,
      decidedAt: new Date(input.decidedAt),
    },
    select: { id: true },
  });
  return { inserted: true, id: created.id };
}

