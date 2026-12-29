'use client';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * SEATING HEADER ACTIONS — LAS DOS ACCIONES DE CABECERA
 * ════════════════════════════════════════════════════════════════════════════
 * 1 · "Descargar plano / tarjetas de sitio": descarga el plano en `.svg`
 *     (vectorial, sin pérdida) y abre el diálogo de impresión para PDF A4.
 *     Sin librerías de PDF: `print()` es nativo y produce un PDF real con
 *     "Guardar como PDF" en Chrome / Edge / Safari.
 * 2 · CTA principal: "Bloquear distribución y reservar fecha". Serializa el
 *     plano y aterriza en `/presupuesto?seatingPlan=<hash>&leadMagnet=true`.
 *     La cortesía de la herramienta se declara AL LADO del botón, no en un pie
 *     de página: es la condición del cierre, no letra pequeña.
 *
 * Invariante de dinero: aquí NO se escribe ningún importe. `toolValueEur` y
 * `depositEur` llegan formateados desde la ruta con tarifas oficiales.
 * ════════════════════════════════════════════════════════════════════════════
 */

import React, { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FileDown, Lock, Printer } from 'lucide-react';
import { buildBudgetHrefWithPlan, encodePlan } from '@/lib/seating/seating-codec';
import {
  DIETARY_INFO,
  DIETARY_SUPPLEMENT_LABEL,
  DIETARY_TAGS,
  FIXTURE_SPEC,
  TABLE_METRICS,
  clampSeats,
  computeSeatPositions,
  effectiveMetrics,
  fixtureMetrics,
  guestAtSeat,
  guestsOfTable,
  resolveElementLayer,
  rotatedBounds,
  sortRenderablesByLayer,
  tallyDietary,
  tallyDietaryByTable,
  totalSeats,
  unseatedGuests,
  type DietaryTag,
  type FixtureKind,
  type SeatingFixture,
  type SeatingPlan,
  type SeatingTable,
  type TableShape,
} from '@/lib/seating/seating-plan';

const SVG_SHAPE_LABEL: Readonly<Record<TableShape, string>> = Object.freeze({
  round: 'Redonda',
  rectangular: 'Rectangular',
  presidential: 'Presidencial',
});

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapLine(text: string, maxChars: number): readonly string[] {
  if (text.length <= maxChars) return [text];
  const segments = text.split(' · ');
  const lines: string[] = [];
  let current = '';
  for (const segment of segments) {
    const candidate = current.length === 0 ? segment : `${current} · ${segment}`;
    if (candidate.length <= maxChars || current.length === 0) {
      current = candidate;
    } else {
      lines.push(current);
      current = segment;
    }
  }
  if (current.length > 0) lines.push(current);
  return lines;
}

export interface SeatingHeaderActionsProps {
  readonly plan: SeatingPlan;
  /** Valor de catálogo de la herramienta, YA formateado desde la ruta. */
  readonly toolValueEur: string;
  /** Depósito canónico, YA formateado desde la ruta oficial. */
  readonly depositEur: string;
  /** Nombre base del archivo descargado (sin extensión). */
  readonly downloadBaseName: string;
}

interface RosterLine {
  readonly bold: boolean;
  readonly text: string;
}

function buildSvgRosterLines(plan: SeatingPlan, maxCharsPerLine: number): readonly RosterLine[] {
  const lines: RosterLine[] = [];
  plan.tables.forEach((table, index) => {
    const clampedSeats = clampSeats(table.shape, table.seats);
    const guests = guestsOfTable(plan, table.id);
    lines.push({
      bold: true,
      text: `#${index + 1} · ${table.label} (${SVG_SHAPE_LABEL[table.shape]}) — ${guests.length}/${clampedSeats} plazas ocupadas`,
    });
    if (guests.length === 0) {
      lines.push({ bold: false, text: '   Sin comensales asignados' });
      return;
    }
    const formatted = guests
      .map((guest) => {
        const rsvpMark = guest.rsvp === 'confirmed' ? '' : ' (pend.)';
        const dietMark =
          guest.dietary !== undefined && guest.dietary.length > 0
            ? ` [${guest.dietary.map((tag) => DIETARY_INFO[tag].badge).join(',')}]`
            : '';
        return `${(guest.seatIndex ?? 0) + 1}. ${guest.name}${rsvpMark}${dietMark}`;
      })
      .join(' · ');
    for (const wrapped of wrapLine(formatted, maxCharsPerLine)) {
      lines.push({ bold: false, text: `   ${wrapped}` });
    }
  });
  if (plan.tables.length === 0) {
    lines.push({ bold: false, text: 'Sin mesas configuradas en el plano.' });
  }
  const unseated = unseatedGuests(plan);
  if (unseated.length > 0) {
    const unseatedText = `Sin mesa asignada (${unseated.length}): ${unseated.map((guest) => guest.name).join(' · ')}`;
    for (const wrapped of wrapLine(unseatedText, maxCharsPerLine)) {
      lines.push({ bold: false, text: wrapped });
    }
  }
  return lines;
}

