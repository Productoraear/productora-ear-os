'use client';

/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * MESA DE MANDO · SONDA DE DATOS EN VIVO PARA LOS PANELES
 * ═══════════════════════════════════════════════════════════════════════════════
 * Un único hook que lee un endpoint administrativo y expone un estado HONESTO.
 * INV-17: toda petición externa nace con `AbortController` y su temporizador
 * (8 s). Si la red no responde, el panel pinta «Sin conexión»; jamás una cifra
 * inventada (AF-1 / AF-5).
 * ═══════════════════════════════════════════════════════════════════════════════
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { LiveProbe } from './cockpit-preferences';
import { idleProbe, probeJson } from './cockpit-preferences';

const REQUEST_TIMEOUT_MS = 8000;

export interface LiveData<T> extends LiveProbe<T> {
  /** Relee el endpoint a petición del operador (botón «Actualizar»). */
  readonly refresh: () => void;
}

/**
 * @param url      Endpoint administrativo (null = el panel no lo necesita aún).
 * @param extract  Función pura que convierte el JSON en el modelo del panel.
 * @param enabled  Si es `false` no se dispara ninguna petición (ahorro real).
 */
export function useLiveJson<T>(
  url: string | null,
  extract: (body: unknown) => T | null,
  enabled = true,
): LiveData<T> {
  const [state, setState] = useState<LiveProbe<T>>(idleProbe<T>());
  const [nonce, setNonce] = useState(0);
  const extractRef = useRef(extract);
  extractRef.current = extract;

  const refresh = useCallback(() => {
    setNonce((value) => value + 1);
  }, []);

  useEffect(() => {
    if (!enabled || url === null) {
      setState(idleProbe<T>());
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    setState({ status: 'LOADING', data: null, message: null });

    void probeJson<T>(url, (body) => extractRef.current(body), controller.signal).then((result) => {
      window.clearTimeout(timer);
      if (controller.signal.aborted) return;
      const isEmpty = result.status === 'LIVE' && Array.isArray(result.data) && result.data.length === 0;
      setState(isEmpty ? { status: 'EMPTY', data: result.data, message: null } : result);
    });

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [enabled, nonce, url]);

  return { ...state, refresh };
}

/* ── Lectores defensivos (cero `any`, cero confianza en el JSON) ──────────── */

export function asRecord(value: unknown): Record<string, unknown> | null {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

export function asArray(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : [];
}

export function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback;
}

export function num(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Number.parseFloat(value.replace(',', '.'));
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}
