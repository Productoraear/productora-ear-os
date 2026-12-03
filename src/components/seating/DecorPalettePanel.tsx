'use client';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * DECOR PALETTE PANEL — 7 BIBLIOTECAS VECTORIALES CAD (FIGMA-GRADE)
 * ════════════════════════════════════════════════════════════════════════════
 * 1. Arquitectura (14)
 * 2. Mesas y Banquete (4 presets Ø150/180/200 e Imperial + 5 mobiliarios)
 * 3. Sillería (selector de estilo de silla + 5 piezas vectoriales)
 * 4. Ceremonia y Flores (11)
 * 5. Puntos WOW (8)
 * 6. Iluminación y Sonido (7)
 * 7. Paisajismo y Chill-out (6)
 *
 * Total: 66 FixtureKind + 4 presets de mesa = 70 elementos vectoriales insertables.
 *
 * Estética OLED `#07070a` + `#ecb613` + `border-white/10`. Cero emojis (INV-21).
 * ════════════════════════════════════════════════════════════════════════════
 */

import React, { useState } from 'react';
import {
  Armchair,
  Building2,
  Flower2,
  Layers,
  Lightbulb,
  Plus,
  Sparkles,
  Trees,
  UtensilsCrossed,
} from 'lucide-react';
import {
  CHAIR_STYLES,
  CHAIR_STYLE_LABEL,
  DECOR_PALETTE_CATALOG,
  FIXTURE_SPEC,
  LAYER_LABEL,
  TABLE_PRESETS,
  type CanvasLayer,
  type ChairStyle,
  type DecorCategory,
  type FixtureKind,
  type TablePresetId,
  type TablePresetSpec,
} from '@/lib/seating/seating-plan';
import { FixturePreviewSvg } from './FixtureGlyph';

export interface DecorPalettePanelProps {
  readonly onInsertFixture: (kind: FixtureKind) => void;
  readonly onInsertTablePreset: (presetId: TablePresetId) => void;
  readonly activeChairStyle: ChairStyle;
  readonly onSelectChairStyle: (style: ChairStyle) => void;
}

const LAYER_BADGE_CLASS: Readonly<Record<CanvasLayer, string>> = Object.freeze({
  floor: 'border-[#00E5FF]/30 text-[#00E5FF]',
  structure: 'border-[#a1a1aa]/35 text-[#d4d4d8]',
  furniture: 'border-[#d6c7a9]/35 text-[#d6c7a9]',
  seating: 'border-[#57d99a]/35 text-[#57d99a]',
  decor: 'border-[#f4a1c0]/35 text-[#f4a1c0]',
  overhead: 'border-[#ecb613]/40 text-[#ecb613]',
});

function CategoryIcon({ category }: { readonly category: DecorCategory }) {
  if (category === 'arquitectura') return <Building2 size={14} strokeWidth={1.75} aria-hidden="true" />;
  if (category === 'mesas') return <UtensilsCrossed size={14} strokeWidth={1.75} aria-hidden="true" />;
  if (category === 'silleria') return <Armchair size={14} strokeWidth={1.75} aria-hidden="true" />;
  if (category === 'ceremonia') return <Flower2 size={14} strokeWidth={1.75} aria-hidden="true" />;
  if (category === 'wow') return <Sparkles size={14} strokeWidth={1.75} aria-hidden="true" />;
  if (category === 'iluminacion') return <Lightbulb size={14} strokeWidth={1.75} aria-hidden="true" />;
  return <Trees size={14} strokeWidth={1.75} aria-hidden="true" />;
}