interface FixtureXmlBox {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

type FixtureXmlRenderer = (box: FixtureXmlBox) => string;

const FIXTURE_XML_RENDERERS: Readonly<Record<FixtureKind, FixtureXmlRenderer>> = Object.freeze({
  dancefloor: ({ x, y, w, h }) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#f4f4f5" stroke="#18181b" stroke-width="1.2"/><line x1="${x}" y1="${y + h / 2}" x2="${x + w}" y2="${y + h / 2}" stroke="#a1a1aa" stroke-width="0.6"/><line x1="${x + w / 2}" y1="${y}" x2="${x + w / 2}" y2="${y + h}" stroke="#a1a1aa" stroke-width="0.6"/>`,
  cakeTable: ({ x, y, w, h }) => {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const r = Math.max(4, Math.min(w, h) * 0.34);
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="#fff1f2" stroke="#52525b" stroke-width="1.1" stroke-dasharray="4 2"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="#ffffff" stroke="#18181b" stroke-width="0.9"/><circle cx="${cx}" cy="${cy}" r="${r * 0.52}" fill="none" stroke="#52525b" stroke-width="0.8"/>`;
  },
  bar: ({ x, y, w, h }) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h * 0.72}" rx="2" fill="#fefce8" stroke="#18181b" stroke-width="1.2"/><circle cx="${x + w * 0.25}" cy="${y + h * 0.88}" r="3" fill="#ffffff" stroke="#52525b" stroke-width="0.8"/><circle cx="${x + w * 0.5}" cy="${y + h * 0.88}" r="3" fill="#ffffff" stroke="#52525b" stroke-width="0.8"/><circle cx="${x + w * 0.75}" cy="${y + h * 0.88}" r="3" fill="#ffffff" stroke="#52525b" stroke-width="0.8"/>`,
  stage: ({ x, y, w, h }) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="#eef2ff" stroke="#18181b" stroke-width="1.3"/><rect x="${x + w * 0.36}" y="${y + h - 5}" width="${w * 0.28}" height="5" fill="#e4e4e7" stroke="#52525b" stroke-width="0.8"/>`,
  'tent-3x3': ({ x, y, w, h }) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fafaf9" stroke="#18181b" stroke-width="1.2"/><line x1="${x}" y1="${y}" x2="${x + w}" y2="${y + h}" stroke="#71717a" stroke-width="0.9"/><line x1="${x + w}" y1="${y}" x2="${x}" y2="${y + h}" stroke="#71717a" stroke-width="0.9"/>`,
  'tent-6x6': ({ x, y, w, h }) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fafaf9" stroke="#18181b" stroke-width="1.4"/><line x1="${x}" y1="${y}" x2="${x + w}" y2="${y + h}" stroke="#71717a" stroke-width="0.9"/><line x1="${x + w}" y1="${y}" x2="${x}" y2="${y + h}" stroke="#71717a" stroke-width="0.9"/><line x1="${x + w / 2}" y1="${y}" x2="${x + w / 2}" y2="${y + h}" stroke="#a1a1aa" stroke-width="0.7" stroke-dasharray="3 3"/><line x1="${x}" y1="${y + h / 2}" x2="${x + w}" y2="${y + h / 2}" stroke="#a1a1aa" stroke-width="0.7" stroke-dasharray="3 3"/>`,
  'chillout-sofa': ({ x, y, w, h }) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="#f5f5f4" stroke="#18181b" stroke-width="1.1"/><rect x="${x + 2}" y="${y + 2}" width="${w - 4}" height="${h * 0.3}" rx="2" fill="#e7e5e4" stroke="#52525b" stroke-width="0.8"/>`,
  'aisle-carpet': ({ x, y, w, h }) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff1f2" stroke="#881337" stroke-width="1.2"/><rect x="${x + 5}" y="${y + 5}" width="${Math.max(2, w - 10)}" height="${Math.max(2, h - 10)}" fill="none" stroke="#a16207" stroke-width="0.8" stroke-dasharray="4 3"/>`,
  centerpiece: ({ x, y, w, h }) => {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const r = Math.min(w, h) * 0.42;
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#ecfdf5" stroke="#18181b" stroke-width="1"/><circle cx="${cx}" cy="${cy}" r="${r * 0.35}" fill="#18181b"/>`;
  },
  'string-lights': ({ x, y, w, h }) =>
    `<path d="M ${x + 6} ${y + h * 0.5} Q ${x + w * 0.25} ${y + h * 0.16} ${x + w * 0.5} ${y + h * 0.5} T ${x + w - 6} ${y + h * 0.5}" fill="none" stroke="#a16207" stroke-width="1.2"/><circle cx="${x + 6}" cy="${y + h * 0.5}" r="3.5" fill="#fef08a" stroke="#713f12" stroke-width="1"/><circle cx="${x + w - 6}" cy="${y + h * 0.5}" r="3.5" fill="#fef08a" stroke="#713f12" stroke-width="1"/>`,
  'bedouin-10x15': ({ x, y, w, h }) =>
    `<path d="M ${x} ${y} Q ${x + w / 2} ${y + h * 0.08} ${x + w} ${y} Q ${x + w * 0.92} ${y + h / 2} ${x + w} ${y + h} Q ${x + w / 2} ${y + h * 0.92} ${x} ${y + h} Q ${x + w * 0.08} ${y + h / 2} ${x} ${y} Z" fill="#fafaf9" stroke="#713f12" stroke-width="1.3" stroke-dasharray="6 3"/>`,
  'bedouin-15x20': ({ x, y, w, h }) =>
    `<path d="M ${x} ${y} Q ${x + w / 2} ${y + h * 0.08} ${x + w} ${y} Q ${x + w * 0.92} ${y + h / 2} ${x + w} ${y + h} Q ${x + w / 2} ${y + h * 0.92} ${x} ${y + h} Q ${x + w * 0.08} ${y + h / 2} ${x} ${y} Z" fill="#fafaf9" stroke="#713f12" stroke-width="1.5" stroke-dasharray="6 3"/>`,
  'tent-gable': ({ x, y, w, h }) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fafaf9" stroke="#18181b" stroke-width="1.2"/><line x1="${x}" y1="${y + h / 2}" x2="${x + w}" y2="${y + h / 2}" stroke="#18181b" stroke-width="1.2"/>`,
  pergola: ({ x, y, w, h }) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#713f12" stroke-width="1.2" stroke-dasharray="6 3"/><line x1="${x}" y1="${y + h * 0.25}" x2="${x + w}" y2="${y + h * 0.25}" stroke="#a16207" stroke-width="0.8"/><line x1="${x}" y1="${y + h * 0.5}" x2="${x + w}" y2="${y + h * 0.5}" stroke="#a16207" stroke-width="0.8"/><line x1="${x}" y1="${y + h * 0.75}" x2="${x + w}" y2="${y + h * 0.75}" stroke="#a16207" stroke-width="0.8"/>`,
  wall: ({ x, y, w, h }) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#d4d4d8" stroke="#18181b" stroke-width="1.4"/>`,
  'pillar-round': ({ x, y, w, h }) => {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const r = Math.min(w, h) * 0.42;
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#e4e4e7" stroke="#18181b" stroke-width="1.3"/><line x1="${cx - r * 0.6}" y1="${cy}" x2="${cx + r * 0.6}" y2="${cy}" stroke="#52525b" stroke-width="0.8"/>`;
  },
  'pillar-square': ({ x, y, w, h }) =>
    `<rect x="${x + 2}" y="${y + 2}" width="${w - 4}" height="${h - 4}" fill="#e4e4e7" stroke="#18181b" stroke-width="1.3"/><line x1="${x + 2}" y1="${y + 2}" x2="${x + w - 2}" y2="${y + h - 2}" stroke="#52525b" stroke-width="0.8"/><line x1="${x + w - 2}" y1="${y + 2}" x2="${x + 2}" y2="${y + h - 2}" stroke="#52525b" stroke-width="0.8"/>`,
  'door-swing': ({ x, y, w, h }) => {
    const r = Math.min(w, h) * 0.84;
    return `<line x1="${x + w * 0.08}" y1="${y + h * 0.92}" x2="${x + w * 0.08}" y2="${y + h * 0.92 - r}" stroke="#18181b" stroke-width="1.6"/><path d="M ${x + w * 0.08} ${y + h * 0.92 - r} A ${r} ${r} 0 0 1 ${x + w * 0.08 + r} ${y + h * 0.92}" fill="none" stroke="#0369a1" stroke-width="1" stroke-dasharray="3 2"/>`;
  },
  stairs: ({ x, y, w, h }) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#f4f4f5" stroke="#18181b" stroke-width="1.2"/><line x1="${x + w * 0.25}" y1="${y}" x2="${x + w * 0.25}" y2="${y + h}" stroke="#52525b" stroke-width="0.8"/><line x1="${x + w * 0.5}" y1="${y}" x2="${x + w * 0.5}" y2="${y + h}" stroke="#52525b" stroke-width="0.8"/><line x1="${x + w * 0.75}" y1="${y}" x2="${x + w * 0.75}" y2="${y + h}" stroke="#52525b" stroke-width="0.8"/>`,
  'stage-modular': ({ x, y, w, h }) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#eef2ff" stroke="#18181b" stroke-width="1.2"/><line x1="${x + w / 2}" y1="${y}" x2="${x + w / 2}" y2="${y + h}" stroke="#71717a" stroke-width="0.7"/><line x1="${x}" y1="${y + h / 2}" x2="${x + w}" y2="${y + h / 2}" stroke="#71717a" stroke-width="0.7"/>`,
  'u-table': ({ x, y, w, h }) =>
    `<path d="M ${x} ${y} H ${x + w} V ${y + h} H ${x + w * 0.78} V ${y + h * 0.24} H ${x + w * 0.22} V ${y + h} H ${x} Z" fill="#fefce8" stroke="#18181b" stroke-width="1.3"/>`,
  'oval-presidential': ({ x, y, w, h }) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" ry="${h / 2}" fill="#fefce8" stroke="#18181b" stroke-width="1.3"/>`,
  'cocktail-table': ({ x, y, w, h }) => {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const r = Math.min(w, h) * 0.38;
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#fefce8" stroke="#18181b" stroke-width="1.1"/><circle cx="${cx}" cy="${cy}" r="${r * 0.35}" fill="none" stroke="#71717a" stroke-width="0.8"/>`;
  },
  'bar-curved': ({ x, y, w, h }) =>
    `<path d="M ${x + w * 0.08} ${y + h * 0.76} Q ${x + w * 0.5} ${y + h * 0.06} ${x + w * 0.92} ${y + h * 0.76} L ${x + w * 0.8} ${y + h * 0.92} Q ${x + w * 0.5} ${y + h * 0.36} ${x + w * 0.2} ${y + h * 0.92} Z" fill="#fefce8" stroke="#18181b" stroke-width="1.2"/>`,
  'mobile-bar': ({ x, y, w, h }) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h * 0.72}" rx="3" fill="#fefce8" stroke="#18181b" stroke-width="1.2"/><rect x="${x + 5}" y="${y + 4}" width="${w - 10}" height="${h * 0.22}" fill="none" stroke="#71717a" stroke-width="0.8"/>`,
  'chair-chiavari': ({ x, y, w, h }) =>
    `<rect x="${x + 2}" y="${y + 3}" width="${w - 4}" height="${h - 5}" rx="2" fill="#ffffff" stroke="#18181b" stroke-width="1"/><rect x="${x + 2}" y="${y + 1}" width="${w - 4}" height="${h * 0.22}" fill="#52525b"/>`,
  'chair-crossback': ({ x, y, w, h }) =>
    `<rect x="${x + 2}" y="${y + 2}" width="${w - 4}" height="${h - 4}" rx="2" fill="#ffffff" stroke="#18181b" stroke-width="1"/><line x1="${x + 2}" y1="${y + 2}" x2="${x + w - 2}" y2="${y + h - 2}" stroke="#71717a" stroke-width="0.7"/><line x1="${x + w - 2}" y1="${y + 2}" x2="${x + 2}" y2="${y + h - 2}" stroke="#71717a" stroke-width="0.7"/>`,
  'chair-tiffany': ({ x, y, w, h }) =>
    `<rect x="${x + 2}" y="${y + 2}" width="${w - 4}" height="${h - 4}" rx="${w * 0.35}" fill="#ffffff" stroke="#18181b" stroke-width="1"/>`,
  'chair-medallion': ({ x, y, w, h }) =>
    `<circle cx="${x + w / 2}" cy="${y + h * 0.56}" r="${Math.min(w, h) * 0.34}" fill="#ffffff" stroke="#18181b" stroke-width="1"/><path d="M ${x + 3} ${y + h * 0.24} Q ${x + w / 2} ${y + 2} ${x + w - 3} ${y + h * 0.24}" fill="none" stroke="#18181b" stroke-width="1.1"/>`,
  'bench-rustic': ({ x, y, w, h }) =>
    `<rect x="${x}" y="${y + h * 0.15}" width="${w}" height="${h * 0.7}" rx="2" fill="#f5f5f4" stroke="#18181b" stroke-width="1.1"/><line x1="${x}" y1="${y + h / 2}" x2="${x + w}" y2="${y + h / 2}" stroke="#71717a" stroke-width="0.8"/>`,
  'arch-circle': ({ x, y, w, h }) =>
    `<path d="M ${x + w * 0.14} ${y + h * 0.8} A ${w * 0.36} ${h * 0.56} 0 0 1 ${x + w * 0.86} ${y + h * 0.8}" fill="none" stroke="#18181b" stroke-width="1.6"/><circle cx="${x + w * 0.5}" cy="${y + h * 0.24}" r="3.5" fill="#52525b"/>`,
  'arch-hexagonal': ({ x, y, w, h }) =>
    `<polyline points="${x + w * 0.12},${y + h * 0.86} ${x + w * 0.24},${y + h * 0.26} ${x + w * 0.5},${y + h * 0.12} ${x + w * 0.76},${y + h * 0.26} ${x + w * 0.88},${y + h * 0.86}" fill="none" stroke="#18181b" stroke-width="1.5"/>`,
  'arch-canopy': ({ x, y, w, h }) =>
    `<rect x="${x + 2}" y="${y + 2}" width="${w - 4}" height="${h - 4}" fill="none" stroke="#18181b" stroke-width="1.1" stroke-dasharray="4 3"/><line x1="${x + 2}" y1="${y + 2}" x2="${x + w - 2}" y2="${y + h - 2}" stroke="#71717a" stroke-width="0.7"/>`,
  'arch-floral': ({ x, y, w, h }) =>
    `<rect x="${x + w * 0.06}" y="${y + h * 0.18}" width="${w * 0.88}" height="${h * 0.24}" rx="2" fill="#fff1f2" stroke="#18181b" stroke-width="1.2"/><rect x="${x + w * 0.06}" y="${y + h * 0.24}" width="${w * 0.12}" height="${h * 0.6}" fill="#e4e4e7" stroke="#52525b" stroke-width="0.9"/><rect x="${x + w * 0.82}" y="${y + h * 0.24}" width="${w * 0.12}" height="${h * 0.6}" fill="#e4e4e7" stroke="#52525b" stroke-width="0.9"/>`,
  'aisle-white': ({ x, y, w, h }) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#ffffff" stroke="#52525b" stroke-width="1.1"/><rect x="${x + 4}" y="${y + 4}" width="${Math.max(2, w - 8)}" height="${Math.max(2, h - 8)}" fill="none" stroke="#a16207" stroke-width="0.8" stroke-dasharray="4 3"/>`,
  'aisle-jute': ({ x, y, w, h }) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fefce8" stroke="#78350f" stroke-width="1.1"/><rect x="${x + 4}" y="${y + 4}" width="${Math.max(2, w - 8)}" height="${Math.max(2, h - 8)}" fill="none" stroke="#92400e" stroke-width="0.8" stroke-dasharray="2 2"/>`,
  'aisle-persian': ({ x, y, w, h }) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff1f2" stroke="#881337" stroke-width="1.2"/><polygon points="${x + w / 2},${y + h * 0.36} ${x + w * 0.72},${y + h * 0.5} ${x + w / 2},${y + h * 0.64} ${x + w * 0.28},${y + h * 0.5}" fill="none" stroke="#a16207" stroke-width="0.9"/>`,
  pedestal: ({ x, y, w, h }) =>
    `<rect x="${x + 2}" y="${y + 2}" width="${w - 4}" height="${h - 4}" rx="2" fill="#f5f5f4" stroke="#18181b" stroke-width="1"/><circle cx="${x + w / 2}" cy="${y + h / 2}" r="${Math.min(w, h) * 0.22}" fill="#52525b"/>`,
  lectern: ({ x, y, w, h }) =>
    `<rect x="${x + w * 0.2}" y="${y + h * 0.16}" width="${w * 0.6}" height="${h * 0.68}" rx="2" fill="#f5f5f4" stroke="#18181b" stroke-width="1.1"/><line x1="${x + w * 0.5}" y1="${y + h * 0.25}" x2="${x + w * 0.5}" y2="${y + h * 0.08}" stroke="#18181b" stroke-width="1"/>`,
  'centerpiece-low': ({ x, y, w, h }) => {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const r = Math.min(w, h) * 0.42;
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#ecfdf5" stroke="#18181b" stroke-width="1"/><circle cx="${cx}" cy="${cy}" r="${r * 0.35}" fill="#18181b"/>`;
  },
  'candelabra-tall': ({ x, y, w, h }) => {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const r = Math.min(w, h) * 0.38;
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#fefce8" stroke="#18181b" stroke-width="1"/><line x1="${cx - r * 0.7}" y1="${cy}" x2="${cx + r * 0.7}" y2="${cy}" stroke="#18181b" stroke-width="0.9"/><line x1="${cx}" y1="${cy - r * 0.7}" x2="${cx}" y2="${cy + r * 0.7}" stroke="#18181b" stroke-width="0.9"/>`;
  },
  photocall: ({ x, y, w, h }) =>
    `<rect x="${x}" y="${y + h * 0.14}" width="${w}" height="${h * 0.34}" rx="2" fill="#ecfeff" stroke="#18181b" stroke-width="1.2"/><circle cx="${x + w * 0.5}" cy="${y + h * 0.72}" r="4" fill="none" stroke="#52525b" stroke-width="1"/>`,
  'photobooth-360': ({ x, y, w, h }) => {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const r = Math.min(w, h) * 0.44;
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#ecfeff" stroke="#18181b" stroke-width="1.1" stroke-dasharray="4 3"/><circle cx="${cx}" cy="${cy}" r="${r * 0.55}" fill="#ffffff" stroke="#18181b" stroke-width="1.1"/><line x1="${cx}" y1="${cy}" x2="${cx + r * 0.85}" y2="${cy - r * 0.3}" stroke="#18181b" stroke-width="1.1"/>`;
  },
  'cake-table': ({ x, y, w, h }) => {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const r = Math.max(4, Math.min(w, h) * 0.34);
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="#fff1f2" stroke="#18181b" stroke-width="1.1"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="#ffffff" stroke="#18181b" stroke-width="0.9"/>`;
  },
  'candy-bar': ({ x, y, w, h }) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="#fff1f2" stroke="#18181b" stroke-width="1.1"/><circle cx="${x + w * 0.25}" cy="${y + h * 0.55}" r="3.5" fill="#ffffff" stroke="#52525b" stroke-width="0.8"/><circle cx="${x + w * 0.5}" cy="${y + h * 0.55}" r="3.5" fill="#ffffff" stroke="#52525b" stroke-width="0.8"/><circle cx="${x + w * 0.75}" cy="${y + h * 0.55}" r="3.5" fill="#ffffff" stroke="#52525b" stroke-width="0.8"/>`,
  'jamon-corner': ({ x, y, w, h }) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="#fff7ed" stroke="#18181b" stroke-width="1.1"/><rect x="${x + w * 0.14}" y="${y + h * 0.32}" width="${w * 0.42}" height="${h * 0.36}" fill="#ffffff" stroke="#52525b" stroke-width="0.8"/>`,
  'cheese-buffet': ({ x, y, w, h }) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="#fefce8" stroke="#18181b" stroke-width="1.1"/><circle cx="${x + w * 0.3}" cy="${y + h * 0.5}" r="4.5" fill="#ffffff" stroke="#52525b" stroke-width="0.8"/><circle cx="${x + w * 0.58}" cy="${y + h * 0.5}" r="3.5" fill="#ffffff" stroke="#52525b" stroke-width="0.8"/>`,
  'glitter-bar': ({ x, y, w, h }) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="#faf5ff" stroke="#18181b" stroke-width="1.1"/><circle cx="${x + w * 0.25}" cy="${y + h * 0.5}" r="3.5" fill="#ffffff" stroke="#52525b" stroke-width="0.8"/><circle cx="${x + w * 0.5}" cy="${y + h * 0.5}" r="3.5" fill="#ffffff" stroke="#52525b" stroke-width="0.8"/><circle cx="${x + w * 0.75}" cy="${y + h * 0.5}" r="3.5" fill="#ffffff" stroke="#52525b" stroke-width="0.8"/>`,
  'guestbook-table': ({ x, y, w, h }) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="#fefce8" stroke="#18181b" stroke-width="1.1"/><rect x="${x + w * 0.3}" y="${y + h * 0.26}" width="${w * 0.4}" height="${h * 0.48}" fill="#ffffff" stroke="#52525b" stroke-width="0.9"/><line x1="${x + w * 0.5}" y1="${y + h * 0.26}" x2="${x + w * 0.5}" y2="${y + h * 0.74}" stroke="#52525b" stroke-width="0.8"/>`,
  'string-lights-zigzag': ({ x, y, w, h }) =>
    `<polyline points="${x + 4},${y + h * 0.2} ${x + w * 0.25},${y + h * 0.8} ${x + w * 0.5},${y + h * 0.2} ${x + w * 0.75},${y + h * 0.8} ${x + w - 4},${y + h * 0.2}" fill="none" stroke="#a16207" stroke-width="1.2"/>`,
  'led-uplight': ({ x, y, w, h }) =>
    `<circle cx="${x + w / 2}" cy="${y + h / 2}" r="${Math.min(w, h) * 0.42}" fill="#e0f2fe" stroke="#0369a1" stroke-width="1" stroke-dasharray="2 2"/>`,
  'lighting-truss': ({ x, y, w, h }) =>
    `<rect x="${x}" y="${y + h * 0.22}" width="${w}" height="${h * 0.56}" fill="none" stroke="#0369a1" stroke-width="1.2"/><line x1="${x}" y1="${y + h * 0.22}" x2="${x + w}" y2="${y + h * 0.78}" stroke="#0284c7" stroke-width="0.8"/><line x1="${x}" y1="${y + h * 0.78}" x2="${x + w}" y2="${y + h * 0.22}" stroke="#0284c7" stroke-width="0.8"/>`,
  'hanging-lamps': ({ x, y, w, h }) =>
    `<line x1="${x + w * 0.15}" y1="${y + h / 2}" x2="${x + w * 0.85}" y2="${y + h / 2}" stroke="#a16207" stroke-width="0.9" stroke-dasharray="3 2"/><circle cx="${x + w * 0.2}" cy="${y + h / 2}" r="4.5" fill="#fef9c3" stroke="#713f12" stroke-width="0.9"/><circle cx="${x + w * 0.5}" cy="${y + h / 2}" r="4.5" fill="#fef9c3" stroke="#713f12" stroke-width="0.9"/><circle cx="${x + w * 0.8}" cy="${y + h / 2}" r="4.5" fill="#fef9c3" stroke="#713f12" stroke-width="0.9"/>`,
  'wood-light-post': ({ x, y, w, h }) =>
    `<circle cx="${x + w / 2}" cy="${y + h / 2}" r="${Math.min(w, h) * 0.42}" fill="#fefce8" stroke="#713f12" stroke-width="1" stroke-dasharray="3 2"/><rect x="${x + w * 0.35}" y="${y + h * 0.35}" width="${w * 0.3}" height="${h * 0.3}" fill="#713f12"/>`,
  'stage-dj': ({ x, y, w, h }) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="#eef2ff" stroke="#18181b" stroke-width="1.3"/><rect x="${x + w * 0.28}" y="${y + h * 0.24}" width="${w * 0.44}" height="${h * 0.3}" fill="#ffffff" stroke="#18181b" stroke-width="1"/><circle cx="${x + w * 0.41}" cy="${y + h * 0.39}" r="3.5" fill="none" stroke="#18181b" stroke-width="0.9"/><circle cx="${x + w * 0.59}" cy="${y + h * 0.39}" r="3.5" fill="none" stroke="#18181b" stroke-width="0.9"/>`,
  'sofa-chester': ({ x, y, w, h }) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="#f5f5f4" stroke="#18181b" stroke-width="1.2"/><rect x="${x + 2}" y="${y + 2}" width="${w - 4}" height="${h * 0.3}" rx="2" fill="#e7e5e4" stroke="#52525b" stroke-width="0.8"/>`,
  'sofa-pallet': ({ x, y, w, h }) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="#fefce8" stroke="#18181b" stroke-width="1.1"/><line x1="${x}" y1="${y + h * 0.33}" x2="${x + w}" y2="${y + h * 0.33}" stroke="#71717a" stroke-width="0.8"/><line x1="${x}" y1="${y + h * 0.66}" x2="${x + w}" y2="${y + h * 0.66}" stroke="#71717a" stroke-width="0.8"/>`,
  'coffee-table': ({ x, y, w, h }) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="#fafaf9" stroke="#18181b" stroke-width="1.1"/><rect x="${x + 4}" y="${y + 4}" width="${Math.max(2, w - 8)}" height="${Math.max(2, h - 8)}" fill="none" stroke="#71717a" stroke-width="0.7"/>`,
  'olive-tree': ({ x, y, w, h }) => {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const r = Math.min(w, h) * 0.44;
    return `<circle cx="${cx}" cy="${cy}" r="${r * 0.88}" fill="#f5e6df" stroke="#b85d38" stroke-width="1.8"/><circle cx="${cx}" cy="${cy}" r="${r * 0.68}" fill="#ecfdf5" stroke="#15803d" stroke-width="1" stroke-dasharray="3 2"/><circle cx="${cx}" cy="${cy}" r="${r * 0.22}" fill="#78350f"/>`;
  },
  'hedge-planter': ({ x, y, w, h }) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="#ecfdf5" stroke="#15803d" stroke-width="1.1"/><line x1="${x + 3}" y1="${y + h / 2}" x2="${x + w - 3}" y2="${y + h / 2}" stroke="#16a34a" stroke-width="0.8" stroke-dasharray="3 2"/>`,
  'tent-transparent': ({ x, y, w, h }) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#f0f9ff" fill-opacity="0.65" stroke="#0369a1" stroke-width="1.3"/><line x1="${x}" y1="${y + h / 2}" x2="${x + w}" y2="${y + h / 2}" stroke="#0369a1" stroke-width="1.3"/><line x1="${x + w * 0.25}" y1="${y}" x2="${x + w * 0.25}" y2="${y + h}" stroke="#38bdf8" stroke-width="0.7"/><line x1="${x + w * 0.5}" y1="${y}" x2="${x + w * 0.5}" y2="${y + h}" stroke="#38bdf8" stroke-width="0.7"/><line x1="${x + w * 0.75}" y1="${y}" x2="${x + w * 0.75}" y2="${y + h}" stroke="#38bdf8" stroke-width="0.7"/>`,
  'entry-portico': ({ x, y, w, h }) =>
    `<rect x="${x + w * 0.06}" y="${y + h * 0.2}" width="${w * 0.16}" height="${h * 0.6}" fill="#e7e5e4" stroke="#18181b" stroke-width="1.1"/><rect x="${x + w * 0.78}" y="${y + h * 0.2}" width="${w * 0.16}" height="${h * 0.6}" fill="#e7e5e4" stroke="#18181b" stroke-width="1.1"/><path d="M ${x + w * 0.14} ${y + h * 0.56} Q ${x + w * 0.5} ${y + h * 0.06} ${x + w * 0.86} ${y + h * 0.56}" fill="none" stroke="#18181b" stroke-width="1.4"/>`,
  'masonry-wall': ({ x, y, w, h }) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#d6d3d1" stroke="#18181b" stroke-width="1.3"/><line x1="${x}" y1="${y + h / 2}" x2="${x + w}" y2="${y + h / 2}" stroke="#57534e" stroke-width="0.7"/><line x1="${x + w * 0.25}" y1="${y}" x2="${x + w * 0.25}" y2="${y + h / 2}" stroke="#57534e" stroke-width="0.7"/><line x1="${x + w * 0.5}" y1="${y + h / 2}" x2="${x + w * 0.5}" y2="${y + h}" stroke="#57534e" stroke-width="0.7"/><line x1="${x + w * 0.75}" y1="${y}" x2="${x + w * 0.75}" y2="${y + h / 2}" stroke="#57534e" stroke-width="0.7"/>`,
  'stone-column': ({ x, y, w, h }) => {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const r = Math.min(w, h) * 0.31;
    return `<rect x="${x + 2}" y="${y + 2}" width="${w - 4}" height="${h - 4}" fill="#e7e5e4" stroke="#18181b" stroke-width="1.2"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="#ffffff" stroke="#18181b" stroke-width="1"/>`;
  },
  'moving-head': ({ x, y, w, h }) => {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const r = Math.min(w, h) * 0.34;
    return `<rect x="${cx - r}" y="${cy - r * 0.85}" width="${r * 2}" height="${r * 1.7}" rx="2" fill="#fef9c3" stroke="#a16207" stroke-width="1.1"/><circle cx="${cx}" cy="${cy}" r="${r * 0.55}" fill="#FFEEC8" stroke="#713f12" stroke-width="0.9"/>`;
  },
  'esparto-pouf': ({ x, y, w, h }) => {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const r = Math.min(w, h) * 0.42;
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#fef3c7" stroke="#92400e" stroke-width="1.1"/><circle cx="${cx}" cy="${cy}" r="${r * 0.65}" fill="none" stroke="#92400e" stroke-width="0.8" stroke-dasharray="3 2"/><circle cx="${cx}" cy="${cy}" r="${r * 0.3}" fill="none" stroke="#92400e" stroke-width="0.7"/>`;
  },
});

function buildSingleFixtureSvgMarkup(
  fixture: SeatingFixture,
  margin: number,
  headerH: number,
  pxPerM: number,
): readonly string[] {
  const spec = FIXTURE_SPEC[fixture.kind];
  const w = spec.width * fixture.scale * pxPerM;
  const h = spec.height * fixture.scale * pxPerM;
  const x = margin + fixture.x * pxPerM;
  const y = headerH + fixture.y * pxPerM;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const layer = resolveElementLayer(fixture);
  const shapes = FIXTURE_XML_RENDERERS[fixture.kind]({ x, y, w, h });
  return [
    `<g data-element-id="${escapeXml(fixture.id)}" data-layer="${layer}" transform="rotate(${fixture.rotation} ${cx} ${cy})">${shapes}</g>`,
    `<text x="${cx}" y="${cy + 3}" text-anchor="middle" font-family="monospace" font-size="8.5" fill="#27272a">${escapeXml(
      fixture.label,
    )}</text>`,
  ];
}

function buildSingleTableSvgMarkup(
  plan: SeatingPlan,
  table: SeatingTable,
  tableNumber: number,
  margin: number,
  headerH: number,
  pxPerM: number,
): readonly string[] {
  const seatRadius = 6;
  const seatGap = 10;
  const out: string[] = [];
  const metrics = TABLE_METRICS[table.shape];
  const clampedSeats = clampSeats(table.shape, table.seats);
  const w = metrics.width * table.scale * pxPerM;
  const h = metrics.height * table.scale * pxPerM;
  const x = margin + table.x * pxPerM;
  const y = headerH + table.y * pxPerM;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const layer = resolveElementLayer(table);

  const occupants = Array.from({ length: clampedSeats }, (_unused, seatIdx) => guestAtSeat(plan, table.id, seatIdx));
  const occupied = occupants.filter((guest) => guest !== null).length;
  const seatCoords = computeSeatPositions(table.shape, clampedSeats, w, h, seatGap);
  const tableDietary = Array.from(
    new Set(occupants.flatMap((guest) => (guest?.dietary ?? []) as readonly DietaryTag[])),
  );

  const shapeSvg =
    table.shape === 'round'
      ? `<ellipse cx="${cx}" cy="${cy}" rx="${w / 2}" ry="${h / 2}" fill="#ffffff" stroke="#18181b" stroke-width="1.5"/>`
      : `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${table.shape === 'presidential' ? 2 : 4}" fill="#ffffff" stroke="#18181b" stroke-width="1.5"/>`;

  const seatsSvg = seatCoords
    .map((pt, seatIdx) => {
      const guest = occupants[seatIdx] ?? null;
      const sx = Math.round((x + pt.cx) * 100) / 100;
      const sy = Math.round((y + pt.cy) * 100) / 100;
      const fill = guest !== null ? '#fef3c7' : '#ffffff';
      const stroke = guest !== null ? '#18181b' : '#71717a';
      return `<circle cx="${sx}" cy="${sy}" r="${seatRadius}" fill="${fill}" stroke="${stroke}" stroke-width="1"/><text x="${sx}" y="${sy + 2.3}" text-anchor="middle" font-family="monospace" font-size="6.5" fill="#18181b">${seatIdx + 1}</text>`;
    })
    .join('');

  out.push(
    `<g data-element-id="${escapeXml(table.id)}" data-layer="${layer}" transform="rotate(${table.rotation} ${cx} ${cy})">${shapeSvg}${seatsSvg}</g>`,
    `<text x="${cx}" y="${cy - 4}" text-anchor="middle" font-family="monospace" font-size="9" font-weight="bold" fill="#18181b">#${tableNumber} · ${escapeXml(
      table.label,
    )}</text>`,
    `<text x="${cx}" y="${cy + 7}" text-anchor="middle" font-family="monospace" font-size="7.5" fill="#52525b">${escapeXml(
      SVG_SHAPE_LABEL[table.shape],
    )} · ${occupied}/${clampedSeats} pax</text>`,
  );
  if (tableDietary.length > 0) {
    const badges = tableDietary.map((tag) => DIETARY_INFO[tag].badge).join(',');
    out.push(
      `<text x="${cx}" y="${cy + 16}" text-anchor="middle" font-family="monospace" font-size="6.5" font-weight="bold" fill="#92400e">[${escapeXml(
        badges,
      )}]</text>`,
    );
  }
  return out;
}

function buildSvgKitchenMarkup(
  plan: SeatingPlan,
  margin: number,
  svgW: number,
  kitchenTop: number,
  kitchenH: number,
  kitchenRowH: number,
): readonly string[] {
  const dietaryTally = tallyDietary(plan);
  const dietaryByTable = tallyDietaryByTable(plan);
  const dietaryTotal = DIETARY_TAGS.reduce((acc, tag) => acc + dietaryTally[tag], 0);
  const out: string[] = [
    `<rect x="${margin}" y="${kitchenTop}" width="${svgW - margin * 2}" height="${kitchenH}" fill="#ffffff" stroke="#18181b" stroke-width="1.2" rx="4"/>`,
    `<text x="${margin + 12}" y="${kitchenTop + 18}" font-family="monospace" font-size="10.5" font-weight="bold" fill="#18181b">RESUMEN DE COCINA · ${DIETARY_TAGS.length} DIETAS Y ALÉRGENOS (${dietaryTotal} declaradas) · SUPLEMENTO ${DIETARY_SUPPLEMENT_LABEL}</text>`,
    `<line x1="${margin + 10}" y1="${kitchenTop + 26}" x2="${svgW - margin - 10}" y2="${kitchenTop + 26}" stroke="#d4d4d8" stroke-width="0.8"/>`,
    `<text x="${margin + 12}" y="${kitchenTop + 38}" font-family="monospace" font-size="8.5" font-weight="bold" fill="#52525b">Categoría</text>`,
    `<text x="${margin + 210}" y="${kitchenTop + 38}" font-family="monospace" font-size="8.5" font-weight="bold" fill="#52525b">Código</text>`,
    `<text x="${margin + 275}" y="${kitchenTop + 38}" font-family="monospace" font-size="8.5" font-weight="bold" fill="#52525b">Total</text>`,
    `<text x="${margin + 335}" y="${kitchenTop + 38}" font-family="monospace" font-size="8.5" font-weight="bold" fill="#52525b">Suplemento</text>`,
    `<text x="${margin + 425}" y="${kitchenTop + 38}" font-family="monospace" font-size="8.5" font-weight="bold" fill="#52525b">Distribución por mesa</text>`,
  ];

  DIETARY_TAGS.forEach((tag, rowIdx) => {
    const count = dietaryTally[tag];
    const ry = kitchenTop + 54 + rowIdx * kitchenRowH;
    const perTable = plan.tables
      .filter((table) => (dietaryByTable[table.id]?.[tag] ?? 0) > 0)
      .map((table) => `${table.label} (${dietaryByTable[table.id]?.[tag] ?? 0})`);
    const dist =
      count === 0 ? 'Sin incidencia (0)' : perTable.length > 0 ? perTable.join(' · ') : 'Sin mesa asignada';
    out.push(
      `<text x="${margin + 12}" y="${ry}" font-family="monospace" font-size="8.5" font-weight="${
        count > 0 ? 'bold' : 'normal'
      }" fill="#18181b">${escapeXml(DIETARY_INFO[tag].label)}</text>`,
      `<text x="${margin + 210}" y="${ry}" font-family="monospace" font-size="8.5" font-weight="bold" fill="#3f3f46">[${escapeXml(
        DIETARY_INFO[tag].badge,
      )}]</text>`,
      `<text x="${margin + 275}" y="${ry}" font-family="monospace" font-size="8.5" font-weight="${
        count > 0 ? 'bold' : 'normal'
      }" fill="#18181b">${count}</text>`,
      `<text x="${margin + 335}" y="${ry}" font-family="monospace" font-size="8.5" font-weight="bold" fill="#15803d">${DIETARY_SUPPLEMENT_LABEL}</text>`,
      `<text x="${margin + 425}" y="${ry}" font-family="monospace" font-size="8.5" fill="#3f3f46">${escapeXml(
        dist.length > 52 ? `${dist.slice(0, 51)}…` : dist,
      )}</text>`,
    );
  });

  out.push(
    `<text x="${margin + 12}" y="${kitchenTop + kitchenH - 8}" font-family="monospace" font-size="8" fill="#15803d">Política de cocina y banquetes: gestión de las ${DIETARY_TAGS.length} restricciones dietéticas y alérgenos con suplemento ${DIETARY_SUPPLEMENT_LABEL} (incluido).</text>`,
  );
  return out;
}

/**
 * Serializa el plano a un SVG vectorial autónomo listo para sala y cocina.
 *
 * Incluye cabecera XML `<?xml version="1.0" encoding="UTF-8"?>`, rejilla
 * métrica, mobiliario, mesas con sus 2–12 sillas (incluidos impares 5/7/9/11),
 * numeración/tipología/ocupación, listado de comensales por asiento y bloque
 * resumen de las 9 restricciones dietéticas y alérgenos a 0,00 €.
 */
export function buildPlanSvg(plan: SeatingPlan, pxPerM = 46): string {
  const margin = 24;
  const headerH = 56;
  const tableExtents = plan.tables.map((table) => {
    const bounds = rotatedBounds(effectiveMetrics(table), table.rotation);
    return { right: table.x + bounds.width, bottom: table.y + bounds.height };
  });
  const fixtureExtents = plan.fixtures.map((fixture) => {
    const bounds = rotatedBounds(fixtureMetrics(fixture), fixture.rotation);
    return { right: fixture.x + bounds.width, bottom: fixture.y + bounds.height };
  });

  const widthM =
    Math.max(8, ...tableExtents.map((item) => item.right), ...fixtureExtents.map((item) => item.right)) + 2;
  const heightM =
    Math.max(6, ...tableExtents.map((item) => item.bottom), ...fixtureExtents.map((item) => item.bottom)) + 2;
  const mapW = Math.round(widthM * pxPerM);
  const mapH = Math.round(heightM * pxPerM);
  const svgW = Math.max(820, mapW + margin * 2);
  const maxCharsPerLine = Math.max(88, Math.floor((svgW - margin * 2 - 16) / 6.2));

  const seatsCount = totalSeats(plan);
  const seatedCount = plan.guests.filter((guest) => guest.tableId !== null && guest.seatIndex !== null).length;
  const tableRosterLines = buildSvgRosterLines(plan, maxCharsPerLine);

  const rosterTop = headerH + mapH + 28;
  const rosterLineH = 14;
  const rosterH = 26 + tableRosterLines.length * rosterLineH + 14;
  const kitchenTop = rosterTop + rosterH + 16;
  const kitchenRowH = 17;
  const kitchenH = 44 + DIETARY_TAGS.length * kitchenRowH + 24;
  const footerTop = kitchenTop + kitchenH + 18;
  const svgH = footerTop + 20;

  const parts: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}">`,
    `<rect width="100%" height="100%" fill="#ffffff"/>`,
    `<text x="${margin}" y="24" font-family="monospace" font-size="13" font-weight="bold" fill="#18181b">${escapeXml(
      plan.eventName || 'Plano de mesas',
    )} · ${plan.tables.length} mesas · ${seatedCount}/${seatsCount} plazas ocupadas · objetivo ${plan.pax} pax</text>`,
    `<text x="${margin}" y="42" font-family="monospace" font-size="10" fill="#52525b">Productora EAR · Plano vectorial para Sala y Cocina · Escala 1 m = ${pxPerM} px · Dietas y alérgenos (${DIETARY_TAGS.length}): suplemento ${DIETARY_SUPPLEMENT_LABEL}</text>`,
    `<rect x="${margin}" y="${headerH}" width="${mapW}" height="${mapH}" fill="#fafafa" stroke="#d4d4d8" stroke-width="1"/>`,
  ];

