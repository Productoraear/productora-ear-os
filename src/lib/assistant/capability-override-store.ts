/**
 * ════════════════════════════════════════════════════════════════════════════
 * INTERRUPTOR MANUAL DEL DIRECTOR — PERSISTENCIA EN DISCO
 * ════════════════════════════════════════════════════════════════════════════
 * Por qué existe: la política automática (Paciente Cero / plan de pago) no
 * cubre las muestras puntuales. El CEO necesita encender el agente en una ficha
 * gratuita para enseñarla en una demo, o apagarlo en una ficha de pago mientras
 * se depura. Eso es una ANULACIÓN MANUAL por ficha, no un cambio de plan.
 *
 * POR QUÉ UN JSON EN DISCO Y NO UNA COLUMNA:
 *   El CEO prohibió expresamente tocar `prisma/schema.prisma` en esta directiva.
 *   El patrón es exactamente el que ya usa `src/lib/providers/visibility.ts`
 *   para la whitelist de pagos (`fs` + `src/data/*.json`), de modo que el panel
 *   de administración no introduce una segunda tecnología de persistencia.
 *
 * CANDADOS DUROS:
 *   1. FAIL-CLOSED: un fichero ausente, ilegible o corrupto devuelve «sin
 *      anulación» (manda la política automática). Nunca concede modo agente.
 *   2. Sólo se persisten `true`/`false` reales (`coerceManualOverride`). Una
 *      cadena `"true"` no enciende nada.
 *   3. La clave se normaliza igual que el slug del servidor: un slug inventado
 *      no puede colisionar con una ficha real.
 *   4. MÓDULO DE SERVIDOR (usa `node:fs`). Prohibido importar desde
 *      `"use client"` (INV-07).
 * ════════════════════════════════════════════════════════════════════════════
 */

import fs from 'fs';
import path from 'path';

import {
  coerceManualOverride,
  type ManualCapabilityOverride,
} from '@/lib/assistant/capability-policy';

/** Una anulación registrada (auditoría legible por el CEO). */
export interface CapabilityOverrideRecord {
  /** `true` = forzar agente operativo · `false` = forzar asistente informativo. */
  readonly agentEnabled: boolean;
  /** Quién lo activó (usuario del panel de administración). */
  readonly actor: string;
  /** Marca temporal ISO-8601 de la última mutación. */
  readonly updatedAt: string;
}

export interface CapabilityOverrideFile {
  readonly note: string;
  /** `slug normalizado -> anulación`. */
  readonly overrides: Readonly<Record<string, CapabilityOverrideRecord>>;
}

export const CAPABILITY_OVERRIDE_PATH: string = path.join(
  process.cwd(),
  'src',
  'data',
  'assistant_capability_overrides.json',
);

const EMPTY_FILE: CapabilityOverrideFile = {
  note: 'Interruptor manual del Director (CEO) para muestras puntuales del asistente unico. Editado desde el panel de administracion.',
  overrides: {},
};

/**
 * Normaliza el slug/identidad del rol (proveedor, artista, terapeuta,
 * afiliado…). Un valor que no cumple el contrato se descarta: no se crea una
 * entrada fantasma en el fichero.
 */
export function normalizeOverrideKey(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const value: string = raw.trim().toLowerCase();
  if (value.length < 2 || value.length > 160) return null;
  if (!/^[a-z0-9][a-z0-9._:-]*$/.test(value)) return null;
  return value;
}

