'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Sparkles,
  UtensilsCrossed,
  Wine,
  Flame,
  Heart,
  Clock,
  ShieldCheck,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  PartyPopper,
  Users,
  BookOpen,
  Star,
  HelpCircle,
  MapPin,
  Phone,
  Calendar,
} from 'lucide-react';
import { CENTRALITA_EAR_OS, DEPOSITO_STRIPE_EUR } from '@/lib/constants/ear-os-ssot';
import { supplierLineMask } from '@/lib/providers/sovereign-lead-gate';
import { dispatchCallCenterIntake } from '@/lib/telemetry/call-center-intake-client';
import {
  OTZARRETA_ENTITY,
  OTZARRETA_WEDDING_MENUS,
  OTZARRETA_DOSSIER_2026_MENUS,
  OTZARRETA_VEGAN_MENU,
  OTZARRETA_COMMUNION_MENUS,
  OTZARRETA_GROUP_MENUS,
  OTZARRETA_ADDITIONAL_SERVICES,
  OTZARRETA_PHOTOS,
  EZKERTZA_A_LA_CARTA_SECTIONS,
  EZKERTZA_WINE_CELLAR,
  EZKERTZA_DAILY_AND_SPECIAL_MENUS,
  EZKERTZA_VIRTUAL_CARTA_PAGES,
  EZKERTZA_COMMUNION_EXTRAS_AND_RULES,
  EZKERTZA_OPENING_HOURS,
  EZKERTZA_INSTALLATIONS,
  EZKERTZA_FAQS,
  EZKERTZA_REVIEWS,
  formatOtzarretaMenuPrice,
} from '@/lib/constants/otzarreta-entity';

export interface MichelinSevenStarMenuExperienceProps {
  readonly blockHref: string;
  readonly contractHref: string;
}

type MenuTab =
  | 'bodas'
  | 'dossier2026'
  | 'carta'
  | 'cartavirtual'
  | 'diarios'
  | 'bodega'
  | 'comuniones'
  | 'grupos'
  | 'vegano'
  | 'servicios';

