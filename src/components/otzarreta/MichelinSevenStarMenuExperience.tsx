'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Sparkles,
  UtensilsCrossed,
  Wine,
  Flame,
  Fish,
  Heart,
  Clock,
  ShieldCheck,
  CheckCircle2,
  ChevronRight,
  PartyPopper,
  Music,
  Users,
} from 'lucide-react';
import { DEPOSITO_STRIPE_EUR } from '@/lib/constants/ear-os-ssot';
import {
  OTZARRETA_WEDDING_MENUS,
  OTZARRETA_DOSSIER_2026_MENUS,
  OTZARRETA_VEGAN_MENU,
  OTZARRETA_COMMUNION_MENUS,
  OTZARRETA_GROUP_MENUS,
  OTZARRETA_ADDITIONAL_SERVICES,
  OTZARRETA_PHOTOS,
  formatOtzarretaMenuPrice,
} from '@/lib/constants/otzarreta-entity';

export interface MichelinSevenStarMenuExperienceProps {
  readonly blockHref: string;
  readonly contractHref: string;
}

type MenuTab = 'bodas' | 'dossier2026' | 'vegano' | 'comuniones' | 'grupos' | 'servicios';

export function MichelinSevenStarMenuExperience({
  blockHref,
  contractHref,
}: MichelinSevenStarMenuExperienceProps): React.JSX.Element {
  const [activeTab, setActiveTab] = useState<MenuTab>('bodas');
  const [selectedWeddingIndex, setSelectedWeddingIndex] = useState<number>(0);
  const [selectedDossierIndex, setSelectedDossierIndex] = useState<number>(0);

  const activeWeddingMenu = OTZARRETA_WEDDING_MENUS[selectedWeddingIndex] ?? OTZARRETA_WEDDING_MENUS[0];
  const activeDossierMenu = OTZARRETA_DOSSIER_2026_MENUS[selectedDossierIndex] ?? OTZARRETA_DOSSIER_2026_MENUS[0];

  return (
    <section
      id="carta-gastronomica-ezkertza"
      aria-label="Carta Gastronómica de Gala — Restaurante Ezkertza Berria"
      className="mx-auto mt-16 w-full max-w-[1520px] px-4 sm:mt-24 sm:px-6 lg:px-8"
    >
      {/* ── ENCABEZADO DE ALTA GASTRONOMÍA ──────────────────────────── */}
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-3xl space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#ecb613]/30 bg-[#ecb613]/10 px-3 py-1 text-xs font-mono tracking-wider text-[#ecb613]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>GASTRONOMÍA DE CASERÍO VASCO & ALTA BRASA · EDUARDO MARTÍNEZ</span>
          </div>
          <h2 className="font-syne text-2xl font-black leading-tight tracking-display text-[#F4F1EA] sm:text-4xl lg:text-5xl">
            Carta Oficial Restaurante Ezkertza Berria
          </h2>
          <p className="text-sm leading-relaxed text-[#C9C4B8] sm:text-base">
            Parrilla al carbón de encina y sarmiento, pescados salvajes del Cantábrico y mariscada noble.
            Catálogo gastronómico oficial sin costes ocultos: cada menú incluye su bodega, café y protocolo de sala.
          </p>
        </div>

        {/* Cita de dirección gastronómica */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#0A0A0E] p-4 text-xs text-[#8E8A80] lg:max-w-xs">
          <p className="italic text-[#D6D2C7]">
            &ldquo;El marisco se marca en la brasa viva al momento; la txuleta se reposa con sal de salinas y el bogavante se sirve fresco de lonja.&rdquo;
          </p>
          <p className="mt-2 font-mono font-semibold text-[#ecb613]">
            — Eduardo Martínez, Jefe de Cocina
          </p>
        </div>
      </div>

      {/* ── VISOR FOTOGRÁFICO DE ESPACIOS Y BRASA ─────────────────────── */}
      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:gap-6">
        <div className="group relative min-h-[220px] overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0A0A0E] sm:min-h-[280px]">
          <img
            src={OTZARRETA_PHOTOS.brasaPescado}
            alt="Parrilla de carbón de encina y pescado salvaje en Restaurante Ezkertza Berria"
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
            loading="lazy"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#030305] via-[#030305]/40 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
            <span className="rounded-full border border-white/20 bg-black/60 px-2.5 py-1 text-[11px] font-mono text-[#F4F1EA] backdrop-blur-md">
              Pescados Salvajes & Brasa de Encina
            </span>
            <p className="mt-2 text-sm font-semibold text-white">
              Rodaballos, merluzas y rapes a la bilbaína con patata panadera artesana
            </p>
          </div>
        </div>

        <div className="group relative min-h-[220px] overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0A0A0E] sm:min-h-[280px]">
          <img
            src={OTZARRETA_PHOTOS.patioGala}
            alt="Patios y ambientación nocturna en Restaurante Ezkertza Berria"
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
            loading="lazy"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#030305] via-[#030305]/40 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
            <span className="rounded-full border border-white/20 bg-black/60 px-2.5 py-1 text-[11px] font-mono text-[#F4F1EA] backdrop-blur-md">
              Patios & Salón Acristalado
            </span>
            <p className="mt-2 text-sm font-semibold text-white">
              Espacio exclusivo para hasta 350 comensales y carpa de ceremonia civil
            </p>
          </div>
        </div>
      </div>

      {/* ── SELECTOR DE EXPERIENCIAS GASTRONÓMICAS (TABS) ─────────────── */}
      <div className="mt-10 flex flex-wrap gap-2 border-b border-white/[0.08] pb-4">
        {[
          { id: 'bodas', label: 'Bodas de Gala Sancionadas', icon: UtensilsCrossed },
          { id: 'dossier2026', label: 'Dossier Bodas 2026 (7 Menús)', icon: Sparkles },
          { id: 'vegano', label: 'Menú Vegano de Autor', icon: Heart },
          { id: 'comuniones', label: 'Comuniones & Familia', icon: PartyPopper },
          { id: 'grupos', label: 'Grupos & Empresa', icon: Users },
          { id: 'servicios', label: 'Exclusividad & Extras', icon: Flame },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as MenuTab)}
              className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-all sm:text-sm ${
                isActive
                  ? 'border border-[#ecb613] bg-[#ecb613] text-black shadow-lg shadow-[#ecb613]/20'
                  : 'border border-white/[0.08] bg-[#0A0A0E] text-[#C9C4B8] hover:border-white/20 hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ── CONTENIDO: TAB 1 · BODAS DE GALA 2026 (7 MENÚS) ───────────── */}
      {activeTab === 'bodas' && (
        <div className="mt-8 space-y-8">
          {/* Selector de menús de boda */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
            {OTZARRETA_WEDDING_MENUS.map((menu, idx) => {
              const isSelected = selectedWeddingIndex === idx;
              return (
                <button
                  key={menu.name}
                  onClick={() => setSelectedWeddingIndex(idx)}
                  className={`flex flex-col items-start justify-between rounded-xl border p-3 text-left transition-all ${
                    isSelected
                      ? 'border-[#ecb613] bg-[#ecb613]/10 shadow-sm'
                      : 'border-white/[0.08] bg-[#0A0A0E] hover:border-white/20'
                  }`}
                >
                  <span className="line-clamp-1 text-xs font-bold text-[#F4F1EA]">
                    {menu.name.replace('Menú ', '')}
                  </span>
                  <span className="mt-2 font-syne text-sm font-black text-[#ecb613]">
                    {menu.offerPriceEur
                      ? `${menu.offerPriceEur} €`
                      : `${menu.priceEur} €`}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Ficha en detalle del menú de boda seleccionado */}
          <div className="rounded-3xl border border-[#ecb613]/30 bg-[#0A0A0E] p-6 shadow-2xl sm:p-10">
            <div className="flex flex-col justify-between gap-4 border-b border-white/[0.08] pb-6 md:flex-row md:items-center">
              <div>
                <span className="font-mono text-xs text-[#8E8A80]">
                  CARTA DE BODA OFICIAL · RESTAURANTE EZKERTZA BERRIA
                </span>
                <h3 className="mt-1 font-syne text-2xl font-black text-[#F4F1EA] sm:text-3xl">
                  {activeWeddingMenu.name}
                </h3>
                <p className="mt-2 max-w-2xl text-sm text-[#C9C4B8]">
                  {activeWeddingMenu.note}
                </p>
              </div>

              <div className="flex flex-col items-start md:items-end">
                <div className="flex items-baseline gap-2">
                  {activeWeddingMenu.offerPriceEur ? (
                    <>
                      <span className="text-sm text-gray-500 line-through">
                        {formatOtzarretaMenuPrice(activeWeddingMenu.priceEur)}
                      </span>
                      <span className="font-syne text-3xl font-black text-[#ecb613] sm:text-4xl">
                        {formatOtzarretaMenuPrice(activeWeddingMenu.offerPriceEur)}
                      </span>
                    </>
                  ) : (
                    <span className="font-syne text-3xl font-black text-[#ecb613] sm:text-4xl">
                      {formatOtzarretaMenuPrice(activeWeddingMenu.priceEur)}
                    </span>
                  )}
                  <span className="text-xs font-mono text-[#8E8A80]">+ IVA / persona</span>
                </div>

                {activeWeddingMenu.extras.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5 md:justify-end">
                    {activeWeddingMenu.extras.map((extra) => (
                      <span
                        key={extra}
                        className="rounded-full border border-[#ecb613]/40 bg-[#ecb613]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#ecb613]"
                      >
                        {extra}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Desglose de partidas gastronómicas */}
            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {activeWeddingMenu.courses?.map((course) => (
                <div
                  key={course.category}
                  className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-5"
                >
                  <h4 className="flex items-center gap-2 text-xs font-mono font-bold tracking-wider text-[#ecb613] uppercase">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#ecb613]" />
                    {course.category}
                  </h4>
                  <ul className="mt-3 space-y-2 text-xs text-[#D6D2C7] sm:text-sm">
                    {course.items.map((item, itemIdx) => (
                      <li key={itemIdx} className="leading-relaxed">
                        • {item}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            {/* Barra de acción directa del menú */}
            <div className="mt-8 flex flex-col gap-4 rounded-2xl border border-white/[0.08] bg-[#030305] p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-[#F4F1EA]">
                  ¿Quieres personalizar los pases o coordinar alérgenos de este menú?
                </p>
                <p className="text-xs text-[#8E8A80]">
                  La casa ofrece alternativas sin gluten, celíacos y dietas especiales sin sobrecoste.
                </p>
              </div>
              <a
                href={blockHref}
                className="flex items-center justify-center gap-2 rounded-xl bg-[#ecb613] px-6 py-3 text-xs font-extrabold text-black transition-all hover:bg-[#ffe066] sm:text-sm"
              >
                Bloquear este Menú ({DEPOSITO_STRIPE_EUR} € deducibles)
                <ChevronRight className="h-4 w-4" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* ── CONTENIDO: TAB DOSSIER 2026 (7 MENÚS OFICIALES) ───────────── */}
      {activeTab === 'dossier2026' && (
        <div className="mt-8 space-y-8">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
            {OTZARRETA_DOSSIER_2026_MENUS.map((menu, idx) => {
              const isSelected = selectedDossierIndex === idx;
              return (
                <button
                  key={menu.name}
                  onClick={() => setSelectedDossierIndex(idx)}
                  className={`flex flex-col items-start justify-between rounded-xl border p-3 text-left transition-all ${
                    isSelected
                      ? 'border-[#ecb613] bg-[#ecb613]/10 shadow-sm'
                      : 'border-white/[0.08] bg-[#0A0A0E] hover:border-white/20'
                  }`}
                >
                  <span className="line-clamp-1 text-xs font-bold text-[#F4F1EA]">
                    {menu.name.replace('Menú ', '')}
                  </span>
                  <span className="mt-2 font-syne text-sm font-black text-[#ecb613]">
                    {menu.offerPriceEur
                      ? `${menu.offerPriceEur} €`
                      : `${menu.priceEur} €`}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="rounded-3xl border border-[#ecb613]/30 bg-[#0A0A0E] p-6 shadow-2xl sm:p-10">
            <div className="flex flex-col justify-between gap-4 border-b border-white/[0.08] pb-6 md:flex-row md:items-center">
              <div>
                <span className="font-mono text-xs text-[#8E8A80]">
                  DOSSIER OFICIAL 2026 · RESTAURANTE EZKERTZA BERRIA
                </span>
                <h3 className="mt-1 font-syne text-2xl font-black text-[#F4F1EA] sm:text-3xl">
                  {activeDossierMenu.name}
                </h3>
                <p className="mt-2 max-w-2xl text-sm text-[#C9C4B8]">
                  {activeDossierMenu.note}
                </p>
              </div>

              <div className="flex flex-col items-start md:items-end">
                <div className="flex items-baseline gap-2">
                  {activeDossierMenu.offerPriceEur ? (
                    <>
                      <span className="text-sm text-gray-500 line-through">
                        {formatOtzarretaMenuPrice(activeDossierMenu.priceEur)}
                      </span>
                      <span className="font-syne text-3xl font-black text-[#ecb613] sm:text-4xl">
                        {formatOtzarretaMenuPrice(activeDossierMenu.offerPriceEur)}
                      </span>
                    </>
                  ) : (
                    <span className="font-syne text-3xl font-black text-[#ecb613] sm:text-4xl">
                      {formatOtzarretaMenuPrice(activeDossierMenu.priceEur)}
                    </span>
                  )}
                  <span className="text-xs font-mono text-[#8E8A80]">+ IVA / persona</span>
                </div>

                {activeDossierMenu.extras.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5 md:justify-end">
                    {activeDossierMenu.extras.map((extra) => (
                      <span
                        key={extra}
                        className="rounded-full border border-[#ecb613]/40 bg-[#ecb613]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#ecb613]"
                      >
                        {extra}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {activeDossierMenu.courses?.map((course) => (
                <div
                  key={course.category}
                  className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-5"
                >
                  <h4 className="flex items-center gap-2 text-xs font-mono font-bold tracking-wider text-[#ecb613] uppercase">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#ecb613]" />
                    {course.category}
                  </h4>
                  <ul className="mt-3 space-y-2 text-xs text-[#D6D2C7] sm:text-sm">
                    {course.items.map((item, itemIdx) => (
                      <li key={itemIdx} className="leading-relaxed">
                        • {item}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            <div className="mt-8 flex flex-col gap-4 rounded-2xl border border-white/[0.08] bg-[#030305] p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-[#F4F1EA]">
                  ¿Deseas degustar los platos del dossier en tu visita técnica?
                </p>
                <p className="text-xs text-[#8E8A80]">
                  La prueba de menú se realiza en los salones de Santo Domingo Hiribidea, 13 (Derio).
                </p>
              </div>
              <a
                href={blockHref}
                className="flex items-center justify-center gap-2 rounded-xl bg-[#ecb613] px-6 py-3 text-xs font-extrabold text-black transition-all hover:bg-[#ffe066] sm:text-sm"
              >
                Bloquear este Menú ({DEPOSITO_STRIPE_EUR} € deducibles)
                <ChevronRight className="h-4 w-4" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* ── CONTENIDO: TAB 2 · MENÚ VEGANO DE AUTOR ────────────────────── */}
      {activeTab === 'vegano' && (
        <div className="mt-8 rounded-3xl border border-emerald-500/30 bg-[#0A0A0E] p-6 sm:p-10">
          <div className="flex flex-col justify-between gap-4 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-center">
            <div>
              <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 font-mono text-xs text-emerald-400">
                100 % VEGETAL · PRODUCTO DE CASERÍO
              </span>
              <h3 className="mt-2 font-syne text-2xl font-black text-[#F4F1EA] sm:text-3xl">
                {OTZARRETA_VEGAN_MENU.name}
              </h3>
              <p className="mt-1 text-sm text-[#C9C4B8]">
                {OTZARRETA_VEGAN_MENU.subtitle}
              </p>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-syne text-3xl font-black text-emerald-400 sm:text-4xl">
                {OTZARRETA_VEGAN_MENU.priceEur} €
              </span>
              <span className="text-xs font-mono text-[#8E8A80]">+ IVA / persona</span>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {OTZARRETA_VEGAN_MENU.courses.map((course, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4 text-xs text-[#D6D2C7] sm:text-sm"
              >
                <span className="font-mono text-[10px] font-bold text-emerald-400">
                  PASE 0{idx + 1}
                </span>
                <p className="mt-1 font-medium">{course}</p>
              </div>
            ))}
          </div>

          <div className="mt-8 flex justify-end">
            <a
              href={blockHref}
              className="flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-xs font-extrabold text-black transition-all hover:bg-emerald-400 sm:text-sm"
            >
              Consultar o incluir menú vegano
              <ChevronRight className="h-4 w-4" />
            </a>
          </div>
        </div>
      )}

      {/* ── CONTENIDO: TAB 3 · COMUNIONES & FAMILIA ───────────────────── */}
      {activeTab === 'comuniones' && (
        <div className="mt-8 space-y-6">
          <div className="rounded-2xl border border-white/[0.08] bg-[#0A0A0E] p-4 text-xs text-[#C9C4B8]">
            <p>
              Tarifas oficiales para temporadas <strong>2025/2026 y 2027</strong>.
              Uso del comedor hasta las 19:00 h. Opción de animación, hinchables, magia y discoteca hasta las 22:00 h.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {OTZARRETA_COMMUNION_MENUS.map((menu) => (
              <div
                key={menu.name}
                className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#0A0A0E] p-6 transition-all hover:border-[#ecb613]/40"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-syne text-lg font-bold text-[#F4F1EA]">
                      {menu.name}
                    </h4>
                    <div className="text-right">
                      <span className="font-syne text-xl font-black text-[#ecb613]">
                        {menu.price2026Eur} €
                      </span>
                      <p className="text-[10px] font-mono text-[#8E8A80]">
                        (2027: {menu.price2027Eur} €)
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-[#C9C4B8]">
                    {menu.summary}
                  </p>
                </div>

                <div className="mt-6 border-t border-white/[0.08] pt-4">
                  <a
                    href={blockHref}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#ecb613]/30 bg-[#ecb613]/10 py-2.5 text-xs font-bold text-[#ecb613] transition-all hover:bg-[#ecb613] hover:text-black"
                  >
                    Reservar Comunión
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── CONTENIDO: TAB 4 · GRUPOS & EMPRESA ───────────────────────── */}
      {activeTab === 'grupos' && (
        <div className="mt-8 space-y-6">
          <div className="rounded-2xl border border-white/[0.08] bg-[#0A0A0E] p-4 text-xs text-[#C9C4B8]">
            <p>
              Menús para grupos de <strong>mínimo 8 personas y máximo 50 comensales</strong>.
              Servidos al centro de mesa con opción de platos nobles individuales, bodega crianza/reserva y postres artesanos.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {OTZARRETA_GROUP_MENUS.map((menu) => (
              <div
                key={menu.name}
                className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#0A0A0E] p-6 transition-all hover:border-[#ecb613]/40"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-syne text-lg font-bold text-[#F4F1EA]">
                      {menu.name}
                    </h4>
                    <span className="font-syne text-xl font-black text-[#ecb613]">
                      {menu.priceEur} €
                    </span>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-[#C9C4B8]">
                    {menu.summary}
                  </p>
                </div>

                <div className="mt-6 border-t border-white/[0.08] pt-4">
                  <a
                    href={blockHref}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/[0.04] py-2.5 text-xs font-bold text-white transition-all hover:bg-white/10"
                  >
                    Cotizar Banquete de Grupo
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── CONTENIDO: TAB 5 · EXCLUSIVIDAD & SERVICIOS ───────────────── */}
      {activeTab === 'servicios' && (
        <div className="mt-8 space-y-8">
          {/* Opción de Exclusividad Premium */}
          <div className="rounded-3xl border border-[#ecb613] bg-gradient-to-r from-[#1a1608] to-[#0A0A0E] p-6 sm:p-10">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <span className="rounded-full border border-[#ecb613]/50 bg-[#ecb613]/20 px-3 py-1 font-mono text-xs text-[#ecb613]">
                  FÓRMULA EXCLUSIVA RESTAURANTE EZKERTZA BERRIA
                </span>
                <h3 className="mt-2 font-syne text-2xl font-black text-white sm:text-3xl">
                  {OTZARRETA_ADDITIONAL_SERVICES.exclusivityPremium.title}
                </h3>
                <p className="mt-2 max-w-2xl text-xs text-[#C9C4B8] sm:text-sm">
                  {OTZARRETA_ADDITIONAL_SERVICES.exclusivityPremium.description}
                </p>
              </div>
              <div className="flex flex-col items-start sm:items-end">
                <span className="font-syne text-3xl font-black text-[#ecb613] sm:text-4xl">
                  {OTZARRETA_ADDITIONAL_SERVICES.exclusivityPremium.priceEur} €
                </span>
                <span className="text-xs font-mono text-[#8E8A80]">Todo incluido (3 h base)</span>
              </div>
            </div>
          </div>

          {/* Grilla de servicios complementarios */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {OTZARRETA_ADDITIONAL_SERVICES.ceremoniaYProduccion.map((item, idx) => (
              <div
                key={idx}
                className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#0A0A0E] p-5"
              >
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#ecb613]" />
                  <p className="text-xs font-semibold text-[#F4F1EA] sm:text-sm">
                    {item.service}
                  </p>
                </div>
                <div className="mt-4 border-t border-white/[0.06] pt-3 text-right">
                  <span className="font-mono text-xs font-bold text-[#ecb613]">
                    {'fromPriceEur' in item
                      ? `Desde ${item.fromPriceEur} €`
                      : item.prices}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── SELLO CONSTITUCIONAL Y FIANZA ─────────────────────────────── */}
      <div className="mt-12 flex flex-col gap-4 rounded-3xl border border-[#ecb613]/30 bg-[#ecb613]/[0.03] p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <div className="max-w-xl">
          <div className="flex items-center gap-2 text-xs font-mono text-[#ecb613]">
            <ShieldCheck className="h-4 w-4" />
            <span>BLINDAJE DE FECHA & DEVOLUCIÓN DE FIANZA</span>
          </div>
          <p className="mt-1 text-sm font-bold text-[#F4F1EA]">
            Fianza deducible de {DEPOSITO_STRIPE_EUR} € con contrato formal
          </p>
          <p className="mt-1 text-xs text-[#8E8A80]">
            El depósito sella tu fecha en la agenda de Eduardo Martínez (Restaurante Ezkertza Berria) y se descuenta al 100% de la factura final del banquete.{' '}
            <Link
              href={contractHref}
              className="text-[#ecb613] underline hover:brightness-125"
            >
              Consultar términos del split 80/10/10
            </Link>
          </p>
        </div>

        <a
          href={blockHref}
          className="flex min-h-[48px] items-center justify-center rounded-xl bg-[#ecb613] px-8 py-3 text-sm font-extrabold text-black transition-all hover:bg-[#ffe066]"
        >
          Bloquear Fecha con {DEPOSITO_STRIPE_EUR} € Deducibles
        </a>
      </div>
    </section>
  );
}
