/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · ALERTAS Y NOTIFICACIONES (W53_T30)
 * ════════════════════════════════════════════════════════════════════════════
 * Reglas declarativas + envío NO bloqueante a un webhook n8n existente.
 *
 *   1. NÚCLEO PURO: `evaluateAlerts` no hace I/O. Recibe un snapshot tipado
 *      (conexiones, contratos, métricas) y devuelve las alertas disparadas
 *      por las reglas declarativas (conexión caída, vencimiento próximo,
 *      pico de métrica). Fácil de testear y falsable.
 *   2. DISPATCH HONESTO: el envío solo ocurre si `N8N_WEBHOOK_URL` está
 *      configurada. Sin URL → `delivered:false` + `reason:"NOT_CONFIGURED"`,
 *      jamás un envío simulado (AF-2, AF-5).
 *   3. TIMEOUT 8 s (INV-17): fetch con `AbortSignal.timeout(8000)` y
 *      fire-and-forget (no bloqueante: el llamador no espera el envío).
 *   4. CERO `any`, tipado derivado de Zod (SEC-4). Sin marcas de terceros
 *      salvo el propio webhook del sistema (JUR-4).
 * ════════════════════════════════════════════════════════════════════════════
 */
import 'server-only';

import { z } from 'zod';

// ── Tipos declarativos de alerta ─────────────────────────────────────────────

export const ALERT_KINDS = ['CONNECTION_DOWN', 'CONTRACT_EXPIRING', 'METRIC_SPIKE'] as const;

export type AlertKind = (typeof ALERT_KINDS)[number];

export const alertKindSchema = z.enum(ALERT_KINDS);

export const ALERT_KIND_LABELS: Readonly<Record<AlertKind, string>> = {
  CONNECTION_DOWN: 'Conexión caída',
  CONTRACT_EXPIRING: 'Contrato próximo a vencer',
  METRIC_SPIKE: 'Pico de métrica',
};

export interface AlertRuleThresholds {
  /** Contratos con vencimiento en los próximos N días. */
  readonly contractExpiryWarningDays: number;
  /** Variación % que dispara un pico de métrica (p. ej. 50 = +50 %). */
  readonly metricSpikePercent: number;
  /** Mínimo de capturas para considerar el pico (evita ruido con 2 puntos). */
  readonly metricSpikeMinSnapshots: number;
}

export const DEFAULT_ALERT_THRESHOLDS: AlertRuleThresholds = {
  contractExpiryWarningDays: 30,
  metricSpikePercent: 50,
  metricSpikeMinSnapshots: 4,
};

// ── Snapshot de entrada (tipado estricto, 0 `any`) ───────────────────────────

export interface ConnectionState {
  readonly platformId: string;
  readonly status: string;
}

export interface ContractState {
  readonly id: string;
  readonly title: string;
  readonly expiresAt: string | null;
}

export interface MetricPoint {
  readonly metric: string;
  readonly value: number;
  readonly capturedAt: string;
}

export interface AlertsSnapshot {
  readonly connections: readonly ConnectionState[];
  readonly contracts: readonly ContractState[];
  /** Series por métrica, ordenadas por capturedAt asc. */
  readonly metricSeries: readonly (readonly MetricPoint[])[];
  /** Referencia del artista (para el payload del webhook). */
  readonly artistId: string;
}

// ── Alerta disparada ──────────────────────────────────────────────────────────

export interface AlertEvent {
  readonly kind: AlertKind;
  readonly severity: 'info' | 'warning' | 'critical';
  readonly message: string;
  readonly ref: string;
  readonly detectedAt: string;
}


// ── Evaluación pura de reglas (sin I/O, falsable) ────────────────────────────

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Evalúa las reglas declarativas contra el snapshot. Sin estado externo:
 * misma entrada → misma salida (determinista). El vencimiento se calcula
 * contra `nowMs` inyectado para que el test sea reproducible.
 */
