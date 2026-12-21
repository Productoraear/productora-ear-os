"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  PanelLeft,
  LogOut,
  ChevronDown,
  ShieldCheck,
  X,
  HelpCircle,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';
import { AdminSessionBridge } from '@/components/admin/AdminSessionBridge';
import { SilentPanicDetector } from '@/components/security/SilentPanicDetector';
import AdminCommandPalette from '@/components/admin/ui/AdminCommandPalette';
import AdminPageHeader from '@/components/admin/ui/AdminPageHeader';
import AdminKpiCard from '@/components/admin/ui/AdminKpiCard';
import { staticMetric } from '@/lib/admin/metrics-provenance';
import type { AdminMetric } from '@/lib/admin/metrics-provenance';
import {
  AJUSTE_PREVENTIVO_B2G_EUR,
  DEPOSITO_STRIPE_EUR,
  LOGISTICA_EUR_PER_KM,
  SOLISTA_KM_INCLUIDOS,
  SPLIT_SOBERANO,
  TARIFA_BASE_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';
import {
  ADMIN_MASTER_TABS,
  getAdminBreadcrumb,
  getAdminTabByPathname,
} from '@/lib/config/admin-navigation';

// Navegación del cockpit: ÚNICA fuente en `@/lib/config/admin-navigation`.
// Prohibido volver a declarar arrays de pestañas/módulos en este componente.
const MASTER_TABS = ADMIN_MASTER_TABS;

// KPIs del cockpit: derivados del SSOT inmutable (nunca tecleados a mano).
const SPLIT_LABEL = [
  Math.round(SPLIT_SOBERANO.artista * 100),
  Math.round(SPLIT_SOBERANO.earOs * 100),
  Math.round(SPLIT_SOBERANO.vimume * 100),
].join('/');

const KPI_METRICS: AdminMetric[] = [
  staticMetric('tarifa-solista', 'Tarifa Solista (Exclusiva Edwin)', TARIFA_BASE_SOLISTA_EUR, 'Tarifas oficiales · Hub Méntrida', '€'),
  staticMetric('deposito-price-lock', 'Reserva Garantizada', DEPOSITO_STRIPE_EUR, 'Tarifas oficiales', '€'),
  staticMetric('techo-b2g', 'Límite contratación directa', AJUSTE_PREVENTIVO_B2G_EUR, 'Normativa vigente Art. 118', '€'),
  staticMetric('split-soberano', 'Acuerdo de reparto', Math.round((SPLIT_SOBERANO.artista + SPLIT_SOBERANO.earOs + SPLIT_SOBERANO.vimume) * 100), 'Tarifas oficiales', '', undefined, SPLIT_LABEL),
];

export default function CatminAdminMasterLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // Colapsado por defecto en escritorio para erradicar la doble navegación redundante
  // (la Barra Superior de Pestañas Maestras + Sub-Pestañas ya gobierna toda la vista).
  const [collapsed, setCollapsed] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeTabId, setActiveTabId] = useState<string>('prospeccion');
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [showDecisionHelp, setShowDecisionHelp] = useState<boolean>(false);

  // Sincronizar automáticamente la pestaña activa según la URL actual
  useEffect(() => {
    setMobileOpen(false);
    setOpenDropdownId(null);
    setActiveTabId(getAdminTabByPathname(pathname).id);
  }, [pathname]);

  const currentTab = MASTER_TABS.find(t => t.id === activeTabId) || MASTER_TABS[0];
  const breadcrumb = getAdminBreadcrumb(pathname);
  const pageTitle = breadcrumb?.sub.name ?? currentTab.title;
  const pageSubtitle = breadcrumb?.sub.description ?? `${currentTab.subTabs.length} módulos en ${currentTab.shortTitle}`;

  return (
    <div className="min-h-screen bg-[#080807] text-zinc-100 flex flex-col font-sans antialiased overflow-x-hidden" suppressHydrationWarning>

      {/* ===================================================================== */}
      {/* 1. HEADER SUPERIOR STICKY                                             */}
      {/* ===================================================================== */}
      <header className="sticky top-0 z-50 w-full bg-[#06060a]/95 backdrop-blur-md border-b border-[#1a1a24] px-4 flex flex-col justify-center">

        {/* FILA 1: LOGO, BUSCADOR, ESTADO DEL MOTOR Y PERFIL */}
        <div className="h-14 flex items-center justify-between gap-3 border-b border-white/[0.04]">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (window.innerWidth < 1024) {
                  setMobileOpen(!mobileOpen);
                } else {
                  setCollapsed(!collapsed);
                }
              }}
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg bg-zinc-900/80 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white transition-colors cursor-pointer"
              title="Alternar Menú Lateral"
              aria-label="Alternar Menú Lateral"
            >
              <PanelLeft className="w-4 h-4 text-[#FFEEC8]" />
            </button>

            <Link href="/admin" className="min-h-[44px] flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[#0d0d10] border border-[#FFEEC8]/40 flex items-center justify-center shadow-[0_0_10px_rgba(236,182,19,0.15)]">
                <span className="text-[#FFEEC8] font-mono font-black text-xs">EAR</span>
              </div>
              <div className="hidden sm:block">
                <div className="text-xs font-bold text-white font-mono tracking-wider">
                  PRODUCTORA <span className="text-[#FFEEC8]">EAR · MESA DE MANDO</span>
                </div>
                <div className="text-[11px] font-sans text-zinc-400">
                  Operación diaria y dirección
                </div>
              </div>
            </Link>

            <div className="hidden md:block w-[1px] h-5 bg-zinc-800 mx-1" />

            {/* Buscador Soberano (⌘K / Ctrl+K) — paleta de comandos única del cockpit */}
            <AdminCommandPalette />
          </div>

          {/* DERECHA: ESTADO OPERATIVO Y PERFIL */}
          <div className="flex items-center gap-2">
            <div className="hidden lg:flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-zinc-900/90 border border-zinc-800 text-xs text-zinc-300">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Motor local ·</span>
              <span className="text-emerald-400 font-semibold">En línea</span>
            </div>

            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#FFEEC8]/10 border border-[#FFEEC8]/30 text-xs text-[#FFEEC8]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#FFEEC8] animate-pulse" />
              <span>Reparto 80/10/10</span>
            </div>

            <Link
              href="/admin/command-center"
              className="min-h-[44px] flex items-center gap-2 px-2 py-1 rounded-xl hover:bg-zinc-900 transition-colors group"
              title="Perfil de Edwin Agudelo (CEO)"
            >
              <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-[#FFEEC8] to-amber-200 text-black font-black text-xs flex items-center justify-center shadow-sm">
                EA
              </div>
              <div className="hidden xl:block text-left">
                <div className="text-xs font-bold text-white group-hover:text-[#FFEEC8] transition-colors leading-none">
                  Edwin Agudelo
                </div>
                <div className="text-[11px] text-zinc-400 leading-none mt-1">
                  Dirección · Productora EAR
                </div>
              </div>
            </Link>

            <a
              href="/api/auth/logout"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg bg-zinc-900/80 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-[#E5412D] transition-colors"
              title="Cerrar Sesión"
              aria-label="Cerrar Sesión"
            >
              <LogOut className="w-4 h-4" />
            </a>
          </div>
        </div>

        {/* ===================================================================== */}
        {/* FILA 2: BARRA DE PESTAÑAS MAESTRAS (TOP TABS RIBBON)                  */}
        {/* ===================================================================== */}
        <div className="relative">
          <div className="py-2 flex items-center gap-1.5 overflow-x-auto custom-scrollbar">
            {MASTER_TABS.map((tab) => {
              const Icon = tab.icon;
              const isSelected = activeTabId === tab.id;
              const isDropdownOpen = openDropdownId === tab.id;

              return (
                <div key={tab.id} className="shrink-0">
                  <button
                    onClick={() => {
                      setActiveTabId(tab.id);
                      setOpenDropdownId(openDropdownId === tab.id ? null : tab.id);
                    }}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-mono font-bold tracking-tight transition-all cursor-pointer ${isSelected
                      ? 'bg-[#FFEEC8] text-black shadow-[0_0_12px_rgba(236,182,19,0.3)]'
                      : 'bg-zinc-900/80 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-800'
                      }`}
                  >
                    <Icon className={`w-3.5 h-3.5 ${isSelected ? 'text-black' : 'text-[#FFEEC8]'}`} />
                    <span>{tab.title}</span>
                    <span className={`text-[9px] px-1 py-0.2 rounded border ${isSelected
                      ? 'bg-black/20 border-black/30 text-black'
                      : 'bg-black/40 border-white/10 text-zinc-400'
                      }`}>
                      {tab.badge}
                    </span>
                    <ChevronDown className={`w-3 h-3 transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`} />
                  </button>
                </div>
              );
            })}
          </div>

          {/* DROPDOWN SUB-MENÚ FLOTANTE ELEVADO (FUERA DEL OVERFLOW-X-AUTO) */}
          {openDropdownId && (() => {
            const openTab = MASTER_TABS.find((t) => t.id === openDropdownId);
            if (!openTab) return null;
            return (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setOpenDropdownId(null)}
                  aria-hidden="true"
                />
                <div className="absolute left-0 top-full mt-1 w-full max-w-3xl p-3 bg-[#09090f] border border-[#FFEEC8]/40 rounded-2xl shadow-[0_24px_60px_rgba(0,0,0,0.9)] z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                  <div className="px-3 py-1.5 mb-2 text-[10px] font-mono text-[#FFEEC8] font-bold uppercase tracking-wider border-b border-white/10 flex items-center justify-between">
                    <span>Sub-menús de {openTab.title} ({openTab.shortTitle})</span>
                    <div className="flex items-center gap-3">
                      <span className="text-zinc-400">{openTab.subTabs.length} módulos operativos</span>
                      <button
                        onClick={() => setOpenDropdownId(null)}
                        className="text-zinc-400 hover:text-white p-0.5 rounded"
                        title="Cerrar menú"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {openTab.subTabs.map((sub) => {
                      const SubIcon = sub.icon;
                      const isSubActive = pathname === sub.href;

                      return (
                        <Link
                          key={sub.id}
                          href={sub.href}
                          onClick={() => setOpenDropdownId(null)}
                          className={`flex items-start gap-2.5 p-2.5 rounded-xl text-xs transition-colors group ${isSubActive
                            ? 'bg-[#FFEEC8]/15 text-[#FFEEC8] font-bold border border-[#FFEEC8]/40'
                            : 'text-zinc-300 hover:bg-zinc-800/90 hover:text-white border border-transparent'
                            }`}
                        >
                          <SubIcon className={`w-4 h-4 mt-0.5 shrink-0 ${isSubActive ? 'text-[#FFEEC8]' : 'text-zinc-400 group-hover:text-[#FFEEC8]'}`} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate font-medium">{sub.name}</span>
                              <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-black/40 border border-white/10 text-zinc-400 group-hover:text-[#FFEEC8] shrink-0">
                                {sub.badge}
                              </span>
                            </div>
                            <p className="text-[10px] text-zinc-400 line-clamp-1 mt-0.5">{sub.description}</p>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              </>
            );
          })()}
        </div>

        {/* ===================================================================== */}
        {/* FILA 3: BARRA DE SUB-PESTAÑAS DINÁMICA (SUB-TABS DIRECTAS)            */}
        {/* ===================================================================== */}
        <div className="py-2 border-t border-white/[0.04] flex items-center gap-2 overflow-x-auto custom-scrollbar">
          <span className="text-[10px] font-mono text-zinc-500 font-bold uppercase shrink-0 mr-1">
            {currentTab.shortTitle} →
          </span>
          {currentTab.subTabs.map((sub) => {
            const SubIcon = sub.icon;
            const isSubActive = pathname === sub.href;

            return (
              <Link
                key={sub.id}
                href={sub.href}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono shrink-0 transition-all ${isSubActive
                  ? 'bg-[#FFEEC8]/20 text-[#FFEEC8] font-bold border border-[#FFEEC8]/50 shadow-[0_0_8px_rgba(236,182,19,0.2)]'
                  : 'bg-zinc-950/70 hover:bg-zinc-900 text-zinc-400 hover:text-zinc-200 border border-zinc-800/60'
                  }`}
              >
                <SubIcon className={`w-3.5 h-3.5 ${isSubActive ? 'text-[#FFEEC8]' : 'text-zinc-500'}`} />
                <span>{sub.name}</span>
                <span className={`text-[9px] px-1 py-0.2 rounded border ${isSubActive
                  ? 'bg-[#FFEEC8]/30 border-[#FFEEC8]/40 text-[#FFEEC8]'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-500'
                  }`}>
                  {sub.badge}
                </span>
              </Link>
            );
          })}
        </div>

      </header>

      {/* ===================================================================== */}
      {/* 2. CUERPO PRINCIPAL (SIDEBAR + CONTENIDO FLEXIBLE)                     */}
      {/* ===================================================================== */}
      <div className="flex flex-1 relative min-h-[calc(100vh-7rem)]">

        {/* BACKDROP PARA MÓVILES */}
        {mobileOpen && (
          <div
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 bg-black/80 backdrop-blur-sm z-40 lg:hidden"
          />
        )}

        {/* SIDEBAR CATMÍN RESPONSIVE (Oculto en escritorio cuando está colapsado para evitar doble menú junto al Top Ribbon) */}
        <aside
          className={`fixed lg:sticky top-28 h-[calc(100vh-7rem)] bg-[#050508] border-r border-[#1a1a24] z-40 transition-all duration-300 flex flex-col justify-between overflow-hidden ${mobileOpen ? 'left-0 w-72 shadow-2xl' : '-left-72 lg:left-0'
            } ${collapsed ? 'lg:hidden' : 'lg:w-64'}`}
        >
          {/* Header del Sidebar con Marca */}
          <div className="p-3 border-b border-[#1a1a24] flex items-center justify-between">
            {(!collapsed || mobileOpen) ? (
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#0d0d10] border border-[#FFEEC8]/30 flex items-center justify-center shrink-0 shadow-sm">
                  <span className="text-[#FFEEC8] font-mono font-black text-xs">EAR</span>
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white font-mono truncate">
                    CATMİN <span className="text-[#FFEEC8]">S-CLASS</span>
                  </div>
                  <div className="text-[10px] font-mono text-zinc-500 truncate">
                    Navegación 2050
                  </div>
                </div>
              </div>
            ) : (
              <div className="w-8 h-8 mx-auto rounded-xl bg-[#FFEEC8]/10 border border-[#FFEEC8]/30 flex items-center justify-center">
                <span className="text-[#FFEEC8] font-mono font-bold text-xs">E</span>
              </div>
            )}

            {mobileOpen && (
              <button
                onClick={() => setMobileOpen(false)}
                className="p-1 rounded-lg text-zinc-400 hover:text-white lg:hidden"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Menú de Navegación Scrolleable agrupado por Pestañas */}
          <nav className="flex-1 overflow-y-auto p-2 space-y-4 custom-scrollbar">
            {MASTER_TABS.map((tab) => {
              const isColl = collapsed && !mobileOpen;

              return (
                <div key={tab.id} className="space-y-1">
                  {!isColl && (
                    <div className="px-2 pt-2 pb-1 text-[9px] font-mono font-black uppercase tracking-widest text-[#FFEEC8]/70 border-b border-white/5 flex items-center justify-between">
                      <span>{tab.title}</span>
                      <span className="text-zinc-600">{tab.subTabs.length}</span>
                    </div>
                  )}
                  {tab.subTabs.map((item) => {
                    const Icon = item.icon;
                    const isActive = pathname === item.href;

                    return (
                      <Link
                        key={item.id}
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        className={`flex items-center gap-3 px-2.5 py-2 rounded-xl text-xs transition-all group ${isActive
                          ? 'bg-[#FFEEC8]/15 text-[#FFEEC8] font-bold border border-[#FFEEC8]/30 shadow-[0_0_12px_rgba(236,182,19,0.1)]'
                          : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900/60 border border-transparent'
                          }`}
                        title={isColl ? item.name : undefined}
                      >
                        <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#FFEEC8]' : 'group-hover:text-[#FFEEC8] transition-colors'}`} />

                        {!isColl && (
                          <div className="flex items-center justify-between w-full min-w-0">
                            <span className="truncate">{item.name}</span>
                            <span
                              className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ml-1.5 shrink-0 ${isActive
                                ? 'bg-[#FFEEC8]/20 border-[#FFEEC8]/40 text-[#FFEEC8]'
                                : 'bg-zinc-900 border-zinc-800 text-zinc-500 group-hover:text-zinc-300'
                                }`}
                            >
                              {item.badge}
                            </span>
                          </div>
                        )}
                      </Link>
                    );
                  })}
                </div>
              );
            })}
          </nav>

          {/* Footer del Sidebar Catmín (Perfil Edwin Agudelo) */}
          <div className="p-3 border-t border-[#1a1a24] bg-[#080807]">
            {(!collapsed || mobileOpen) ? (
              <div className="flex items-center justify-between p-2 rounded-xl bg-zinc-950/80 border border-zinc-900">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-zinc-800 text-white font-bold text-xs flex items-center justify-center shrink-0">
                    EA
                  </div>
                  <div className="min-w-0 text-left">
                    <div className="text-[11px] font-bold text-white truncate">
                      Edwin Agudelo
                    </div>
                    <div className="text-[9px] font-mono text-zinc-500 truncate">
                      edwin@productoraear.com
                    </div>
                  </div>
                </div>
                <div className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" title="Online" />
              </div>
            ) : (
              <div className="flex justify-center py-1">
                <div className="w-2 h-2 rounded-full bg-emerald-400" title="Sistema Soberano Activo" />
              </div>
            )}
          </div>
        </aside>

        {/* ÁREA DE CONTENIDO PRINCIPAL */}
        <main className="flex-1 min-w-0 bg-[#080807] p-4 sm:p-6 lg:p-8 relative overflow-y-auto">
          {/* Puente de sesión: mantiene __session/ear_role sincronizadas con Firebase */}
          <AdminSessionBridge />

          {/* Cabecera única + Botón de Ayuda Contextual (?) en Lenguaje Natural */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <AdminPageHeader title={pageTitle} subtitle={pageSubtitle} />
            <button
              type="button"
              onClick={() => setShowDecisionHelp(!showDecisionHelp)}
              className="min-h-[44px] self-start sm:self-auto px-3.5 py-2 rounded-xl bg-[#FFEEC8]/15 hover:bg-[#FFEEC8]/25 border border-[#FFEEC8]/40 text-[#FFEEC8] text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer shrink-0"
              title="Explicación en lenguaje natural y decisión recomendada en 1 clic"
            >
              <HelpCircle className="w-4 h-4" />
              <span>¿Para qué sirve esta pantalla y qué me recomiendas? (?)</span>
            </button>
          </div>

          {showDecisionHelp && (
            <div className="mb-6 p-5 rounded-2xl bg-[#090910] border border-[#FFEEC8]/40 space-y-3 shadow-2xl">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-[#FFEEC8] font-mono text-xs font-bold uppercase">
                  <Sparkles className="w-4 h-4" />
                  <span>Asistente de Decisión Ejecutiva · {pageTitle}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDecisionHelp(false)}
                  className="text-xs font-mono text-zinc-400 hover:text-white"
                >
                  Cerrar ✕
                </button>
              </div>
              <p className="text-xs sm:text-sm text-zinc-200 leading-relaxed">
                <strong>En lenguaje claro:</strong> Estás en <strong>{pageTitle}</strong> ({pageSubtitle}). Aquí controlas la operación sin depender de programadores. Recuerda la regla de oro del sistema: el <strong>Hub Méntrida ({TARIFA_BASE_SOLISTA_EUR.toFixed(0)} € base + {LOGISTICA_EUR_PER_KM.toFixed(2).replace('.', ',')} €/km &gt; {SOLISTA_KM_INCLUIDOS} km)</strong> aplica exclusivamente a <strong>Edwin Agudelo</strong>; todos los demás proveedores calculan tarifas y distancias desde su propia sede registrada con <strong>Match Bilateral de Expectativas</strong>.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Link
                  href="/admin/compiler"
                  onClick={() => setShowDecisionHelp(false)}
                  className="px-3.5 py-2 rounded-xl bg-[#FFEEC8] text-black font-mono text-xs font-bold flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Ir al Estudio de Prompts (Editable Palabra por Palabra)</span>
                </Link>
                <Link
                  href="/artistas/edwin-agudelo"
                  onClick={() => setShowDecisionHelp(false)}
                  className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white font-mono text-xs"
                >
                  Ver Escaparate 13 Pestañas (e78903)
                </Link>
              </div>
            </div>
          )}

          {pathname === '/admin' && (
            <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {KPI_METRICS.map((metric) => (
                <AdminKpiCard key={metric.key} metric={metric} />
              ))}
            </div>
          )}

          {children}
        </main>
      </div>

      {/* Sensor de Emergencia SOS Silencioso e Indetectable (40s ratón / 60s táctil) */}
      <SilentPanicDetector />
    </div>
  );
}