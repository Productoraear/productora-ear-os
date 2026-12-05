'use client';

/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * MESA DE MANDO · CONTRATO DE ESTADO Y PREFERENCIAS DEL OPERADOR
 * ═══════════════════════════════════════════════════════════════════════════════
 * Una sola verdad para el tablero elástico de `/admin`:
 *   · Modo de despliegue (Calma / Operación / Dirección) — persistido por usuario.
 *   · Perfil de lectura (CEO / Familia-Administración / Proveedor) — simplifica
 *     etiquetas y retira acciones destructivas a quien no debe tocarlas.
 *   · Orden de paneles elegido por el usuario — persistido en `localStorage`.
 *   · Contexto compartido (evento / cliente / proveedor) — se propaga a todos
 *     los paneles y queda reflejado en la URL para sobrevivir a recargas.
 *
 * Regla de honestidad: si el navegador prohíbe el almacenamiento, se opera con
 * los valores por defecto y se dice; nunca se finge que se guardó.
 * ═══════════════════════════════════════════════════════════════════════════════
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/* ── 1 · Modos y perfiles ─────────────────────────────────────────────────── */

export type CockpitMode = 'CALMA' | 'OPERACION' | 'COMPLETO';
export type ReaderProfile = 'CEO' | 'FAMILIA' | 'PROVEEDOR';

export const COCKPIT_MODES: readonly { id: CockpitMode; label: string; hint: string }[] = [
  { id: 'CALMA', label: 'Calma', hint: 'Solo lo esencial del día a día' },
  { id: 'OPERACION', label: 'Operación', hint: 'Suma flota, propuestas y centralita' },
  { id: 'COMPLETO', label: 'Dirección', hint: 'Todo, incluidos documentos y diagnóstico' },
] as const;

export const READER_PROFILES: readonly { id: ReaderProfile; label: string; hint: string }[] = [
  { id: 'CEO', label: 'Dirección (CEO)', hint: 'Control total' },
  { id: 'FAMILIA', label: 'Familia / Administración', hint: 'Sin acciones sensibles' },
  { id: 'PROVEEDOR', label: 'Proveedor', hint: 'Solo lectura de su negocio' },
] as const;

/** ¿Este perfil puede ejecutar acciones que mueven dinero o datos? */
export function canOperate(profile: ReaderProfile): boolean {
  return profile === 'CEO';
}

/* ── 2 · Identificadores de panel ─────────────────────────────────────────── */

export type CockpitPanelId =
  | 'VOICE'
  | 'FINANCE'
  | 'AGENDA'
  | 'DIRECTORY'
  | 'FLEET'
  | 'PROPOSALS'
  | 'CALL_CENTER'
  | 'SKILLS'
  | 'DIAGNOSTICS';

export type CockpitTier = 'CALMA' | 'OPERACION' | 'COMPLETO';

export const PANEL_TIER: Record<CockpitPanelId, CockpitTier> = {
  VOICE: 'CALMA',
  FINANCE: 'CALMA',
  AGENDA: 'CALMA',
  DIRECTORY: 'CALMA',
  FLEET: 'OPERACION',
  PROPOSALS: 'OPERACION',
  CALL_CENTER: 'OPERACION',
  SKILLS: 'COMPLETO',
  DIAGNOSTICS: 'COMPLETO',
};

const TIER_ORDER: Record<CockpitTier, number> = { CALMA: 0, OPERACION: 1, COMPLETO: 2 };

export const PANEL_TITLES: Record<CockpitPanelId, string> = {
  VOICE: 'Traductor de órdenes por voz',
  FINANCE: 'Caja, cobros y reparto',
  AGENDA: 'Agenda de eventos y reservas',
  DIRECTORY: 'Clientes, proveedores y centralita',
  FLEET: 'Flota y logística',
  PROPOSALS: 'Propuestas',
  CALL_CENTER: 'Call center y WhatsApp',
  SKILLS: 'Documentos ejecutivos',
  DIAGNOSTICS: 'Diagnóstico técnico',
};

export const DEFAULT_PANEL_ORDER: readonly CockpitPanelId[] = [
  'VOICE',
  'FINANCE',
  'AGENDA',
  'DIRECTORY',
  'FLEET',
  'PROPOSALS',
  'CALL_CENTER',
  'SKILLS',
  'DIAGNOSTICS',
];

/** Paneles visibles para un modo: los de su nivel y los anteriores. */
export function panelsForMode(mode: CockpitMode): readonly CockpitPanelId[] {
  const limit = TIER_ORDER[mode];
  return DEFAULT_PANEL_ORDER.filter((id) => TIER_ORDER[PANEL_TIER[id]] <= limit);
}