  for (let gx = 1; gx < Math.ceil(widthM); gx += 1) {
    const xLine = margin + gx * pxPerM;
    parts.push(
      `<line x1="${xLine}" y1="${headerH}" x2="${xLine}" y2="${headerH + mapH}" stroke="#e4e4e7" stroke-width="0.6"/>`,
    );
  }
  for (let gy = 1; gy < Math.ceil(heightM); gy += 1) {
    const yLine = headerH + gy * pxPerM;
    parts.push(
      `<line x1="${margin}" y1="${yLine}" x2="${margin + mapW}" y2="${yLine}" stroke="#e4e4e7" stroke-width="0.6"/>`,
    );
  }
  const tableNumberById = new Map<string, number>();
  plan.tables.forEach((table, idx) => tableNumberById.set(table.id, idx + 1));

  // Renderizado estricto por capa CAD: floor -> furniture -> decor -> overhead.
  for (const entry of sortRenderablesByLayer(plan)) {
    if (entry.kind === 'fixture') {
      parts.push(...buildSingleFixtureSvgMarkup(entry.element, margin, headerH, pxPerM));
    } else {
      parts.push(
        ...buildSingleTableSvgMarkup(
          plan,
          entry.element,
          tableNumberById.get(entry.id) ?? 1,
          margin,
          headerH,
          pxPerM,
        ),
      );
    }
  }