/** Lee el fichero completo. Ausente o corrupto ⇒ mapa vacío (fail-closed). */
export function readCapabilityOverrideFile(): CapabilityOverrideFile {
  try {
    if (!fs.existsSync(CAPABILITY_OVERRIDE_PATH)) return EMPTY_FILE;
    const raw: string = fs.readFileSync(CAPABILITY_OVERRIDE_PATH, 'utf-8');
    const parsed: unknown = JSON.parse(raw);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return EMPTY_FILE;
    const overridesRaw: unknown = (parsed as Record<string, unknown>).overrides;
    if (overridesRaw === null || typeof overridesRaw !== 'object' || Array.isArray(overridesRaw)) {
      return EMPTY_FILE;
    }
    const clean: Record<string, CapabilityOverrideRecord> = {};
    for (const [key, value] of Object.entries(overridesRaw as Record<string, unknown>)) {
      const normalized: string | null = normalizeOverrideKey(key);
      if (normalized === null) continue;
      if (value === null || typeof value !== 'object' || Array.isArray(value)) continue;
      const record: Record<string, unknown> = value as Record<string, unknown>;
      const enabled: ManualCapabilityOverride = coerceManualOverride(record.agentEnabled);
      if (enabled === null) continue;
      clean[normalized] = {
        agentEnabled: enabled,
        actor: typeof record.actor === 'string' ? record.actor.slice(0, 120) : 'desconocido',
        updatedAt: typeof record.updatedAt === 'string' ? record.updatedAt : '',
      };
    }
    return { note: EMPTY_FILE.note, overrides: clean };
  } catch (err) {
    console.warn('[CAPABILITY_OVERRIDE] Fichero ilegible, se aplica la politica automatica:', err);
    return EMPTY_FILE;
  }
}

/**
 * Anulación vigente de una ficha. `null` = sin anulación ⇒ manda la política
 * automática. Es la ÚNICA puerta que consultan las rutas del asistente.
 */
export function readCapabilityOverride(rawKey: unknown): ManualCapabilityOverride {
  const key: string | null = normalizeOverrideKey(rawKey);
  if (key === null) return null;
  const record: CapabilityOverrideRecord | undefined = readCapabilityOverrideFile().overrides[key];
  if (record === undefined) return null;
  return coerceManualOverride(record.agentEnabled);
}

export type WriteOverrideResult =
  | { readonly ok: true; readonly active: ManualCapabilityOverride }
  | { readonly ok: false; readonly reason: string };

/**
 * Fija (`true`/`false`) o retira (`null`) la anulación manual de una ficha.
 * `null` borra la entrada: el rol vuelve a la política automática.
 */
export function writeCapabilityOverride(input: {
  readonly key: unknown;
  readonly agentEnabled: ManualCapabilityOverride | unknown;
  readonly actor: string;
}): WriteOverrideResult {
  const key: string | null = normalizeOverrideKey(input.key);
  if (key === null) {
    return { ok: false, reason: 'Se requiere la ficha (slug) del rol para cambiar el modo del asistente.' };
  }
  const coerced: ManualCapabilityOverride = coerceManualOverride(input.agentEnabled);
  if (coerced === null && input.agentEnabled !== null) {
    return {
      ok: false,
      reason: 'El interruptor manual solo admite activar, desactivar o retirar la anulacion.',
    };
  }

  try {
    const current: CapabilityOverrideFile = readCapabilityOverrideFile();
    const next: Record<string, CapabilityOverrideRecord> = { ...current.overrides };
    if (coerced === null) {
      delete next[key];
    } else {
      next[key] = {
        agentEnabled: coerced,
        actor: typeof input.actor === 'string' && input.actor.length > 0 ? input.actor.slice(0, 120) : 'ceo',
        updatedAt: new Date().toISOString(),
      };
    }
    const payload: CapabilityOverrideFile = { note: EMPTY_FILE.note, overrides: next };
    fs.mkdirSync(path.dirname(CAPABILITY_OVERRIDE_PATH), { recursive: true });
    fs.writeFileSync(CAPABILITY_OVERRIDE_PATH, JSON.stringify(payload, null, 2), 'utf-8');
    return { ok: true, active: coerced };
  } catch (err) {
    console.error('[CAPABILITY_OVERRIDE] Error guardando el interruptor manual:', err);
    return { ok: false, reason: 'No se ha podido guardar el interruptor manual del asistente.' };
  }
}