function TablePresetPreviewSvg({ preset }: { readonly preset: TablePresetSpec }) {
  if (preset.shape === 'round') {
    const r = preset.diameterCm === 200 ? 11 : preset.diameterCm === 180 ? 9.5 : 8;
    const seatDots = Array.from({ length: preset.seats }, (_u, idx) => {
      const a = (idx / preset.seats) * Math.PI * 2 - Math.PI / 2;
      return {
        cx: Math.round((24 + Math.cos(a) * (r + 3.2)) * 100) / 100,
        cy: Math.round((18 + Math.sin(a) * (r + 3.2)) * 100) / 100,
      };
    });
    return (
      <svg viewBox="0 0 48 36" className="h-9 w-12" aria-hidden="true">
        <circle cx={24} cy={18} r={r} fill="rgba(236,182,19,0.16)" stroke="#ecb613" strokeWidth={1.3} />
        {seatDots.map((pt, idx) => (
          <circle key={idx} cx={pt.cx} cy={pt.cy} r={1.5} fill="#57d99a" />
        ))}
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 48 36" className="h-9 w-12" aria-hidden="true">
      <rect x={8} y={11} width={32} height={14} rx={2} fill="rgba(236,182,19,0.16)" stroke="#ecb613" strokeWidth={1.3} />
      {[14, 24, 34].map((x) => (
        <g key={x}>
          <circle cx={x} cy={7.5} r={1.6} fill="#57d99a" />
          <circle cx={x} cy={28.5} r={1.6} fill="#57d99a" />
        </g>
      ))}
      <circle cx={4.5} cy={18} r={1.6} fill="#57d99a" />
      <circle cx={43.5} cy={18} r={1.6} fill="#57d99a" />
    </svg>
  );
}

export default function DecorPalettePanel({
  onInsertFixture,
  onInsertTablePreset,
  activeChairStyle,
  onSelectChairStyle,
}: DecorPalettePanelProps) {
  const [activeTab, setActiveTab] = useState<DecorCategory>('arquitectura');

  const activeCategory =
    DECOR_PALETTE_CATALOG.find((category) => category.id === activeTab) ?? DECOR_PALETTE_CATALOG[0]!;

  return (
    <section
      data-testid="decor-palette-panel"
      aria-label="Bibliotecas vectoriales CAD"
      className="rounded-2xl border border-white/10 bg-[#07070a] p-4 shadow-inset-hairline print:hidden"
    >
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <Layers size={14} strokeWidth={1.75} className="text-[#ecb613]" aria-hidden="true" />
          <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#F4F1EA]">
            7 Bibliotecas vectoriales CAD · 6 Capas
          </h2>
        </div>
        <span className="font-mono text-[10px] uppercase tracking-wider text-[#8E8A80]">
          70 elementos vectoriales · 1 clic inserta con cota H (cm) y capa automática
        </span>
      </header>

      <div
        role="tablist"
        aria-label="Bibliotecas del planificador CAD"
        className="mb-3 flex flex-wrap gap-1.5"
      >
        {DECOR_PALETTE_CATALOG.map((category) => {
          const isActive = category.id === activeCategory.id;
          const badgeCount =
            category.id === 'mesas' ? category.items.length + TABLE_PRESETS.length : category.items.length;
          return (
            <button
              key={category.id}
              type="button"
              role="tab"
              id={`decor-tab-${category.id}`}
              aria-selected={isActive}
              aria-controls={`decor-panel-${category.id}`}
              data-testid={`decor-tab-${category.id}`}
              onClick={() => setActiveTab(category.id)}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ecb613] focus-visible:ring-offset-2 focus-visible:ring-offset-[#07070a] ${
                isActive
                  ? 'border-[#ecb613] bg-[#ecb613]/15 text-[#ecb613]'
                  : 'border-white/10 bg-white/[0.02] text-[#C9C4B8] hover:border-white/25 hover:text-[#F4F1EA]'
              }`}
            >
              <CategoryIcon category={category.id} />
              <span>{category.label}</span>
              <span className="ml-0.5 font-mono text-[10px] opacity-70">{badgeCount}</span>
            </button>
          );
        })}
      </div>

      {/* Selector de estilo de sillería en la pestaña Sillería */}
      {activeCategory.id === 'silleria' ? (
        <div className="mb-3 flex flex-wrap items-center gap-1.5 rounded-xl border border-white/10 bg-[#0D0D12] p-2.5">
          <span className="mr-1 font-mono text-[10px] uppercase tracking-wider text-[#8E8A80]">
            Estilo de silla en mesas:
          </span>
          {CHAIR_STYLES.map((style) => (
            <button
              key={style}
              type="button"
              onClick={() => onSelectChairStyle(style)}
              aria-pressed={activeChairStyle === style}
              data-testid={`chair-style-${style}`}
              className={`rounded-lg border px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider transition-colors ${
                activeChairStyle === style
                  ? 'border-[#ecb613] bg-[#ecb613]/15 text-[#ecb613]'
                  : 'border-white/10 text-[#C9C4B8] hover:border-white/30 hover:text-white'
              }`}
            >
              {CHAIR_STYLE_LABEL[style]}
            </button>
          ))}
        </div>
      ) : null}

      <div
        role="tabpanel"
        id={`decor-panel-${activeCategory.id}`}
        aria-labelledby={`decor-tab-${activeCategory.id}`}
        className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6"
      >
        {activeCategory.id === 'mesas'
          ? TABLE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                data-testid={`table-preset-${preset.id}`}
                onClick={() => onInsertTablePreset(preset.id)}
                className="group flex flex-col items-center gap-2 rounded-xl border border-[#ecb613]/25 bg-[#0D0D12] p-3 text-center transition-colors duration-150 hover:border-[#ecb613] hover:bg-[#ecb613]/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ecb613] focus-visible:ring-offset-2 focus-visible:ring-offset-[#07070a]"
              >
                <div className="flex h-11 w-full items-center justify-center rounded-lg border border-white/[0.06] bg-[#07070a] px-2">
                  <TablePresetPreviewSvg preset={preset} />
                </div>
                <div className="w-full space-y-1">
                  <p className="line-clamp-2 text-[11px] font-semibold leading-tight text-[#F4F1EA] group-hover:text-[#ecb613]">
                    {preset.label}
                  </p>
                  <p className="font-mono text-[9px] tabular-nums text-[#8E8A80]">
                    {preset.seats} sillas · H {preset.heightCm} cm
                  </p>
                </div>
                <div className="mt-auto flex w-full items-center justify-between gap-1 border-t border-white/[0.06] pt-1.5">
                  <span className={`rounded border px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-wider ${LAYER_BADGE_CLASS.seating}`}>
                    {LAYER_LABEL.seating}
                  </span>
                  <span className="inline-flex items-center gap-0.5 font-mono text-[9px] uppercase tracking-wider text-[#ecb613]">
                    <Plus size={10} strokeWidth={2.2} aria-hidden="true" /> Mesa
                  </span>
                </div>
              </button>
            ))
          : null}

        {activeCategory.items.map((kind) => {
          const spec = FIXTURE_SPEC[kind];
          return (
            <button
              key={kind}
              type="button"
              data-testid={`decor-item-${kind}`}
              onClick={() => onInsertFixture(kind)}
              className="group flex flex-col items-center gap-2 rounded-xl border border-white/10 bg-[#0D0D12] p-3 text-center transition-colors duration-150 hover:border-[#ecb613]/60 hover:bg-[#ecb613]/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ecb613] focus-visible:ring-offset-2 focus-visible:ring-offset-[#07070a]"
            >
              <div className="flex h-11 w-full items-center justify-center rounded-lg border border-white/[0.06] bg-[#07070a] px-2">
                <FixturePreviewSvg kind={kind} className="h-9 w-12" />
              </div>

              <div className="w-full space-y-1">
                <p className="line-clamp-2 text-[11px] font-semibold leading-tight text-[#F4F1EA] group-hover:text-[#ecb613]">
                  {spec.label}
                </p>
                <div className="flex items-center justify-center gap-1.5 font-mono text-[9px] tabular-nums text-[#8E8A80]">
                  <span>
                    {spec.width}×{spec.height} m · H {spec.heightCm} cm
                  </span>
                </div>
              </div>

              <div className="mt-auto flex w-full items-center justify-between gap-1 border-t border-white/[0.06] pt-1.5">
                <span
                  className={`rounded border px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-wider ${LAYER_BADGE_CLASS[spec.defaultLayer]}`}
                >
                  {LAYER_LABEL[spec.defaultLayer]}
                </span>
                <span className="inline-flex items-center gap-0.5 font-mono text-[9px] uppercase tracking-wider text-[#ecb613]">
                  <Plus size={10} strokeWidth={2.2} aria-hidden="true" /> Añadir
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
