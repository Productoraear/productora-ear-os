"use client";

import React, { useCallback, useEffect, useRef, useState } from 'react';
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

const SIDEBAR_STORAGE_WIDTH_KEY = 'ear_admin_sidebar_width';
const SIDEBAR_STORAGE_COLLAPSED_KEY = 'ear_admin_sidebar_collapsed';
const SIDEBAR_DEFAULT_WIDTH = 320;
const SIDEBAR_MIN_WIDTH = 220;
const SIDEBAR_MAX_WIDTH = 520;
const SIDEBAR_PRESETS = [
  { id: 'S', label: 'Compacto', width: 248 },
  { id: 'M', label: 'Normal', width: 320 },
  { id: 'L', label: 'Amplio', width: 420 },
] as const;

function clampSidebarWidth(value: number): number {
  if (!Number.isFinite(value)) return SIDEBAR_DEFAULT_WIDTH;
  return Math.max(SIDEBAR_MIN_WIDTH, Math.min(SIDEBAR_MAX_WIDTH, Math.round(value)));
}

export default function CatminAdminMasterLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState<number>(SIDEBAR_DEFAULT_WIDTH);
  const [isResizing, setIsResizing] = useState<boolean>(false);
  const [isDesktop, setIsDesktop] = useState<boolean>(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeTabId, setActiveTabId] = useState<string>('prospeccion');
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [showDecisionHelp, setShowDecisionHelp] = useState<boolean>(false);
  const dragStartRef = useRef<{ startX: number; startWidth: number } | null>(null);

  useEffect(() => {
    setMobileOpen(false);
    setOpenDropdownId(null);
    setActiveTabId(getAdminTabByPathname(pathname).id);
  }, [pathname]);

  // Restaurar ancho y estado plegado estilo NotebookLM/Gemini desde localStorage
  useEffect(() => {
    const syncViewport = () => setIsDesktop(window.innerWidth >= 1024);
    syncViewport();
    window.addEventListener('resize', syncViewport);

    try {
      const savedWidth = window.localStorage.getItem(SIDEBAR_STORAGE_WIDTH_KEY);
      if (savedWidth) {
        setSidebarWidth(clampSidebarWidth(Number(savedWidth)));
      }
      const savedCollapsed = window.localStorage.getItem(SIDEBAR_STORAGE_COLLAPSED_KEY);
      if (savedCollapsed === '1') {
        setCollapsed(true);
      }
    } catch {
      // localStorage no disponible
    }
    return () => window.removeEventListener('resize', syncViewport);
  }, []);

  // Persistir preferencias del panel lateral
  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_WIDTH_KEY, String(sidebarWidth));
    } catch {
      // noop
    }
  }, [sidebarWidth]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_COLLAPSED_KEY, collapsed ? '1' : '0');
    } catch {
      // noop
    }
  }, [collapsed]);

  // Sincronizar CSS custom property para que docks flotantes respeten el borde real del panel
  useEffect(() => {
    const effectiveOffset = isDesktop && !collapsed ? sidebarWidth : 0;
    document.documentElement.style.setProperty('--admin-sidebar-offset', `${effectiveOffset}px`);
    return () => {
      document.documentElement.style.setProperty('--admin-sidebar-offset', '0px');
    };
  }, [isDesktop, collapsed, sidebarWidth]);

  // Atajo global Ctrl+B / Cmd+B para plegar/desplegar el panel lateral (estilo NotebookLM / VS Code)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'b') {
        const target = event.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
        ) {
          return;
        }
        event.preventDefault();
        setCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleResizePointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!isDesktop || collapsed) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      dragStartRef.current = { startX: event.clientX, startWidth: sidebarWidth };
      setIsResizing(true);
      document.body.style.userSelect = 'none';
      document.body.style.cursor = 'col-resize';
    },
    [isDesktop, collapsed, sidebarWidth]
  );

  const handleResizePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const state = dragStartRef.current;
      if (!state) return;
      const next = clampSidebarWidth(state.startWidth + (event.clientX - state.startX));
      setSidebarWidth(next);
    },
    []
  );

  const handleResizePointerUp = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!dragStartRef.current) return;
      dragStartRef.current = null;
      setIsResizing(false);
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // noop
      }
    },
    []
  );

  const handleResizeKeyDown = useCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 40 : 16;
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      setSidebarWidth((prev) => clampSidebarWidth(prev + step));
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setSidebarWidth((prev) => clampSidebarWidth(prev - step));
    } else if (event.key === 'Home') {
      event.preventDefault();
      setSidebarWidth(SIDEBAR_MIN_WIDTH);
    } else if (event.key === 'End') {
      event.preventDefault();
      setSidebarWidth(SIDEBAR_MAX_WIDTH);
    }
  }, []);

  const currentTab = MASTER_TABS.find(t => t.id === activeTabId) || MASTER_TABS[0];
  const breadcrumb = getAdminBreadcrumb(pathname);
  const pageTitle = breadcrumb?.sub.name ?? currentTab.title;
  const pageSubtitle = breadcrumb?.sub.description ?? `${currentTab.subTabs.length} módulos en ${currentTab.shortTitle}`;

  return (
    <div id="ear-admin-shell" className="min-h-screen bg-[#F9F9F9] text-[#050609] flex flex-col font-sans antialiased overflow-x-clip" suppressHydrationWarning>

      {/* 1. HEADER SUPERIOR STICKY */}
      <header className="sticky top-0 z-50 w-full bg-[#FFFFFF]/95 backdrop-blur-md border-b border-black/10 px-4 flex flex-col justify-center">

        {/* FILA 1: LOGO, BUSCADOR, ESTADO DEL MOTOR Y PERFIL */}
        <div className="h-14 flex items-center justify-between gap-3 border-b border-black/10">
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
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[2px] bg-[#FFFFFF] hover:bg-[#EFEFEF] border border-black/10 text-[#52565E] hover:text-[#050609] transition-colors cursor-pointer"
              title="Alternar Panel Lateral (Ctrl+B)"
              aria-label="Alternar Menú Lateral"
            >
              <PanelLeft strokeWidth={1.5} className="w-4 h-4 text-[#E5412D]" />
            </button>

            <Link href="/admin" className="min-h-[44px] flex items-center gap-2">
              <div className="w-8 h-8 rounded-[2px] bg-[#FFFFFF] border border-[#E5412D]/50 flex items-center justify-center">
                <span className="text-[#E5412D] font-mono text-xs">EAR</span>
              </div>
              <div className="hidden sm:block">
                <div className="text-xs text-[#050609] font-mono uppercase tracking-[0.12em]">
                  PRODUCTORA <span className="text-[#E5412D]">EAR · SALA DE MANDO</span>
                </div>
                <div className="text-[11px] font-sans text-[#52565E]">
                  Operación diaria y dirección
                </div>
              </div>
            </Link>

            <div className="hidden md:block w-[1px] h-5 bg-black/15 mx-1" />

            {/* Buscador Único (⌘K / Ctrl+K) */}
            <AdminCommandPalette />
          </div>

          {/* DERECHA: ESTADO OPERATIVO Y PERFIL */}
          <div className="flex items-center gap-2">
            <div className="hidden lg:flex items-center gap-2 px-2.5 py-1.5 rounded-[2px] bg-[#FFFFFF] border border-black/10 font-mono text-[11px] text-[#52565E]">
              <ShieldCheck strokeWidth={1.5} className="w-3.5 h-3.5 text-emerald-700" />
              <span>Sistema ·</span>
              <span className="text-emerald-700">En línea</span>
            </div>

            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-[2px] bg-[#E5412D]/10 border border-[#E5412D]/30 font-mono text-[11px] text-[#E5412D]">
              <span className="w-1.5 h-1.5 rounded-[2px] bg-[#E5412D]" />
              <span>Reparto 80/10/10</span>
            </div>

            <Link
              href="/admin/command-center"
              className="min-h-[44px] flex items-center gap-2 px-2 py-1 rounded-[2px] hover:bg-[#EFEFEF] transition-colors group"
              title="Perfil de Edwin Agudelo (Dirección)"
            >
              <div className="w-7 h-7 rounded-[2px] bg-[#E5412D] text-[#FFFFFF] font-mono font-semibold text-xs flex items-center justify-center">
                EA
              </div>
              <div className="hidden xl:block text-left">
                <div className="text-xs font-medium text-[#050609] group-hover:text-[#E5412D] transition-colors leading-none">
                  Edwin Agudelo
                </div>
                <div className="text-[11px] text-[#52565E] leading-none mt-1">
                  Dirección · Productora EAR
                </div>
              </div>
            </Link>

            <a
              href="/api/auth/logout"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[2px] bg-[#FFFFFF] hover:bg-[#EFEFEF] border border-black/10 text-[#52565E] hover:text-[#E5412D] transition-colors"
              title="Cerrar Sesión"
              aria-label="Cerrar Sesión"
            >
              <LogOut strokeWidth={1.5} className="w-4 h-4" />
            </a>
          </div>
        </div>

        {/* FILA 2: BARRA DE PESTAÑAS MAESTRAS */}
        <div className="relative">
          <div className="py-2 flex items-center gap-1.5 overflow-x-auto custom-scrollbar">
            {MASTER_TABS.map((tab) => {
              const Icon = tab.icon;
              const isSelected = activeTabId === tab.id;
              const isDropdownOpen = openDropdownId === tab.id;

              return (
                <div key={tab.id} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTabId(tab.id);
                      setOpenDropdownId(openDropdownId === tab.id ? null : tab.id);
                    }}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-[2px] text-xs font-mono uppercase tracking-[0.06em] transition-colors cursor-pointer ${isSelected
                      ? 'bg-[#050609] text-[#FFFFFF] border border-[#050609]'
                      : 'bg-[#FFFFFF] hover:bg-[#EFEFEF] text-[#52565E] hover:text-[#050609] border border-black/10'
                      }`}
                  >
                    <Icon strokeWidth={1.5} className={`w-3.5 h-3.5 ${isSelected ? 'text-[#FFFFFF]' : 'text-[#E5412D]'}`} />
                    <span>{tab.title}</span>
                    <span className={`text-[9px] px-1 py-0.5 rounded-[2px] border ${isSelected
                      ? 'bg-white/15 border-white/25 text-[#FFFFFF]'
                      : 'bg-[#F9F9F9] border-black/10 text-[#52565E]'
                      }`}>
                      {tab.badge}
                    </span>
                    <ChevronDown strokeWidth={1.5} className={`w-3 h-3 transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`} />
                  </button>
                </div>
              );
            })}
          </div>

          {/* DROPDOWN SUB-MENÚ FLOTANTE */}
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
                <div className="absolute left-0 top-full mt-1 w-full max-w-3xl p-3 bg-[#FFFFFF] border border-black/10 rounded-none shadow-xl z-50">
                  <div className="px-3 py-1.5 mb-2 text-[10px] font-mono text-[#E5412D] uppercase tracking-[0.12em] border-b border-black/10 flex items-center justify-between">
                    <span>Sub-menús de {openTab.title} ({openTab.shortTitle})</span>
                    <div className="flex items-center gap-3">
                      <span className="text-[#52565E]">{openTab.subTabs.length} módulos operativos</span>
                      <button
                        type="button"
                        onClick={() => setOpenDropdownId(null)}
                        className="text-[#52565E] hover:text-[#050609] p-0.5 rounded-[2px]"
                        title="Cerrar menú"
                        aria-label="Cerrar menú"
                      >
                        <X strokeWidth={1.5} className="w-3.5 h-3.5" />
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
                          className={`flex items-start gap-2.5 p-2.5 rounded-none text-xs transition-colors group border ${isSubActive
                            ? 'bg-[#E5412D]/35 text-[#E5412D] border-[#E5412D]/40'
                            : 'text-[#52565E] hover:bg-[#EFEFEF] hover:text-[#050609] border-transparent'
                            }`}
                        >
                          <SubIcon strokeWidth={1.5} className={`w-4 h-4 mt-0.5 shrink-0 ${isSubActive ? 'text-[#E5412D]' : 'text-[#52565E] group-hover:text-[#E5412D]'}`} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate font-medium">{sub.name}</span>
                              <span className="text-[9px] font-mono px-1.5 py-0.5 rounded-[2px] bg-[#F9F9F9] border border-black/10 text-[#52565E] group-hover:text-[#E5412D] shrink-0">
                                {sub.badge}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#52565E] line-clamp-1 mt-0.5">{sub.description}</p>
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

        {/* FILA 3: BARRA DE SUB-PESTAÑAS DINÁMICA */}
        <div className="py-2 border-t border-black/10 flex items-center gap-2 overflow-x-auto custom-scrollbar">
          <span className="text-[10px] font-mono text-[#52565E] uppercase tracking-[0.1em] shrink-0 mr-1">
            {currentTab.shortTitle} →
          </span>
          {currentTab.subTabs.map((sub) => {
            const SubIcon = sub.icon;
            const isSubActive = pathname === sub.href;

            return (
              <Link
                key={sub.id}
                href={sub.href}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] text-xs font-mono shrink-0 transition-colors border ${isSubActive
                  ? 'bg-[#E5412D]/40 text-[#E5412D] border-[#E5412D]/50'
                  : 'bg-[#FFFFFF] hover:bg-[#EFEFEF] text-[#52565E] hover:text-[#050609] border-black/10'
                  }`}
              >
                <SubIcon strokeWidth={1.5} className={`w-3.5 h-3.5 ${isSubActive ? 'text-[#E5412D]' : 'text-[#52565E]'}`} />
                <span>{sub.name}</span>
                <span className={`text-[9px] px-1 py-0.5 rounded-[2px] border ${isSubActive
                  ? 'bg-[#E5412D]/45 border-[#E5412D]/35 text-[#E5412D]'
                  : 'bg-[#F9F9F9] border-black/10 text-[#52565E]'
                  }`}>
                  {sub.badge}
                </span>
              </Link>
            );
          })}
        </div>

      </header>

      {/* 2. CUERPO PRINCIPAL */}
      <div className="flex flex-1 relative min-h-[calc(100vh-7rem)]">

        {/* BACKDROP MÓVIL */}
        {mobileOpen && (
          <div
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 bg-[#050609]/40 backdrop-blur-sm z-40 lg:hidden"
          />
        )}

        {/* SIDEBAR RESPONSIVE Y REGULABLE HORIZONTALMENTE (ESTILO NOTEBOOKLM / GEMINI) */}
        <aside
          style={isDesktop && !collapsed ? { width: `${sidebarWidth}px` } : undefined}
          className={`fixed lg:sticky top-28 h-[calc(100vh-7rem)] bg-[#FFFFFF] border-r border-black/10 z-40 flex flex-col justify-between overflow-hidden shrink-0 ${isResizing ? 'transition-none' : 'transition-[width,transform] duration-200'
            } ${mobileOpen ? 'left-0 w-80 shadow-xl' : '-left-80 lg:left-0'
            } ${collapsed ? 'lg:hidden' : ''}`}
          aria-label="Panel lateral regulable de la sala de mando"
        >
          <div className="p-3 border-b border-black/10 flex items-center justify-between gap-2">
            {(!collapsed || mobileOpen) ? (
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-7 h-7 rounded-[2px] bg-[#F9F9F9] border border-[#E5412D]/40 flex items-center justify-center shrink-0">
                  <span className="text-[#E5412D] font-mono text-[11px] font-semibold">EAR</span>
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] text-[#050609] font-mono uppercase tracking-[0.08em] truncate">
                    Módulos <span className="text-[#52565E]">· {sidebarWidth}px</span>
                  </div>
                  <div className="text-[10px] font-mono text-[#52565E] truncate">
                    Arrastra el borde · Ctrl+B
                  </div>
                </div>
              </div>
            ) : (
              <div className="w-8 h-8 mx-auto rounded-[2px] bg-[#E5412D]/30 border border-[#E5412D]/25 flex items-center justify-center">
                <span className="text-[#E5412D] font-mono text-xs">E</span>
              </div>
            )}

            {/* Presets de ancho rápido en escritorio (Compacto / Normal / Amplio) */}
            {isDesktop && !collapsed && (
              <div className="flex items-center gap-0.5 shrink-0" role="group" aria-label="Ancho rápido del panel lateral">
                {SIDEBAR_PRESETS.map((preset) => {
                  const isActivePreset = Math.abs(sidebarWidth - preset.width) <= 8;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setSidebarWidth(preset.width)}
                      title={`${preset.label} (${preset.width}px)`}
                      aria-label={`Ancho ${preset.label} (${preset.width} píxeles)`}
                      className={`w-6 h-6 rounded-[2px] font-mono text-[10px] border transition-colors cursor-pointer ${isActivePreset
                        ? 'bg-[#050609] text-[#FFFFFF] border-[#050609]'
                        : 'bg-[#F9F9F9] text-[#52565E] border-black/10 hover:border-[#E5412D] hover:text-[#050609]'
                        }`}
                    >
                      {preset.id}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setCollapsed(true)}
                  title="Ocultar panel lateral (Ctrl+B)"
                  aria-label="Ocultar panel lateral"
                  className="w-6 h-6 ml-0.5 inline-flex items-center justify-center rounded-[2px] bg-[#F9F9F9] text-[#52565E] border border-black/10 hover:border-[#E5412D] hover:text-[#E5412D] transition-colors cursor-pointer"
                >
                  <X strokeWidth={1.5} className="w-3 h-3" />
                </button>
              </div>
            )}

            {mobileOpen && (
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Cerrar menú lateral"
                className="p-1 rounded-[2px] text-[#52565E] hover:text-[#050609] lg:hidden"
              >
                <X strokeWidth={1.5} className="w-4 h-4" />
              </button>
            )}
          </div>

          <nav className="flex-1 overflow-y-auto p-2 space-y-4 custom-scrollbar">
            {MASTER_TABS.map((tab) => {
              const isColl = collapsed && !mobileOpen;

              return (
                <div key={tab.id} className="space-y-1">
                  {!isColl && (
                    <div className="px-2 pt-2 pb-1 text-[9px] font-mono uppercase tracking-[0.12em] text-[#E5412D] border-b border-black/10 flex items-center justify-between gap-2">
                      <span className="truncate">{tab.title}</span>
                      <span className="text-[#52565E] shrink-0">{tab.subTabs.length}</span>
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
                        className={`flex items-start gap-2.5 px-2.5 py-2 rounded-[2px] text-xs transition-colors group border ${isActive
                          ? 'bg-[#E5412D]/10 text-[#050609] font-medium border-[#E5412D]/40'
                          : 'text-[#52565E] hover:text-[#050609] hover:bg-[#F9F9F9] border-transparent'
                          }`}
                        title={`${item.name} — ${item.description}`}
                      >
                        <Icon strokeWidth={1.5} className={`w-4 h-4 mt-0.5 shrink-0 ${isActive ? 'text-[#E5412D]' : 'group-hover:text-[#E5412D] transition-colors'}`} />

                        {!isColl && (
                          <div className="flex items-start justify-between gap-2 w-full min-w-0">
                            <span className={sidebarWidth >= 290 ? 'leading-snug break-words' : 'truncate'}>
                              {item.name}
                            </span>
                            <span
                              className={`text-[9px] font-mono px-1.5 py-0.5 rounded-[2px] border shrink-0 whitespace-nowrap ${isActive
                                ? 'bg-[#E5412D] border-[#E5412D] text-[#FFFFFF]'
                                : 'bg-[#F9F9F9] border-black/10 text-[#52565E] group-hover:text-[#050609]'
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

          <div className="p-3 border-t border-black/10 bg-[#F9F9F9]">
            {(!collapsed || mobileOpen) ? (
              <div className="flex items-center justify-between p-2 rounded-[2px] bg-[#FFFFFF] border border-black/10">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-[2px] bg-[#050609] text-[#FFFFFF] font-mono text-xs flex items-center justify-center shrink-0">
                    EA
                  </div>
                  <div className="min-w-0 text-left">
                    <div className="text-[11px] font-medium text-[#050609] truncate">
                      Edwin Agudelo
                    </div>
                    <div className="text-[9px] font-mono text-[#52565E] truncate">
                      edwin@productoraear.com
                    </div>
                  </div>
                </div>
                <div className="w-2 h-2 rounded-full bg-emerald-600 shrink-0" title="En línea" />
              </div>
            ) : (
              <div className="flex justify-center py-1">
                <div className="w-2 h-2 rounded-full bg-emerald-600" title="Sistema activo" />
              </div>
            )}
          </div>
        </aside>

        {/* TIRADOR INTERACTIVO DE REDIMENSIONADO HORIZONTAL (ESTILO NOTEBOOKLM / GEMINI) */}
        {isDesktop && !collapsed && (
          <div
            role="separator"
            tabIndex={0}
            aria-orientation="vertical"
            aria-label="Redimensionar panel lateral izquierdo"
            aria-valuemin={SIDEBAR_MIN_WIDTH}
            aria-valuemax={SIDEBAR_MAX_WIDTH}
            aria-valuenow={sidebarWidth}
            title="Arrastra para ajustar el ancho · Doble clic para restablecer (320px)"
            onPointerDown={handleResizePointerDown}
            onPointerMove={handleResizePointerMove}
            onPointerUp={handleResizePointerUp}
            onPointerCancel={handleResizePointerUp}
            onDoubleClick={() => setSidebarWidth(SIDEBAR_DEFAULT_WIDTH)}
            onKeyDown={handleResizeKeyDown}
            className={`hidden lg:flex group relative w-2 -ml-1 shrink-0 cursor-col-resize items-center justify-center z-40 focus:outline-none select-none touch-none ${isResizing ? 'bg-[#E5412D]/15' : 'bg-transparent hover:bg-[#E5412D]/10'
              }`}
          >
            <div
              className={`h-full w-[2px] transition-colors ${isResizing
                ? 'bg-[#E5412D]'
                : 'bg-transparent group-hover:bg-[#E5412D]/70 group-focus-visible:bg-[#E5412D]'
                }`}
            />
            <div
              aria-hidden="true"
              className={`absolute top-1/2 -translate-y-1/2 flex flex-col gap-1 rounded-[2px] border border-black/15 bg-[#FFFFFF] px-0.5 py-2 shadow-sm transition-opacity ${isResizing ? 'opacity-100 border-[#E5412D]' : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'
                }`}
            >
              <span className="h-1 w-1 rounded-full bg-[#E5412D]" />
              <span className="h-1 w-1 rounded-full bg-[#E5412D]" />
              <span className="h-1 w-1 rounded-full bg-[#E5412D]" />
            </div>
            {isResizing && (
              <span className="pointer-events-none absolute top-4 left-3 rounded-[2px] bg-[#050609] px-1.5 py-0.5 font-mono text-[10px] text-[#FFFFFF] shadow-md whitespace-nowrap">
                {sidebarWidth} px
              </span>
            )}
          </div>
        )}

        {/* ÁREA DE CONTENIDO PRINCIPAL */}
        <main className="flex-1 min-w-0 bg-[#F9F9F9] p-4 sm:p-6 lg:p-8 relative overflow-y-auto">
          <AdminSessionBridge />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <AdminPageHeader title={pageTitle} subtitle={pageSubtitle} />
            <button
              type="button"
              onClick={() => setShowDecisionHelp(!showDecisionHelp)}
              className="min-h-[44px] self-start sm:self-auto px-3.5 py-2 rounded-[2px] bg-[#FFFFFF] hover:bg-[#EFEFEF] border border-black/10 hover:border-[#E5412D]/50 text-[#E5412D] font-mono text-xs uppercase tracking-[0.06em] flex items-center gap-2 transition-colors cursor-pointer shrink-0"
              title="Explicación en lenguaje natural y decisión recomendada"
            >
              <HelpCircle strokeWidth={1.5} className="w-4 h-4" />
              <span>Guía rápida</span>
            </button>
          </div>

          {showDecisionHelp && (
            <div className="mb-6 p-5 rounded-none bg-[#FFFFFF] border border-[#E5412D]/35 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-[#E5412D] font-mono text-xs uppercase tracking-[0.1em]">
                  <Sparkles strokeWidth={1.5} className="w-4 h-4" />
                  <span>Asistente de Decisión Ejecutiva · {pageTitle}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDecisionHelp(false)}
                  className="inline-flex items-center gap-1 text-xs font-mono text-[#52565E] hover:text-[#050609]"
                >
                  <span>Cerrar</span>
                  <X strokeWidth={1.5} className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-xs sm:text-sm text-[#050609]/90 leading-relaxed">
                <strong>En lenguaje claro:</strong> Estás en <strong>{pageTitle}</strong> ({pageSubtitle}). Aquí controlas la operación sin depender de programadores. La regla base de <strong>Hub Méntrida ({TARIFA_BASE_SOLISTA_EUR.toFixed(0)} € base + {LOGISTICA_EUR_PER_KM.toFixed(2).replace('.', ',')} €/km &gt; {SOLISTA_KM_INCLUIDOS} km)</strong> aplica exclusivamente a <strong>Edwin Agudelo</strong>; los demás proveedores calculan tarifas desde su propia sede.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Link
                  href="/admin/compiler"
                  onClick={() => setShowDecisionHelp(false)}
                  className="px-3.5 py-2 rounded-[2px] bg-[#E5412D] text-[#FFFFFF] font-mono text-xs uppercase tracking-[0.06em] flex items-center gap-1.5"
                >
                  <CheckCircle2 strokeWidth={1.5} className="w-3.5 h-3.5" />
                  <span>Abrir estudio de textos</span>
                </Link>
                <Link
                  href="/artistas/edwin-agudelo"
                  onClick={() => setShowDecisionHelp(false)}
                  className="px-3.5 py-2 rounded-[2px] bg-[#F9F9F9] hover:bg-[#EFEFEF] border border-black/10 text-[#050609] font-mono text-xs uppercase tracking-[0.06em]"
                >
                  Ver escaparate Edwin Agudelo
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

      <SilentPanicDetector />
    </div>
  );
}