/** Reordena respetando el orden guardado y añadiendo los paneles nuevos al final. */
export function normaliseOrder(stored: readonly string[] | null): CockpitPanelId[] {
  const known = new Set<string>(DEFAULT_PANEL_ORDER);
  const seen = new Set<CockpitPanelId>();
  const result: CockpitPanelId[] = [];

  for (const raw of stored ?? []) {
    if (known.has(raw) && !seen.has(raw as CockpitPanelId)) {
      result.push(raw as CockpitPanelId);
      seen.add(raw as CockpitPanelId);
    }
  }
  for (const id of DEFAULT_PANEL_ORDER) {
    if (!seen.has(id)) result.push(id);
  }
  return result;
}

/* ── 3 · Contexto compartido entre paneles ────────────────────────────────── */

export interface CockpitContext {
  readonly id: string;
  readonly label: string;
  readonly kind: 'EVENTO' | 'CLIENTE' | 'PROVEEDOR';
}

/* ── 4 · Almacenamiento tolerante a fallos ────────────────────────────────── */

const STORAGE_PREFIX = 'ear.admin.mesa.';

function readStorage(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(`${STORAGE_PREFIX}${key}`);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${key}`, value);
    return true;
  } catch {
    return false;
  }
}

function isCockpitMode(value: string | null): value is CockpitMode {
  return value === 'CALMA' || value === 'OPERACION' || value === 'COMPLETO';
}

function isReaderProfile(value: string | null): value is ReaderProfile {
  return value === 'CEO' || value === 'FAMILIA' || value === 'PROVEEDOR';
}

/* ── 5 · Hook principal de la mesa ────────────────────────────────────────── */

export interface CockpitPreferences {
  readonly mode: CockpitMode;
  readonly profile: ReaderProfile;
  readonly order: readonly CockpitPanelId[];
  readonly expanded: CockpitPanelId | null;
  readonly context: CockpitContext | null;
  /** `true` si el navegador impidió guardar las preferencias. */
  readonly storageBlocked: boolean;
  readonly setMode: (mode: CockpitMode) => void;
  readonly setProfile: (profile: ReaderProfile) => void;
  readonly movePanel: (id: CockpitPanelId, direction: 'UP' | 'DOWN') => void;
  readonly movePanelTo: (from: CockpitPanelId, to: CockpitPanelId) => void;
  readonly expandPanel: (id: CockpitPanelId | null) => void;
  readonly selectContext: (context: CockpitContext | null) => void;
}

export function useCockpitPreferences(): CockpitPreferences {
  const [mode, setModeState] = useState<CockpitMode>('CALMA');
  const [profile, setProfileState] = useState<ReaderProfile>('CEO');
  const [order, setOrder] = useState<CockpitPanelId[]>(() => normaliseOrder(null));
  const [expanded, setExpanded] = useState<CockpitPanelId | null>(null);
  const [context, setContext] = useState<CockpitContext | null>(null);
  const [storageBlocked, setStorageBlocked] = useState(false);
  const hydrated = useRef(false);

  /** Hidratación desde `localStorage` + parámetros de la URL (una sola vez). */
  useEffect(() => {
    if (hydrated.current) return;
    hydrated.current = true;

    const storedMode = readStorage('mode');
    if (isCockpitMode(storedMode)) setModeState(storedMode);

    const storedProfile = readStorage('profile');
    if (isReaderProfile(storedProfile)) setProfileState(storedProfile);

    const storedOrder = readStorage('order');
    if (storedOrder) {
      try {
        const parsed: unknown = JSON.parse(storedOrder);
        if (Array.isArray(parsed)) {
          setOrder(normaliseOrder(parsed.filter((v): v is string => typeof v === 'string')));
        }
      } catch {
        /* orden corrupto: se queda el canónico */
      }
    }

    // El contexto llega por URL para que un enlace compartido lo traiga puesto.
    try {
      const params = new URLSearchParams(window.location.search);
      const ctxId = params.get('ctx');
      const ctxLabel = params.get('ctxLabel');
      const ctxKind = params.get('ctxKind');
      if (
        ctxId &&
        ctxLabel &&
        (ctxKind === 'EVENTO' || ctxKind === 'CLIENTE' || ctxKind === 'PROVEEDOR')
      ) {
        setContext({ id: ctxId, label: ctxLabel, kind: ctxKind });
      }
      const ctxPanel = params.get('panel');
      if (ctxPanel && (DEFAULT_PANEL_ORDER as readonly string[]).includes(ctxPanel)) {
        setExpanded(ctxPanel as CockpitPanelId);
      }
    } catch {
      /* URL atípica: se ignora */
    }
  }, []);

  const persist = useCallback((key: string, value: string) => {
    if (!writeStorage(key, value)) setStorageBlocked(true);
  }, []);

  const setMode = useCallback(
    (next: CockpitMode) => {
      setModeState(next);
      persist('mode', next);
    },
    [persist],
  );

  const setProfile = useCallback(
    (next: ReaderProfile) => {
      setProfileState(next);
      persist('profile', next);
    },
    [persist],
  );

  const movePanel = useCallback(
    (id: CockpitPanelId, direction: 'UP' | 'DOWN') => {
      setOrder((current) => {
        const index = current.indexOf(id);
        if (index < 0) return current;
        const target = direction === 'UP' ? index - 1 : index + 1;
        if (target < 0 || target >= current.length) return current;
        const next = [...current];
        const [moved] = next.splice(index, 1);
        next.splice(target, 0, moved);
        if (!writeStorage('order', JSON.stringify(next))) setStorageBlocked(true);
        return next;
      });
    },
    [],
  );

  const movePanelTo = useCallback((from: CockpitPanelId, to: CockpitPanelId) => {
    if (from === to) return;
    setOrder((current) => {
      const fromIndex = current.indexOf(from);
      const toIndex = current.indexOf(to);
      if (fromIndex < 0 || toIndex < 0) return current;
      const next = [...current];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      if (!writeStorage('order', JSON.stringify(next))) setStorageBlocked(true);
      return next;
    });
  }, []);

  const expandPanel = useCallback((id: CockpitPanelId | null) => {
    setExpanded(id);
  }, []);

  const selectContext = useCallback((next: CockpitContext | null) => {
    setContext(next);
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      if (next) {
        url.searchParams.set('ctx', next.id);
        url.searchParams.set('ctxLabel', next.label);
        url.searchParams.set('ctxKind', next.kind);
      } else {
        url.searchParams.delete('ctx');
        url.searchParams.delete('ctxLabel');
        url.searchParams.delete('ctxKind');
      }
      window.history.replaceState({}, '', url.toString());
    } catch {
      /* historial bloqueado: el estado en memoria sigue mandando */
    }
  }, []);

  const visibleOrder = useMemo(() => {
    const allowed = new Set<CockpitPanelId>(panelsForMode(mode));
    return order.filter((id) => allowed.has(id));
  }, [mode, order]);

  return {
    mode,
    profile,
    order: visibleOrder,
    expanded,
    context,
    storageBlocked,
    setMode,
    setProfile,
    movePanel,
    movePanelTo,
    expandPanel,
    selectContext,
  };
}

/* ── 6 · Puente de datos: nunca fingir cifras ─────────────────────────────── */

export interface LiveProbe<T> {
  readonly status: 'IDLE' | 'LOADING' | 'LIVE' | 'EMPTY' | 'ERROR';
  readonly data: T | null;
  readonly message: string | null;
}

export function idleProbe<T>(): LiveProbe<T> {
  return { status: 'IDLE', data: null, message: null };
}

/**
 * Lee un endpoint administrativo y devuelve un estado HONESTO:
 *   LIVE    → respondió 200 con dato
 *   EMPTY   → respondió 200 sin filas («Sin datos aún»)
 *   ERROR   → 401/403/503/red: se dice «Sin conexión con…» y NO se pinta nada
 * El panel decide qué texto enseñar; aquí solo se mide.
 */
export async function probeJson<T>(
  url: string,
  extract: (body: unknown) => T | null,
  signal?: AbortSignal,
): Promise<LiveProbe<T>> {
  try {
    const response = await fetch(url, { cache: 'no-store', signal });
    if (!response.ok) {
      return {
        status: 'ERROR',
        data: null,
        message:
          response.status === 401 || response.status === 403
            ? 'Tu perfil no tiene acceso a este panel.'
            : 'Sin conexión con la caja en este momento.',
      };
    }
    const body: unknown = await response.json().catch(() => null);
    const data = extract(body);
    if (data === null) {
      return { status: 'ERROR', data: null, message: 'La respuesta no traía datos legibles.' };
    }
    return { status: 'LIVE', data, message: null };
  } catch (error: unknown) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return { status: 'IDLE', data: null, message: null };
    }
    return { status: 'ERROR', data: null, message: 'Sin conexión con el sistema.' };
  }
}

/* ── 7 · Formato humano de dinero (desde céntimos enteros) ────────────────── */

const EUR_FORMAT = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Céntimos enteros → «1.250,00 €». Cero floats: se divide una sola vez. */
export function eurFromCents(cents: number): string {
  if (!Number.isFinite(cents)) return '—';
  return EUR_FORMAT.format(cents / 100);
}

/** Euros ya convertidos → «1.250,00 €». */
export function eurFromEuros(euros: number): string {
  if (!Number.isFinite(euros)) return '—';
  return EUR_FORMAT.format(euros);
}

/** Fecha legible en español. Texto vacío → se declara la ausencia. */
export function humanDate(raw: string | null | undefined): string {
  if (!raw) return 'Sin fecha';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return 'Sin fecha';
  return parsed.toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' });
}