export function MichelinSevenStarMenuExperience({
  blockHref,
  contractHref,
}: MichelinSevenStarMenuExperienceProps): React.JSX.Element {
  const [activeTab, setActiveTab] = useState<MenuTab>('dossier2026');
  const [selectedWeddingIndex, setSelectedWeddingIndex] = useState<number>(0);
  const [selectedDossierIndex, setSelectedDossierIndex] = useState<number>(0);
  const [virtualCartaIndex, setVirtualCartaIndex] = useState<number>(0);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'bodas' | 'general' | 'familias'>('all');

  const filteredReviews = reviewFilter === 'all'
    ? EZKERTZA_REVIEWS
    : EZKERTZA_REVIEWS.filter((r) => r.category === reviewFilter);

  const trackBlockIntent = (intent: string) => {
    dispatchCallCenterIntake({
      channel: 'whatsapp',
      intent,
      surface: 'inline',
      origin: '/ezkertza-berria',
    });
  };

  const activeWeddingMenu =
    OTZARRETA_WEDDING_MENUS[selectedWeddingIndex] ?? OTZARRETA_WEDDING_MENUS[0];
  const activeDossierMenu =
    OTZARRETA_DOSSIER_2026_MENUS[selectedDossierIndex] ?? OTZARRETA_DOSSIER_2026_MENUS[0];
  const activeVirtualPage =
    EZKERTZA_VIRTUAL_CARTA_PAGES[virtualCartaIndex] ?? EZKERTZA_VIRTUAL_CARTA_PAGES[0];

  const totalVirtualPages = EZKERTZA_VIRTUAL_CARTA_PAGES.length;

  return (
    <section
      id="carta-gastronomica-ezkertza"
      aria-label="Experiencia Integral y Carta Oficial — Restaurante Ezkertza Berria (Derio)"
      className="mx-auto mt-12 w-full max-w-[1520px] px-4 sm:mt-16 sm:px-6 lg:px-8"
    >
      {/* ── ACTO II · EL SABOR DE CASA & PATRIMONIO DEL CASERÍO (1902) ──────── */}
      <div className="mb-14 rounded-3xl border border-white/[0.08] bg-[#0A0A0E] p-6 sm:p-10">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
          <div className="space-y-4 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#ecb613]/30 bg-[#ecb613]/10 px-3 py-1 text-xs font-mono tracking-wider text-[#ecb613]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>ACTO II · PATRIMONIO Y RAÍZ DEL CASERÍO (1902) · DERIO (BIZKAIA)</span>
            </div>
            <h2 className="font-syne text-2xl font-black leading-tight text-[#F4F1EA] sm:text-4xl">
              Bienvenidos a Restaurante Ezkertza Berria
            </h2>
            <p className="text-sm leading-relaxed text-[#C9C4B8] sm:text-base">
              Ezkertza Berria es un caserío del siglo XX en perfecta armonía entre lo tradicional y
              lo vanguardista en <strong>{OTZARRETA_ENTITY.fullAddress}</strong> (a 8 minutos de
              Bilbao y a 5 minutos del Aeropuerto), donde mimamos cada detalle para satisfacer los
              paladares más exquisitos utilizando siempre materias primas de máxima calidad de
              nuestros productores locales.
            </p>
            <p className="text-xs leading-relaxed text-[#9C978C] sm:text-sm">
              Somos un equipo de profesionales con más de 20 años de experiencia en el sector de la
              restauración vasca. Te esperamos sea cual sea tu celebración en Derio: bodas,
              comuniones, bautizos, cumpleaños, comidas de empresa, congresos, menús degustación,
              ejecutivos o de fin de semana.
            </p>

            {/* Métricas oficiales de ezkertzaberria.com */}
            <div className="grid grid-cols-2 gap-3 pt-2 sm:grid-cols-4">
              {[
                { label: 'Producto Fresco', pct: '95%' },
                { label: 'Elaboración Tradicional', pct: '90%' },
                { label: 'Investigación & Corte', pct: '95%' },
                { label: 'Satisfacción Clientes', pct: '99%' },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl border border-white/[0.08] bg-[#030305] p-3 text-center"
                >
                  <span className="font-syne text-xl font-black text-[#ecb613]">{stat.pct}</span>
                  <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-[#C9C4B8]">
                    {stat.label}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:col-span-5">
            <div className="relative h-48 overflow-hidden rounded-2xl border border-white/[0.08] sm:h-56">
              <img
                src={OTZARRETA_PHOTOS.facade}
                alt="Fachada principal del Caserío Restaurante Ezkertza Berria en Derio"
                className="h-full w-full object-cover"
                loading="lazy"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-3">
                <span className="font-mono text-[10px] text-[#ecb613]">SEDE ÚNICA · DERIO</span>
                <p className="text-xs font-semibold text-white">Caserío Ezkertza Berria</p>
              </div>
            </div>
            <div className="relative h-48 overflow-hidden rounded-2xl border border-white/[0.08] sm:h-56">
              <img
                src={OTZARRETA_PHOTOS.caserioAntiguo}
                alt="Fotografía histórica del caserío en Derio desde 1902"
                className="h-full w-full object-cover"
                loading="lazy"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-3">
                <span className="font-mono text-[10px] text-[#ecb613]">RAÍZ HISTÓRICA · 1902</span>
                <p className="text-xs font-semibold text-white">4 Generaciones de Asador</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── ACTO III · GASTRONOMÍA DE CASERÍO VASCO & ALTA BRASA ──────────────── */}
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-3xl space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#ecb613]/30 bg-[#ecb613]/10 px-3 py-1 text-xs font-mono tracking-wider text-[#ecb613]">
            <UtensilsCrossed className="h-3.5 w-3.5" />
            <span>ACTO III · EL FUEGO, LA PARRILLA & LA MATERIA PRIMA · EDUARDO MARTÍNEZ</span>
          </div>
          <h2 className="font-syne text-2xl font-black leading-tight tracking-display text-[#F4F1EA] sm:text-4xl lg:text-5xl">
            Alta Brasa y Selección de Pescados & Carnes
          </h2>
          <p className="text-sm leading-relaxed text-[#C9C4B8] sm:text-base">
            Pescados salvajes del Cantábrico a la brasa de carbón de encina y sarmiento, y carnes de
            nuestra tierra con 45 días de maduración. Cero catering recalentado: directo del fuego al
            comensal en Derio.
          </p>
        </div>

        {/* Cita y firma de Eduardo Martínez */}
        <div className="flex items-center gap-4 rounded-2xl border border-white/[0.08] bg-[#0A0A0E] p-4 text-xs text-[#8E8A80] lg:max-w-md">
          <img
            src={OTZARRETA_PHOTOS.logo}
            alt="Logo Oficial Restaurante Ezkertza Berria"
            className="h-14 w-20 shrink-0 rounded-lg border border-white/10 bg-white object-contain p-1"
            loading="lazy"
          />
          <div>
            <p className="italic text-[#D6D2C7]">
              &ldquo;Es para nosotros un placer ofrecer lo mejor de nuestra tierra y nuestros mares
              en cada celebración en Derio.&rdquo;
            </p>
            <p className="mt-1.5 font-mono font-semibold text-[#ecb613]">
              — Eduardo Martínez · Conserjería 24h: {CENTRALITA_EAR_OS}
            </p>
          </div>
        </div>
      </div>

      {/* ── VISOR FOTOGRÁFICO DE BRASA, PESCADOS Y SALONES ──────────────── */}
      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            img: OTZARRETA_PHOTOS.brasaPescado,
            tag: 'Pescados Salvajes a la Brasa',
            title: 'Rodaballo salvaje, lubina, rape y merluza del Cantábrico',
          },
          {
            img: OTZARRETA_PHOTOS.carneBrasa,
            tag: 'Carnes de Nuestra Tierra',
            title: 'Chuletón maduración 45 días, ganado mayor gallego y cordero lechal',
          },
          {
            img: OTZARRETA_PHOTOS.patioGala,
            tag: 'Patio & Terraza Chill Out',
            title: 'Jardines privados para cóctel, ceremonia civil y aperitivos',
          },
          {
            img: OTZARRETA_PHOTOS.comedorGala,
            tag: 'Comedores de Gala en Derio',
            title: 'Salones climatizados hasta 200 pax interior y 350 pax en complejo',
          },
        ].map((card) => (
          <div
            key={card.tag}
            className="group relative min-h-[210px] overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0A0A0E]"
          >
            <img
              src={card.img}
              alt={card.title}
              className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
              loading="lazy"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#030305] via-[#030305]/45 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-4">
              <span className="rounded-full border border-white/20 bg-black/70 px-2.5 py-0.5 text-[10px] font-mono text-[#ecb613] backdrop-blur-md">
                {card.tag}
              </span>
              <p className="mt-1.5 text-xs font-semibold text-white sm:text-sm">{card.title}</p>
            </div>
          </div>
        ))}
      </div>

      {/* ── ACTO IV · EL BANQUETE DE GALA & LA CARTA EN CRISTAL LÍQUIDO ─── */}
      <div className="mt-14 space-y-3">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#ecb613]/30 bg-[#ecb613]/10 px-3 py-1 text-xs font-mono tracking-wider text-[#ecb613]">
          <BookOpen className="h-3.5 w-3.5" />
          <span>ACTO IV · EL BANQUETE DE GALA & LA CARTA EN CRISTAL LÍQUIDO</span>
        </div>
        <h2 className="font-syne text-2xl font-black leading-tight tracking-display text-[#F4F1EA] sm:text-4xl">
          Carta Oficial y Dossiers de Celebración en Derio
        </h2>
        <p className="max-w-3xl text-sm leading-relaxed text-[#C9C4B8]">
          Explora los 7 menús oficiales de bodas 2026, la carta de gala 2027, nuestra carta tradicional al completo,
          las cartas virtuales en visor flipbook táctil, comuniones, menús degustación y exclusividad hasta el amanecer.
        </p>
      </div>

      {/* ── SELECTOR DE EXPERIENCIAS GASTRONÓMICAS (10 TABS COMPLETAS) ─── */}
      <div className="mt-8 flex flex-wrap gap-2 border-b border-white/[0.08] pb-4">
        {(
          [
            { id: 'dossier2026', label: 'Dossier Bodas 2026 (7 Menús)', icon: Sparkles },
            { id: 'bodas', label: 'Carta Gala 2027 (145–185 €)', icon: UtensilsCrossed },
            { id: 'carta', label: 'Nuestra Carta Completa', icon: Flame },
            { id: 'cartavirtual', label: 'Carta Virtual (12 Págs)', icon: BookOpen },
            { id: 'diarios', label: 'Degustación · Ejecutivo · Finde', icon: Star },
            { id: 'bodega', label: 'Bodega & Champagnes', icon: Wine },
            { id: 'comuniones', label: 'Comuniones 2025–2027', icon: PartyPopper },
            { id: 'grupos', label: 'Menús de Grupos (1 al 6)', icon: Users },
            { id: 'vegano', label: 'Menú Vegano (8 Pases)', icon: Heart },
            { id: 'servicios', label: 'Exclusividad 6:00 AM & Extras', icon: Clock },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition-all ${
                isActive
                  ? 'border border-[#ecb613] bg-[#ecb613] text-black shadow-lg shadow-[#ecb613]/20'
                  : 'border border-white/[0.08] bg-[#0A0A0E] text-[#C9C4B8] hover:border-white/20 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ── TAB: CARTA GALA SANCIONADA 2027 (4 MENÚS) ─────────────────── */}
      {activeTab === 'bodas' && (
        <div className="mt-8 space-y-8">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {OTZARRETA_WEDDING_MENUS.map((menu, idx) => {
              const isSelected = selectedWeddingIndex === idx;
              return (
                <button
                  key={menu.name}
                  type="button"
                  onClick={() => setSelectedWeddingIndex(idx)}
                  className={`flex flex-col items-start justify-between rounded-xl border p-4 text-left transition-all ${
                    isSelected
                      ? 'border-[#ecb613] bg-[#ecb613]/10 shadow-sm'
                      : 'border-white/[0.08] bg-[#0A0A0E] hover:border-white/20'
                  }`}
                >
                  <span className="text-xs font-bold text-[#F4F1EA]">{menu.name}</span>
                  <span className="mt-2 font-syne text-lg font-black text-[#ecb613]">
                    {menu.priceEur} € + IVA
                  </span>
                </button>
              );
            })}
          </div>

          <div className="rounded-3xl border border-[#ecb613]/30 bg-[#0A0A0E] p-6 shadow-2xl sm:p-10">
            <div className="flex flex-col justify-between gap-4 border-b border-white/[0.08] pb-6 md:flex-row md:items-center">
              <div>
                <span className="font-mono text-xs text-[#8E8A80]">
                  CARTA DE GALA SANCIONADA · RESTAURANTE EZKERTZA BERRIA (DERIO)
                </span>
                <h3 className="mt-1 font-syne text-2xl font-black text-[#F4F1EA] sm:text-3xl">
                  {activeWeddingMenu.name}
                </h3>
                <p className="mt-2 max-w-2xl text-sm text-[#C9C4B8]">{activeWeddingMenu.note}</p>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="font-syne text-3xl font-black text-[#ecb613] sm:text-4xl">
                  {formatOtzarretaMenuPrice(activeWeddingMenu.priceEur)}
                </span>
                <span className="font-mono text-xs text-[#8E8A80]">+ IVA / persona</span>
              </div>
            </div>
            <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-[#9C978C]">
                Incluye exclusividad de salón, prueba de menú y acceso al Seating Planner digital en
                Santo Domingo Hiribidea, 13 (Derio).
              </p>
              <a
                href={blockHref}
                onClick={() => trackBlockIntent('ezkertza_berria_bloquear_menu_gala')}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#ecb613] px-6 py-3 text-xs font-extrabold text-black transition-all hover:bg-[#ffe066] sm:text-sm"
              >
                Bloquear Fecha ({DEPOSITO_STRIPE_EUR} € deducibles)
                <ChevronRight className="h-4 w-4" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB: DOSSIER OFICIAL BODAS 2026 (7 MENÚS COMPLETOS) ────────── */}
      {activeTab === 'dossier2026' && (
        <div className="mt-8 space-y-8">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
            {OTZARRETA_DOSSIER_2026_MENUS.map((menu, idx) => {
              const isSelected = selectedDossierIndex === idx;
              return (
                <button
                  key={menu.name}
                  type="button"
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
                    {menu.offerPriceEur ? `${menu.offerPriceEur} €` : `${menu.priceEur} €`}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="rounded-3xl border border-[#ecb613]/30 bg-[#0A0A0E] p-6 shadow-2xl sm:p-10">
            <div className="flex flex-col justify-between gap-4 border-b border-white/[0.08] pb-6 md:flex-row md:items-center">
              <div>
                <span className="font-mono text-xs text-[#8E8A80]">
                  DOSSIER OFICIAL DE BODAS 2026 · EDUARDO MARTÍNEZ (DERIO)
                </span>
                <h3 className="mt-1 font-syne text-2xl font-black text-[#F4F1EA] sm:text-3xl">
                  {activeDossierMenu.name}
                </h3>
                <p className="mt-2 max-w-2xl text-sm text-[#C9C4B8]">{activeDossierMenu.note}</p>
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
                  <span className="font-mono text-xs text-[#8E8A80]">+ IVA / persona</span>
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
                  <h4 className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-[#ecb613]">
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
                  ¿Deseas degustar los platos del dossier en tu visita técnica en Derio?
                </p>
                <p className="text-xs text-[#8E8A80]">
                  La prueba de menú se realiza en los salones de Santo Domingo Hiribidea, 13
                  (Derio).
                </p>
              </div>
              <a
                href={blockHref}
                onClick={() => trackBlockIntent('ezkertza_berria_bloquear_dossier')}
                className="flex items-center justify-center gap-2 rounded-xl bg-[#ecb613] px-6 py-3 text-xs font-extrabold text-black transition-all hover:bg-[#ffe066] sm:text-sm"
              >
                Bloquear este Menú ({DEPOSITO_STRIPE_EUR} € deducibles)
                <ChevronRight className="h-4 w-4" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB: NUESTRA CARTA COMPLETA (TODOS LOS PLATOS BIT A BIT) ───── */}
      {activeTab === 'carta' && (
        <div className="mt-8 space-y-6">
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#0A0A0E] p-4 sm:flex-row sm:items-center">
            <p className="text-xs text-[#C9C4B8] sm:text-sm">
              <strong>Nuestra Carta Oficial (Derio):</strong> todos los platos elaborados de manera
              artesana con producto fresco de proximidad y pescados tratados según RDI 1420/2006.{' '}
              <span className="text-[#ecb613]">Precios con IVA incluido.</span>
            </p>
            <button
              type="button"
              onClick={() => setActiveTab('cartavirtual')}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-[#ecb613]/40 bg-[#ecb613]/15 px-4 py-2 text-xs font-bold text-[#ecb613] hover:bg-[#ecb613] hover:text-black"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Abrir Carta Virtual Original
            </button>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {EZKERTZA_A_LA_CARTA_SECTIONS.map((section) => (
              <div
                key={section.category}
                className="rounded-3xl border border-white/[0.08] bg-[#0A0A0E] p-6"
              >
                <h3 className="border-b border-[#ecb613]/30 pb-3 font-syne text-lg font-black uppercase tracking-wide text-[#ecb613]">
                  {section.category}
                </h3>
                <ul className="mt-4 divide-y divide-white/[0.06]">
                  {section.items.map((item) => (
                    <li
                      key={item.name}
                      className="flex items-baseline justify-between gap-4 py-2.5 text-xs sm:text-sm"
                    >
                      <span className="font-medium text-[#F4F1EA]">{item.name}</span>
                      <span className="shrink-0 font-mono font-bold text-[#ecb613]">
                        {item.priceLabel}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── TAB: CARTA VIRTUAL INTERACTIVA (FLIPBOOK DE 12 PÁGINAS) ────── */}
      {activeTab === 'cartavirtual' && (
        <div className="mt-8 rounded-3xl border border-white/[0.08] bg-[#0A0A0E] p-6 sm:p-10">
          <div className="flex flex-col justify-between gap-4 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-center">
            <div>
              <span className="font-mono text-xs uppercase tracking-widest text-[#ecb613]">
                CARTA VIRTUAL INTERACTIVA · PÁGINA {activeVirtualPage.page} DE {totalVirtualPages}
              </span>
              <h3 className="mt-1 font-syne text-xl font-black text-[#F4F1EA] sm:text-2xl">
                {activeVirtualPage.title}
              </h3>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  setVirtualCartaIndex(
                    (prev) => (prev - 1 + totalVirtualPages) % totalVirtualPages,
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#030305] px-4 py-2.5 text-xs font-bold text-white hover:border-[#ecb613] hover:text-[#ecb613]"
              >
                <ChevronLeft className="h-4 w-4" />
                Anterior
              </button>
              <button
                type="button"
                onClick={() => setVirtualCartaIndex((prev) => (prev + 1) % totalVirtualPages)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#ecb613] px-4 py-2.5 text-xs font-extrabold text-black hover:bg-[#ffe066]"
              >
                Siguiente
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-1.5">
            {EZKERTZA_VIRTUAL_CARTA_PAGES.map((pg, idx) => (
              <button
                key={pg.page}
                type="button"
                onClick={() => setVirtualCartaIndex(idx)}
                className={`rounded-lg px-2.5 py-1 font-mono text-[11px] transition-colors ${
                  virtualCartaIndex === idx
                    ? 'bg-[#ecb613] font-bold text-black'
                    : 'border border-white/10 bg-[#030305] text-[#C9C4B8] hover:text-white'
                }`}
              >
                Pág. {pg.page}
              </button>
            ))}
          </div>

          <div className="mt-6 flex justify-center rounded-2xl border border-white/10 bg-[#030305] p-4">
            <img
              src={activeVirtualPage.image}
              alt={`Carta Virtual Ezkertza Berria — ${activeVirtualPage.title}`}
              className="max-h-[920px] w-auto rounded-xl object-contain shadow-2xl"
            />
          </div>
        </div>
      )}

      {/* ── TAB: MENÚ DEGUSTACIÓN, EJECUTIVO, FIN DE SEMANA Y CHULETÓN ── */}
      {activeTab === 'diarios' && (
        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
          {EZKERTZA_DAILY_AND_SPECIAL_MENUS.map((menu) => (
            <div
              key={menu.id}
              className="flex flex-col justify-between rounded-3xl border border-white/[0.08] bg-[#0A0A0E] p-6 sm:p-8"
            >
              <div>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.08] pb-4">
                  <div>
                    <span className="font-mono text-[11px] uppercase tracking-wider text-[#ecb613]">
                      {menu.schedule}
                    </span>
                    <h3 className="mt-1 font-syne text-xl font-black text-[#F4F1EA] sm:text-2xl">
                      {menu.name}
                    </h3>
                  </div>
                  <div className="text-right">
                    <span className="font-syne text-2xl font-black text-[#ecb613] sm:text-3xl">
                      {menu.priceEur.toFixed(2).replace('.', ',')} €
                    </span>
                    <p className="font-mono text-[10px] text-emerald-400">IVA INCLUIDO</p>
                  </div>
                </div>

                <ul className="mt-4 space-y-2.5 text-xs text-[#D6D2C7] sm:text-sm">
                  {menu.courses.map((course, idx) => (
                    <li key={idx} className="flex items-start gap-2 leading-relaxed">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#ecb613]" />
                      <span>{course}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-white/[0.08] pt-4">
                <span className="font-mono text-[11px] text-[#8E8A80]">
                  Reservas: {OTZARRETA_ENTITY.primaryPhone}
                </span>
                <a
                  href={blockHref}
                  onClick={() => trackBlockIntent('ezkertza_berria_reservar_mesa')}
                  className="rounded-xl bg-[#ecb613] px-4 py-2 text-xs font-extrabold text-black hover:bg-[#ffe066]"
                >
                  Reservar Mesa en Derio
                </a>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── TAB: BODEGA OFICIAL COMPLETA ──────────────────────────────── */}
      {activeTab === 'bodega' && (
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
          {EZKERTZA_WINE_CELLAR.map((cat) => (
            <div
              key={cat.category}
              className="rounded-3xl border border-white/[0.08] bg-[#0A0A0E] p-6"
            >
              <div className="flex items-center gap-2 border-b border-[#ecb613]/30 pb-3">
                <Wine className="h-5 w-5 text-[#ecb613]" />
                <h3 className="font-syne text-lg font-black text-[#F4F1EA]">{cat.category}</h3>
              </div>
              <ul className="mt-4 divide-y divide-white/[0.06]">
                {cat.wines.map((wine) => (
                  <li
                    key={wine.name}
                    className="flex items-baseline justify-between gap-4 py-2.5 text-xs sm:text-sm"
                  >
                    <span className="text-[#D6D2C7]">{wine.name}</span>
                    <span className="shrink-0 font-mono font-bold text-[#ecb613]">
                      {wine.priceLabel}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {/* ── TAB: MENÚ VEGANO DE AUTOR (8 PASES) ───────────────────────── */}
      {activeTab === 'vegano' && (
        <div className="mt-8 rounded-3xl border border-emerald-500/30 bg-[#0A0A0E] p-6 sm:p-10">
          <div className="flex flex-col justify-between gap-4 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-center">
            <div>
              <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 font-mono text-xs text-emerald-400">
                100 % VEGETAL · PRODUCTO DE CASERÍO Y HUERTA VASCA
              </span>
              <h3 className="mt-2 font-syne text-2xl font-black text-[#F4F1EA] sm:text-3xl">
                {OTZARRETA_VEGAN_MENU.name}
              </h3>
              <p className="mt-1 text-sm text-[#C9C4B8]">{OTZARRETA_VEGAN_MENU.subtitle}</p>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-syne text-3xl font-black text-emerald-400 sm:text-4xl">
                {OTZARRETA_VEGAN_MENU.priceEur} €
              </span>
              <span className="font-mono text-xs text-[#8E8A80]">+ IVA / persona</span>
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
              onClick={() => trackBlockIntent('ezkertza_berria_menu_vegano')}
              className="flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-xs font-extrabold text-black transition-all hover:bg-emerald-400 sm:text-sm"
            >
              Consultar o incluir menú vegano
              <ChevronRight className="h-4 w-4" />
            </a>
          </div>
        </div>
      )}

      {/* ── TAB: COMUNIONES 2025–2027 & EXTRAS OFICIALES ──────────────── */}
      {activeTab === 'comuniones' && (
        <div className="mt-8 space-y-8">
          <div className="rounded-2xl border border-[#ecb613]/30 bg-[#0A0A0E] p-5 text-xs text-[#C9C4B8] sm:text-sm">
            <p className="font-semibold text-[#F4F1EA]">
              Celebra la Comunión en Familia en el Caserío Ezkertza Berria (Derio)
            </p>
            <p className="mt-1">
              {EZKERTZA_COMMUNION_EXTRAS_AND_RULES.maxDiningRoomTime} ·{' '}
              {EZKERTZA_COMMUNION_EXTRAS_AND_RULES.maxPartyAndDiscoTime}.{' '}
              {EZKERTZA_COMMUNION_EXTRAS_AND_RULES.childCommunionRule}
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
                    <h4 className="font-syne text-lg font-bold text-[#F4F1EA]">{menu.name}</h4>
                    <div className="text-right">
                      <span className="font-syne text-xl font-black text-[#ecb613]">
                        {menu.price2026Eur} €
                      </span>
                      <p className="font-mono text-[10px] text-[#8E8A80]">
                        (2027: {menu.price2027Eur} € + IVA)
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-[#C9C4B8]">{menu.summary}</p>
                </div>

                <div className="mt-6 border-t border-white/[0.08] pt-4">
                  <a
                    href={blockHref}
                    onClick={() => trackBlockIntent('ezkertza_berria_reservar_comunion')}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#ecb613]/30 bg-[#ecb613]/10 py-2.5 text-xs font-bold text-[#ecb613] transition-all hover:bg-[#ecb613] hover:text-black"
                  >
                    Reservar Comunión en Derio
                  </a>
                </div>
              </div>
            ))}
          </div>

          {/* Extras de Comunión (Página 8 del PDF oficial) */}
          <div className="rounded-3xl border border-white/[0.08] bg-[#0A0A0E] p-6">
            <h4 className="font-syne text-lg font-bold text-[#ecb613]">
              Extras de Animación, Recena y Dulces para Comuniones
            </h4>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {EZKERTZA_COMMUNION_EXTRAS_AND_RULES.extras.map((extra) => (
                <div
                  key={extra.name}
                  className="flex flex-col justify-between rounded-xl border border-white/[0.06] bg-[#030305] p-4"
                >
                  <span className="text-xs font-semibold text-[#F4F1EA]">{extra.name}</span>
                  <span className="mt-2 font-mono text-xs font-bold text-[#ecb613]">
                    {extra.priceLabel}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── TAB: GRUPOS & EMPRESA (MENÚS 1 AL 6) ──────────────────────── */}
      {activeTab === 'grupos' && (
        <div className="mt-8 space-y-6">
          <div className="rounded-2xl border border-white/[0.08] bg-[#0A0A0E] p-4 text-xs text-[#C9C4B8]">
            <p>
              Menús para grupos de <strong>mínimo 8 personas y máximo 50 comensales</strong> en
              Derio. Servidos al centro de mesa y a mesa completa, totalmente personalizables a
              gusto del cliente.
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
                    <h4 className="font-syne text-lg font-bold text-[#F4F1EA]">{menu.name}</h4>
                    <span className="font-syne text-xl font-black text-[#ecb613]">
                      {menu.priceEur} € + IVA
                    </span>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-[#C9C4B8]">{menu.summary}</p>
                </div>

                <div className="mt-6 border-t border-white/[0.08] pt-4">
                  <a
                    href={blockHref}
                    onClick={() => trackBlockIntent('ezkertza_berria_cotizar_grupo')}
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

      {/* ── TAB: EXCLUSIVIDAD HASTA LAS 06:00 AM & SERVICIOS ──────────── */}
      {activeTab === 'servicios' && (
        <div className="mt-8 space-y-8">
          <div className="rounded-3xl border border-[#ecb613] bg-gradient-to-r from-[#1a1608] to-[#0A0A0E] p-6 sm:p-10">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <span className="rounded-full border border-[#ecb613]/50 bg-[#ecb613]/20 px-3 py-1 font-mono text-xs text-[#ecb613]">
                  FÓRMULA EXCLUSIVA RESTAURANTE EZKERTZA BERRIA (DERIO)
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
                <span className="font-mono text-xs text-[#8E8A80]">
                  Todo incluido + Discoteca hasta las 06:00 AM
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {OTZARRETA_ADDITIONAL_SERVICES.ceremoniaYProduccion.map((item, idx) => (
              <div
                key={idx}
                className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#0A0A0E] p-5"
              >
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#ecb613]" />
                  <p className="text-xs font-semibold text-[#F4F1EA] sm:text-sm">{item.service}</p>
                </div>
                <div className="mt-4 border-t border-white/[0.06] pt-3 text-right">
                  <span className="font-mono text-xs font-bold text-[#ecb613]">
                    {'fromPriceEur' in item ? `Desde ${item.fromPriceEur} €` : item.prices}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── ACTO V · ESPACIOS PRIVADOS EN SANTO DOMINGO HIRIBIDEA, 13 (DERIO) ─ */}
      <div className="mt-20 space-y-8">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#ecb613]/30 bg-[#ecb613]/10 px-3 py-1 text-xs font-mono tracking-wider text-[#ecb613]">
            <MapPin className="h-3.5 w-3.5" />
            <span>ACTO V · ESPACIOS PRIVADOS EN SANTO DOMINGO HIRIBIDEA, 13 (DERIO)</span>
          </div>
          <h3 className="mt-2 font-syne text-2xl font-black text-[#F4F1EA] sm:text-4xl">
            Nuestras Instalaciones en Derio (Bizkaia)
          </h3>
          <p className="mt-2 text-sm text-[#C9C4B8]">
            El Restaurante Ezkertza Berria cuenta con unas amplias instalaciones en Derio
            adaptadas para todas las necesidades familiares, corporativas y banquetes nupciales a 8 minutos de Bilbao y 5 del Aeropuerto.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {EZKERTZA_INSTALLATIONS.map((inst) => (
            <div
              key={inst.code}
              className="group overflow-hidden rounded-3xl border border-white/[0.08] bg-[#0A0A0E]"
            >
              <div className="relative h-56 w-full overflow-hidden">
                <img
                  src={inst.image}
                  alt={inst.title}
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  loading="lazy"
                />
                <div className="absolute left-4 top-4 rounded-xl bg-black/80 px-3 py-1 font-mono text-xs font-bold text-[#ecb613]">
                  {inst.code}.
                </div>
              </div>
              <div className="p-6">
                <h4 className="font-syne text-lg font-bold text-[#F4F1EA]">{inst.title}</h4>
                <p className="mt-2 text-xs leading-relaxed text-[#C9C4B8] sm:text-sm">
                  {inst.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── ACTO VI · LA VOZ DE LAS PAREJAS & COMENSALES (CONFIANZA MULTICANAL) ─────── */}
      <div className="mt-20 space-y-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#ecb613]/30 bg-[#ecb613]/10 px-3 py-1 text-xs font-mono tracking-wider text-[#ecb613]">
              <Star className="h-3.5 w-3.5 fill-[#ecb613]" />
              <span>ACTO VI · LA VOZ DE LAS PAREJAS & COMENSALES (CONFIANZA MULTICANAL)</span>
            </div>
            <h3 className="mt-2 font-syne text-2xl font-black text-[#F4F1EA] sm:text-4xl">
              Opiniones Verificadas en Bodas.net, Google y Trustpilot
            </h3>
            <p className="mt-2 text-sm text-[#C9C4B8]">
              4.8 / 5 estrellas promedio · 96% de recomendación en Bodas.net (23 opiniones nupciales) y más de 400 opiniones en Google.
            </p>
          </div>

          {/* Filtro interactivo por contexto */}
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'all', label: 'Todas las Opiniones' },
              { id: 'bodas', label: 'Bodas & Parejas (Bodas.net)' },
              { id: 'familias', label: 'Familias & Comuniones' },
              { id: 'general', label: 'Comensales & Asador (Google)' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setReviewFilter(f.id as typeof reviewFilter)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-all ${
                  reviewFilter === f.id
                    ? 'border border-[#ecb613] bg-[#ecb613] text-black shadow-md'
                    : 'border border-white/10 bg-[#0A0A0E] text-gray-300 hover:border-white/25'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredReviews.map((rev) => (
            <div
              key={rev.author}
              className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#0A0A0E] p-6 shadow-elevation-1"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex gap-1 text-[#ecb613]">
                    {Array.from({ length: rev.rating ?? 5 }).map((_, i) => (
                      <Star key={i} className="h-3.5 w-3.5 fill-[#ecb613]" />
                    ))}
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-mono font-bold ${
                      rev.source === 'Bodas.net'
                        ? 'border border-rose-500/30 bg-rose-500/10 text-rose-300'
                        : rev.source === 'Google'
                        ? 'border border-sky-500/30 bg-sky-500/10 text-sky-300'
                        : 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    }`}
                  >
                    {rev.source}
                  </span>
                </div>
                <p className="mt-3 text-xs italic leading-relaxed text-[#D6D2C7] sm:text-sm">
                  &ldquo;{rev.quote}&rdquo;
                </p>
              </div>
              <div className="mt-4 border-t border-white/[0.06] pt-3">
                <p className="text-xs font-bold text-[#F4F1EA]">{rev.author}</p>
                <p className="font-mono text-[10px] text-[#ecb613]">{rev.role}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── ACTO VII · CÁMARA CANÓNICA: FAQ OFICIAL Y HORARIOS 7 DÍAS ─ */}
      <div className="mt-20 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#ecb613]/30 bg-[#ecb613]/10 px-3 py-1 text-xs font-mono tracking-wider text-[#ecb613]">
            <HelpCircle className="h-3.5 w-3.5" />
            <span>ACTO VII · CÁMARA CANÓNICA DE INFORMACIÓN (DERIO)</span>
          </div>
          <h3 className="font-syne text-2xl font-black text-[#F4F1EA] sm:text-3xl">
            Preguntas Frecuentes (FAQ Oficial Derio)
          </h3>
          <div className="space-y-3">
            {EZKERTZA_FAQS.map((faq) => (
              <div
                key={faq.question}
                className="rounded-2xl border border-white/[0.08] bg-[#0A0A0E] p-4"
              >
                <p className="text-xs font-bold text-[#ecb613] sm:text-sm">{faq.question}</p>
                <p className="mt-1.5 text-xs leading-relaxed text-[#C9C4B8] sm:text-sm">
                  {faq.answer}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-3xl border border-[#ecb613]/30 bg-[#0A0A0E] p-6 sm:p-8">
            <span className="font-mono text-xs uppercase tracking-wider text-[#ecb613]">
              ABIERTOS LOS 7 DÍAS DE LA SEMANA EN DERIO
            </span>
            <h4 className="mt-2 font-syne text-xl font-black text-[#F4F1EA]">
              Horario y Contacto Directo
            </h4>
            <div className="mt-4 space-y-2.5 border-b border-white/[0.08] pb-5">
              {EZKERTZA_OPENING_HOURS.map((item) => (
                <div
                  key={item.days}
                  className="flex items-center justify-between text-xs sm:text-sm"
                >
                  <span className="flex items-center gap-2 text-[#C9C4B8]">
                    <Calendar className="h-3.5 w-3.5 text-[#ecb613]" />
                    {item.days}
                  </span>
                  <span className="font-mono font-bold text-[#F4F1EA]">{item.hours}</span>
                </div>
              ))}
            </div>

            <div className="mt-5 space-y-3 text-xs text-[#D6D2C7] sm:text-sm">
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#ecb613]" />
                <span>{OTZARRETA_ENTITY.fullAddress}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Phone className="h-4 w-4 shrink-0 text-[#ecb613]" />
                <span>
                  Conserjería de Reservas: <strong>{CENTRALITA_EAR_OS}</strong> · Línea directa{' '}
                  <strong>{supplierLineMask(OTZARRETA_ENTITY.primaryPhone)}</strong> (al confirmar visita)
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── SELLO CONSTITUCIONAL Y FIANZA ─────────────────────────────── */}
      <div className="mt-12 flex flex-col gap-4 rounded-3xl border border-[#ecb613]/30 bg-[#ecb613]/[0.03] p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <div className="max-w-xl">
          <div className="flex items-center gap-2 font-mono text-xs text-[#ecb613]">
            <ShieldCheck className="h-4 w-4" />
            <span>BLINDAJE DE FECHA & DEVOLUCIÓN DE FIANZA</span>
          </div>
          <p className="mt-1 text-sm font-bold text-[#F4F1EA]">
            Fianza deducible de {DEPOSITO_STRIPE_EUR} € con contrato formal
          </p>
          <p className="mt-1 text-xs text-[#8E8A80]">
            El depósito sella tu fecha en la agenda de Eduardo Martínez (Restaurante Ezkertza
            Berria · Derio) y se descuenta al 100% de la factura final del banquete.{' '}
            <Link href={contractHref} className="text-[#ecb613] underline hover:brightness-125">
              Consultar condiciones del acuerdo directo
            </Link>
          </p>
        </div>

        <a
          href={blockHref}
          onClick={() => trackBlockIntent('ezkertza_berria_bloquear_fecha_footer')}
          className="flex min-h-[48px] items-center justify-center rounded-xl bg-[#ecb613] px-8 py-3 text-sm font-extrabold text-black transition-all hover:bg-[#ffe066]"
        >
          Bloquear Fecha con {DEPOSITO_STRIPE_EUR} € Deducibles
        </a>
      </div>
    </section>
  );
}