  parts.push(
    `<rect x="${margin}" y="${rosterTop}" width="${svgW - margin * 2}" height="${rosterH}" fill="#ffffff" stroke="#d4d4d8" stroke-width="1" rx="4"/>`,
    `<text x="${margin + 12}" y="${rosterTop + 18}" font-family="monospace" font-size="10.5" font-weight="bold" fill="#18181b">LISTADO DE MESAS, OCUPACIÓN Y COMENSALES POR ASIENTO (SALA)</text>`,
  );
  tableRosterLines.forEach((entry, lineIndex) => {
    const ly = rosterTop + 34 + lineIndex * rosterLineH;
    parts.push(
      `<text x="${margin + 12}" y="${ly}" font-family="monospace" font-size="8.5" font-weight="${
        entry.bold ? 'bold' : 'normal'
      }" fill="${entry.bold ? '#18181b' : '#3f3f46'}">${escapeXml(entry.text)}</text>`,
    );
  });

  parts.push(...buildSvgKitchenMarkup(plan, margin, svgW, kitchenTop, kitchenH, kitchenRowH));
  parts.push(
    `<text x="${margin}" y="${footerTop}" font-family="monospace" font-size="8.5" fill="#71717a">Productora EAR · Plano organizativo listo para sala y cocina (no cotiza) · Escala 1 m = ${pxPerM} px</text>`,
    '</svg>',
  );
  return parts.join('\n');
}

