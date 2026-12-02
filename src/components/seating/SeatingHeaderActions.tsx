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
 * `depositEur` llegan formateados desde la ruta, que los lee del SSOT.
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
  rotatedBounds,
  tallyDietary,
  tallyDietaryByTable,
  totalSeats,
  unseatedGuests,
  type DietaryTag,
  type SeatingPlan,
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
  /** Depósito canónico, YA formateado desde la ruta (SSOT). */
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

function buildSvgTableMarkup(
  plan: SeatingPlan,
  margin: number,
  headerH: number,
  pxPerM: number,
): readonly string[] {
  const seatRadius = 6;
  const seatGap = 10;
  const out: string[] = [];

  plan.tables.forEach((table, index) => {
    const metrics = TABLE_METRICS[table.shape];
    const clampedSeats = clampSeats(table.shape, table.seats);
    const w = metrics.width * table.scale * pxPerM;
    const h = metrics.height * table.scale * pxPerM;
    const x = margin + table.x * pxPerM;
    const y = headerH + table.y * pxPerM;
    const cx = x + w / 2;
    const cy = y + h / 2;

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
      `<g transform="rotate(${table.rotation} ${cx} ${cy})">${shapeSvg}${seatsSvg}</g>`,
      `<text x="${cx}" y="${cy - 4}" text-anchor="middle" font-family="monospace" font-size="9" font-weight="bold" fill="#18181b">#${index + 1} · ${escapeXml(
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
  });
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
  for (const fixture of plan.fixtures) {
    const spec = FIXTURE_SPEC[fixture.kind];
    const w = spec.width * fixture.scale * pxPerM;
    const h = spec.height * fixture.scale * pxPerM;
    const x = margin + fixture.x * pxPerM;
    const y = headerH + fixture.y * pxPerM;
    const cx = x + w / 2;
    const cy = y + h / 2;
    parts.push(
      `<g transform="rotate(${fixture.rotation} ${cx} ${cy})"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#f4f4f5" stroke="#52525b" stroke-width="1.2" stroke-dasharray="5 3"/></g>`,
      `<text x="${cx}" y="${cy + 3}" text-anchor="middle" font-family="monospace" font-size="9" fill="#3f3f46">${escapeXml(
        fixture.label,
      )}</text>`,
    );
  }

  parts.push(...buildSvgTableMarkup(plan, margin, headerH, pxPerM));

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
    <section className="space-y-3 rounded-2xl border border-[#ecb613]/30 bg-[#ecb613]/[0.04] p-5 print:hidden">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={downloadSvg}
          className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-white/[0.16] px-4 text-sm font-semibold text-[#F4F1EA] transition-colors duration-150 ease-out hover:border-white/40 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#030305]"
        >
          <FileDown size={15} strokeWidth={1.75} aria-hidden="true" />
          Descargar plano y tarjetas de sitio
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-white/[0.16] px-4 text-sm font-semibold text-[#C9C4B8] transition-colors duration-150 ease-out hover:border-white/40 hover:text-[#F4F1EA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#030305]"
        >
          <Printer size={15} strokeWidth={1.75} aria-hidden="true" />
          Imprimir hoja A4 de cocina
        </button>

        <button
          type="button"
          onClick={blockAndReserve}
          className="ml-auto inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#ecb613] px-5 text-sm font-bold text-[#120D00] transition-colors duration-150 ease-out hover:bg-[#f7cb45] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ecb613] focus-visible:ring-offset-2 focus-visible:ring-offset-[#030305]"
        >
          <Lock size={15} strokeWidth={2} aria-hidden="true" />
          {lockState === 'blocked' ? 'Abriendo presupuesto…' : 'Bloquear distribución y reservar fecha'}
        </button>
      </div>

      <p className="max-w-[75ch] text-xs leading-relaxed text-[#C9C4B8]">
        <span className="font-bold text-[#ecb613]">
          Herramienta Seating Planner Pro ({toolValueEur} €) incluida de cortesía
        </span>{' '}
        con tu depósito de reserva de <span className="tabular-nums text-[#F4F1EA]">{depositEur} €</span>, 100 %
        deducible del importe del evento. Bloquear la distribución vincula el plano a tu expediente y a la
        fecha.
      </p>
    </section>
  );
}