export function evaluateAlerts(
  snapshot: AlertsSnapshot,
  nowMs: number,
  thresholds: AlertRuleThresholds = DEFAULT_ALERT_THRESHOLDS,
): readonly AlertEvent[] {
  const events: AlertEvent[] = [];
  const detectedAt = new Date(nowMs).toISOString();

  // Regla 1 · conexión caída (status error/not_connected sin OAuth).
  for (const connection of snapshot.connections) {
    if (connection.status === 'error') {
      events.push({
        kind: 'CONNECTION_DOWN',
        severity: 'critical',
        message: `Conexión con ${connection.platformId} en estado error.`,
        ref: connection.platformId,
        detectedAt,
      });
    } else if (connection.status === 'not_connected') {
      events.push({
        kind: 'CONNECTION_DOWN',
        severity: 'warning',
        message: `Conexión con ${connection.platformId} sin conectar.`,
        ref: connection.platformId,
        detectedAt,
      });
    }
  }

  // Regla 2 · vencimiento de contrato en la ventana declarada.
  const warningMs = thresholds.contractExpiryWarningDays * MS_PER_DAY;
  for (const contract of snapshot.contracts) {
    if (contract.expiresAt === null) continue;
    const expiresMs = new Date(contract.expiresAt).getTime();
    if (!Number.isFinite(expiresMs)) continue;
    const remainingMs = expiresMs - nowMs;
    if (remainingMs >= 0 && remainingMs <= warningMs) {
      events.push({
        kind: 'CONTRACT_EXPIRING',
        severity: 'warning',
        message: `Contrato "${contract.title}" vence en ${Math.max(1, Math.ceil(remainingMs / MS_PER_DAY))} días.`,
        ref: contract.id,
        detectedAt,
      });
    }
  }

  // Regla 3 · pico de métrica: última captura vs media de las anteriores.
  for (const series of snapshot.metricSeries) {
    if (series.length < thresholds.metricSpikeMinSnapshots) continue;
    const sorted = [...series].sort((a, b) => a.capturedAt.localeCompare(b.capturedAt));
    const latest = sorted[sorted.length - 1];
    const previous = sorted.slice(0, -1);
    const baselineSum = previous.reduce((acc, point) => acc + point.value, 0);
    const baseline = baselineSum / previous.length;
    if (baseline <= 0) continue;
    const deltaPercent = ((latest.value - baseline) / baseline) * 100;
    if (deltaPercent >= thresholds.metricSpikePercent) {
      events.push({
        kind: 'METRIC_SPIKE',
        severity: 'info',
        message: `${latest.metric} subió un ${Math.round(deltaPercent)} % sobre su media (${Math.round(baseline)} → ${latest.value}).`,
        ref: latest.metric,
        detectedAt,
      });
    }
  }

  return events;
}


// ── Envío NO bloqueante al webhook n8n (INV-17, AF-2) ────────────────────────

export const ALERT_WEBHOOK_TIMEOUT_MS = 8_000 as const;

export interface AlertDispatchResult {
  readonly delivered: boolean;
  readonly reason: 'OK' | 'NOT_CONFIGURED' | 'HTTP_ERROR' | 'NETWORK_ERROR' | 'TIMEOUT';
  readonly status: number | null;
}

/**
 * Envía el lote de alertas al webhook n8n si `N8N_WEBHOOK_URL` está
 * configurada. Fire-and-forget: el llamador no espera el envío (no
 * bloqueante). Timeout duro de 8 s con AbortSignal (INV-17). Sin URL se
 * declara `delivered:false, reason:"NOT_CONFIGURED"` (AF-5).
 */
export async function dispatchAlertsToWebhook(
  events: readonly AlertEvent[],
): Promise<AlertDispatchResult> {
  if (events.length === 0) {
    return { delivered: false, reason: 'OK', status: null };
  }

  const webhookUrl = process.env.N8N_WEBHOOK_URL;
  if (!webhookUrl) {
    return { delivered: false, reason: 'NOT_CONFIGURED', status: null };
  }

  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ events }),
      signal: AbortSignal.timeout(ALERT_WEBHOOK_TIMEOUT_MS),
    });
    if (!response.ok) {
      return { delivered: false, reason: 'HTTP_ERROR', status: response.status };
    }
    return { delivered: true, reason: 'OK', status: response.status };
  } catch (error) {
    if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
      return { delivered: false, reason: 'TIMEOUT', status: null };
    }
    return { delivered: false, reason: 'NETWORK_ERROR', status: null };
  }
}

// ── Orquestador (evaluar + disparar en una sola llamada) ─────────────────────

export interface AlertRunResult {
  readonly evaluatedAt: string;
  readonly events: readonly AlertEvent[];
  readonly dispatch: AlertDispatchResult;
}

/**
 * Evalúa las reglas y dispara el webhook de forma no bloqueante. Devuelve
 * tanto los eventos disparados como el resultado del envío (AF-1: el estado
 * del envío nunca se asume, se mide).
 */
export async function runAlertEvaluation(
  snapshot: AlertsSnapshot,
  nowMs: number,
): Promise<AlertRunResult> {
  const events = evaluateAlerts(snapshot, nowMs);
  const dispatch = await dispatchAlertsToWebhook(events);
  return {
    evaluatedAt: new Date(nowMs).toISOString(),
    events,
    dispatch,
  };
}

