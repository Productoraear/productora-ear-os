/**
 * ════════════════════════════════════════════════════════════════════════════
 * 🏠 HOME ACTS · CONTRATO ISOMORFO (CLIENT-SAFE) — CERO `node:fs`
 * ════════════════════════════════════════════════════════════════════════════
 * DIRECTIVA SUPREMA S-CLASS 2026-12-03 · Bloqueo de frontera servidor/cliente.
 *
 * MOTIVO TÉCNICO (medido, no supuesto):
 *   `HomeVerticalsCinematic.tsx` es `'use client'` y consumía estos mismos
 *   tipos/rótulos desde `home-acts-store.ts`, que importa `node:fs` y `node:path`
 *   para el JSON-SSOT de respaldo. Resultado: `node:fs` viajaba al bundle de
 *   navegador y Turbopack abortaba la emisión de `/`:
 *     «Failed to write app endpoint /page · the chunking context does not
 *      support external modules (request: node:fs)»  → HTTP 500 en la Home.
 *
 * SOLUCIÓN: este módulo concentra el CONTRATO (verticales, rótulos, rutas de
 * portal, interfaces y el formateador `eur()`), con CERO importaciones de Node.
 * `home-acts-store.ts` lo RE-EXPORTA (una sola fuente, cero duplicación), de
 * modo que el servidor y el cockpit siguen importando de donde siempre.
 * ════════════════════════════════════════════════════════════════════════════
 */

/** Las 7 verticales / gremios soberanos del scroll (cerradas, SEC-4). */
export const HOME_ACT_VERTICALS = [
  'musica',
  'fincas',
  'catering',
  'sonido',
  'decoracion_cad',
  'ecuestre',
  'vimume',
] as const;

export type HomeActVertical = (typeof HOME_ACT_VERTICALS)[number];

/** Rótulos en español de cada vertical (UI cockpit + portales). */
export const HOME_ACT_VERTICAL_LABELS: Record<HomeActVertical, string> = {
  musica: 'Música & Espectáculos',
  fincas: 'Fincas, Asadores & Espacios',
  catering: 'Catering & Gastronomía',
  sonido: 'Ingeniería Acústica & Luz',
  decoracion_cad: 'Arquitectura Efímera & Seating CAD',
  ecuestre: 'Alta Escuela Ecuestre',
  vimume: 'VIMUME & Neuroacústica',
};

/** Ruta del portal canónico de cada vertical (0 clics muertos, INV-09). */
export const HOME_ACT_PORTAL_ROUTES: Record<HomeActVertical, string> = {
  musica: '/universo/musica',
  fincas: '/universo/fincas',
  catering: '/universo/catering',
  sonido: '/universo/sonido',
  decoracion_cad: '/universo/decoracion_cad',
  ecuestre: '/universo/ecuestre',
  vimume: '/universo/vimume',
};

export interface HomeActKpiMetric {
  readonly label: string;
  readonly value: string;
}

export interface HomeAct {
  readonly id: string;
  readonly orderIndex: number;
  readonly verticalKey: HomeActVertical;
  readonly title: string;
  readonly subtitle: string;
  readonly badgeText: string | null;
  readonly imageUrl: string;
  readonly destinationUrl: string;
  readonly kpiMetrics: HomeActKpiMetric[];
  readonly isActive: boolean;
}

/** Envelope AF-1: toda lectura declara la verdad de lo sondeado. */
export interface HomeActsSnapshot {
  readonly acts: HomeAct[];
  readonly probed: boolean;
  readonly source: 'live' | 'static';
  readonly mode: 'REAL' | 'SIMULADO';
  readonly checkedAt: string;
}

/** Formatea euros de forma determinista (idéntica en Node/SSR y navegador). */
export function eur(value: number): string {
  return `${String(Math.round(value)).replace(/\B(?=(?:\d{3})+(?!\d))/g, '.')},00 €`;
}