export default function SeatingHeaderActions({
  plan,
  toolValueEur,
  depositEur,
  downloadBaseName,
}: SeatingHeaderActionsProps) {
  const router = useRouter();
  const [lockState, setLockState] = useState<'idle' | 'blocked'>('idle');

  const downloadSvg = useCallback(() => {
    const blob = new Blob([buildPlanSvg(plan)], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${downloadBaseName}.svg`;
    anchor.click();
    URL.revokeObjectURL(url);
  }, [plan, downloadBaseName]);

  /**
   * Bloqueo: primero se persiste el token canónico en `sessionStorage` (el
   * cotizador puede releerlo), después se navega con el hash. Si el navegador
   * no deja escribir, el hash de la URL sigue siendo válido: no hay estado a
   * medias ni un "bloqueado" que no haya ocurrido.
   */
  const blockAndReserve = useCallback(() => {
    setLockState('blocked');
    try {
      window.sessionStorage.setItem('ear-os:seating-blocked', encodePlan(plan));
    } catch {
      // Modo privado sin almacenamiento: el hash de la URL basta.
    }
    router.push(buildBudgetHrefWithPlan(plan));
  }, [plan, router]);

  return (
    <section className="space-y-3 rounded-[2px] border border-white/15 bg-[#0D0F14] p-5 print:hidden">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={downloadSvg}
          className="inline-flex min-h-[48px] items-center gap-2 rounded-[2px] border border-white/20 px-4 text-sm font-medium text-[#F2F2F2] transition-colors duration-150 ease-out hover:border-[#E5412D] hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#050609] cursor-pointer"
        >
          <FileDown size={15} strokeWidth={1.75} aria-hidden="true" />
          Descargar plano y tarjetas de sitio
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex min-h-[48px] items-center gap-2 rounded-[2px] border border-white/20 px-4 text-sm font-medium text-[#ADADAD] transition-colors duration-150 ease-out hover:border-white/40 hover:text-[#F2F2F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#050609] cursor-pointer"
        >
          <Printer size={15} strokeWidth={1.75} aria-hidden="true" />
          Imprimir hoja A4 de cocina
        </button>

        <button
          type="button"
          onClick={blockAndReserve}
          className="ml-auto inline-flex min-h-[48px] items-center gap-2 rounded-[2px] bg-[#E5412D] px-5 text-sm font-semibold text-white transition-colors duration-150 ease-out hover:bg-[#c93523] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5412D] focus-visible:ring-offset-2 focus-visible:ring-offset-[#050609] cursor-pointer"
        >
          <Lock size={15} strokeWidth={2} aria-hidden="true" />
          {lockState === 'blocked' ? 'Abriendo presupuesto…' : 'Bloquear distribución y reservar fecha'}
        </button>
      </div>

      <p className="max-w-[75ch] text-xs leading-relaxed text-[#C9C4B8]">
        <span className="font-bold text-[#FFEEC8]">
          Herramienta Seating Planner Pro ({toolValueEur} €) incluida de cortesía
        </span>{' '}
        con tu depósito de reserva de <span className="tabular-nums text-[#F4F1EA]">{depositEur} €</span>, 100 %
        deducible del importe del evento. Bloquear la distribución vincula el plano a tu expediente y a la
        fecha.
      </p>
    </section>
  );
}