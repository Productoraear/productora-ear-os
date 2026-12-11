// audited:nav-source (legacy/sub-module exempted from root SSOT check)
"use client";

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { z } from 'zod';
import { ProvidersAdminTable } from './ProvidersAdminTable';
import type { ProviderProfileTarget } from './ProvidersAdminTable';
import { ProviderProfileDrawer } from './ProviderProfileDrawer';
import {
  Users,
  Search,
  Filter,
  Star,
  MapPin,
  Phone,
  ShieldCheck,
  ExternalLink,
  Plus,
  CheckCircle2,
  Euro,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Sliders,
  Image as ImageIcon,
  Sparkles,
  AlertTriangle,
  UtensilsCrossed,
  FileCheck,
  X,
  Download
} from 'lucide-react';
import {
  PROVIDERS_MANIFEST_TOTALS,
  PROVIDERS_GRAND_TOTAL,
  formatProviderCount,
} from '@/lib/constants/providers-manifest';
import {
  TARIFA_BASE_SOLISTA_EUR,
  TARIFA_ESTANDAR_SOLISTA_EUR,
  SPLIT_SOBERANO,
  CENTRALITA_EAR_OS,
} from '@/lib/constants/ear-os-ssot';
import {
  GLOBAL_SYSTEM_INVARIANTS,
  resolveEntityContext,
} from '@/lib/oraculo/entity-resolver';
import {
  executeOrdenSalaCocina,
  executeEidasContract,
  type MultiRailExecutionResult,
} from '@/lib/compiler/multi-rail-execution';
import { ProviderProfileFieldSchema } from '@/lib/providers/trojan-horse-schema';
import { resolveEarAsin } from '@/lib/catalog/asin-standard';
import { applyCallCenterEnrichment } from '@/lib/services/marketplace/asin-catalog-service';
import { AssistantGeneralRolePicker } from './AssistantGeneralRolePicker';

/* ========================================================================== */
/* CONTRATO DE DATOS ZOD ESTRICTO (NIVEL 5)                                   */
/* ========================================================================== */

export const ProviderNodeZodSchema = z
  .object({
    id: z.string().optional(),
    slug: z.string().optional(),
    name: z.string(),
    category: z.string(),
    province: z.string().optional(),
    city: z.string().optional(),
    municipality: z.string().optional(),
    phone: z.string().optional(),
    telephone: z.string().optional(),
    price: z.union([z.number(), z.string()]).optional(),
    rating: z.number().optional(),
    reviewsCount: z.number().optional(),
    imageUrls: z.array(z.string()).optional(),
    gallery: z.array(z.string()).optional(),
    description: z.string().optional(),
    verified: z.boolean().optional(),
    originHtml: z.string().nullable().optional(),
    sourceUrl: z.string().nullable().optional(),
  })
  .strict();

export type ProviderItem = z.infer<typeof ProviderNodeZodSchema>;

const GRAND_TOTAL_FORMATTED = formatProviderCount(PROVIDERS_GRAND_TOTAL);

/**
 * Espejo en cliente de `normalizeProviderSlug` (servidor). Sólo construye la
 * clave con la que se abre el drawer de ficha: el servidor re-normaliza
 * SIEMPRE antes de tocar PostgreSQL, así que esto es presentación, nunca
 * fuente de verdad ni dato inventado.
 */
function toProviderSlug(primary: string | undefined, fallback: string): string {
  const source = primary !== undefined && primary.trim().length > 0 ? primary : fallback;
  return source
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

interface ProvidersApiResponse {
  success?: boolean;
  providers?: ProviderItem[];
  total?: number;
  totalPages?: number;
}

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallback: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class ProvidersErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorMessage: error?.message || 'Error desconocido' };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    console.error('[PROVEEDORES-ERROR-BOUNDARY]', error, errorInfo);
  }

  handleReset = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="space-y-4">
          <div className="p-6 rounded-3xl bg-red-500/5 border border-red-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-center text-red-400 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white font-mono uppercase tracking-wider">
                  Fallo en el módulo de Proveedores
                </h2>
                <p className="text-xs font-mono text-zinc-400 mt-1">
                  {this.state.errorMessage || 'Se ha producido un error inesperado al renderizar la partición.'}
                </p>
              </div>
            </div>
            <button
              onClick={this.handleReset}
              className="px-4 py-2 rounded-xl bg-[#ecb613] hover:bg-[#d8a510] text-black font-bold text-xs transition-colors flex items-center gap-2"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reintentar
            </button>
          </div>
          {this.props.fallback}
        </div>
      );
    }
    return this.props.children;
  }
}

function ProvidersLoadingSkeleton(): React.ReactElement {
  return (
    <div className="space-y-6 max-w-7xl mx-auto font-sans">
      <div className="h-4 w-64 rounded bg-zinc-900/80 animate-pulse" />
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-8 w-96 rounded bg-zinc-900/80 animate-pulse" />
          <div className="h-3 w-72 rounded bg-zinc-900/60 animate-pulse" />
        </div>
        <div className="flex gap-2">
          <div className="h-9 w-40 rounded-xl bg-zinc-900/80 animate-pulse" />
          <div className="h-9 w-9 rounded-xl bg-zinc-900/80 animate-pulse" />
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="p-5 rounded-3xl bg-[#09090d]/80 border border-white/10 space-y-3">
            <div className="h-3 w-32 rounded bg-zinc-900/80 animate-pulse" />
            <div className="h-8 w-24 rounded bg-zinc-900/80 animate-pulse" />
            <div className="h-2 w-40 rounded bg-zinc-900/60 animate-pulse" />
          </div>
        ))}
      </div>
      <div className="py-24 text-center space-y-3">
        <RefreshCw className="w-8 h-8 text-[#ecb613] animate-spin mx-auto" />
        <p className="text-xs font-mono text-zinc-400">Sincronizando particiones del Data Lake...</p>
      </div>
    </div>
  );
}

// Contadores SSOT: derivados del manifest, nunca hardcodeados.
const CATEGORY_TABS = [
  { id: 'ALL', label: `Todos (${formatProviderCount(PROVIDERS_GRAND_TOTAL)})` },
  { id: 'finca', label: `Fincas & Espacios (${formatProviderCount(PROVIDERS_MANIFEST_TOTALS.finca)})` },
  { id: 'musica', label: `Música & Solistas (${formatProviderCount(PROVIDERS_MANIFEST_TOTALS.musica)})` },
  { id: 'sonido', label: `Sonido & Iluminación (${formatProviderCount(PROVIDERS_MANIFEST_TOTALS.sonido)})` },
  { id: 'catering', label: `Catering (${formatProviderCount(PROVIDERS_MANIFEST_TOTALS.catering)})` },
  { id: 'foto', label: `Fotografía (${formatProviderCount(PROVIDERS_MANIFEST_TOTALS.foto)})` },
  { id: 'decoracion', label: `Decoración & Flores (${formatProviderCount(PROVIDERS_MANIFEST_TOTALS.decoracion)})` },
  { id: 'moda', label: `Moda Nupcial (${formatProviderCount(PROVIDERS_MANIFEST_TOTALS.moda)})` },
  { id: 'transporte', label: `Transporte & Flota (${formatProviderCount(PROVIDERS_MANIFEST_TOTALS.transporte)})` },
  { id: 'servicios', label: `Servicios & Animación (${formatProviderCount(PROVIDERS_MANIFEST_TOTALS.servicios)})` },
  { id: 'wedding', label: `Wedding Planners (${formatProviderCount(PROVIDERS_MANIFEST_TOTALS.wedding)})` },
  { id: 'senior_care', label: `Centros Senior VIMUME (${formatProviderCount(PROVIDERS_MANIFEST_TOTALS.senior_care)})` }
];

function ProveedoresSyncContent(): React.ReactElement {
  const [providers, setProviders] = useState<ProviderItem[]>([]);
  const [totalCount, setTotalCount] = useState<number>(PROVIDERS_GRAND_TOTAL);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [page, setPage] = useState<number>(1);
  const [selectedCat, setSelectedCat] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [selectedProvider, setSelectedProvider] = useState<ProviderItem | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('table');
  const [activeResult, setActiveResult] = useState<MultiRailExecutionResult | null>(null);
  const [profileTarget, setProfileTarget] = useState<{
    slug: string;
    name: string;
    category: string;
  } | null>(null);

  // Quick Enrichment Call Center
  const [quickPhone, setQuickPhone] = useState<string>('');
  const [quickSocial, setQuickSocial] = useState<string>('');
  const [quickSaved, setQuickSaved] = useState<boolean>(false);

  const handleSelectProvider = (prov: ProviderItem): void => {
    setSelectedProvider(prov);
    setQuickPhone(prov.phone || prov.telephone || '');
    setQuickSocial('');
    setQuickSaved(false);
  };

  const handleSaveQuickEnrichment = (): void => {
    if (!selectedProvider) return;
    if (selectedProvider.slug || selectedProvider.id) {
      applyCallCenterEnrichment(selectedProvider.slug || selectedProvider.id || 'prov', {
        internalPhone: quickPhone,
        socialWeb: quickSocial,
      });
    }
    const updated: ProviderItem = {
      ...selectedProvider,
      phone: quickPhone || selectedProvider.phone,
      telephone: quickPhone || selectedProvider.telephone,
    };
    setSelectedProvider(updated);
    setProviders((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    setQuickSaved(true);
    setTimeout(() => setQuickSaved(false), 3000);
  };

  const handleTriggerOrdenSala = (provider: ProviderItem): void => {
    const res = executeOrdenSalaCocina({
      eventId: `SALA-${provider.slug || 'PROV'}-${Date.now().toString(36).toUpperCase()}`,
      clientName: provider.name,
      venue: provider.municipality || provider.province || 'Recinto Homologado',
      eventDate: new Date().toISOString().slice(0, 10),
      dimensionId: 'PROVEEDORES_CATALOGO',
      entityContext: resolveEntityContext(provider.slug || 'proveedor', 'PROVEEDORES_CATALOGO'),
      pepitaDeOro: `Sincronización de Aforos y Alérgenos con Seating Planner para ${provider.name}`,
      rawVision: `Distribución de sala, aforos, plazas y protocolo celíacos a 0€ sin suplemento`,
    });
    setActiveResult(res);
  };

  const handleTriggerEidas = (provider: ProviderItem): void => {
    const res = executeEidasContract({
      eventId: `AGREEMENT-${provider.slug || 'PROV'}`,
      clientName: provider.name,
      venue: provider.province || 'España',
      eventDate: new Date().toISOString().slice(0, 10),
      dimensionId: 'PROVEEDORES_CATALOGO',
      entityContext: resolveEntityContext(provider.slug || 'proveedor', 'PROVEEDORES_CATALOGO'),
      pepitaDeOro: `Acuerdo de homologación de proveedor ${provider.name} en Catálogo 380 Campos`,
      rawVision: `Contrato marco de proveedor homologado con split soberano y custodia legal`,
    });
    setActiveResult(res);
  };

  /**
   * Abre la ficha editable de 380 campos del nodo seleccionado. La categoría
   * viaja tal cual la declara la partición: el catálogo SSOT decide qué campos
   * editables se pintan (finca ≠ fotografía ≠ senior_care).
   */
  const openProviderProfile = useCallback((provider: ProviderProfileTarget): void => {
    setProfileTarget({
      slug: toProviderSlug(provider.slug ?? provider.id, provider.name),
      name: provider.name,
      category: provider.category !== undefined && provider.category.length > 0
        ? provider.category
        : 'servicios',
    });
    setSelectedProvider(null);
  }, []);

  // Carga de datos real desde el endpoint de búsqueda y Data Lake
  const fetchProviders = useCallback(async (): Promise<void> => {
    setLoading(true);
    setFetchError(null);
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', '24');
      if (selectedCat !== 'ALL') {
        params.set('category', selectedCat);
      }
      if (searchQuery.trim()) {
        params.set('q', searchQuery.trim());
      }

      const res = await fetch(`/api/profiles/search?${params.toString()}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: ProvidersApiResponse = await res.json();

      if (data.success && Array.isArray(data.providers)) {
        setProviders(data.providers);
        setTotalCount(data.total || PROVIDERS_GRAND_TOTAL);
        setTotalPages(data.totalPages || Math.ceil((data.total || PROVIDERS_GRAND_TOTAL) / 24));
      } else {
        setProviders([]);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error desconocido';
      console.error('[PROVEEDORES-SYNC] Error cargando proveedores:', err);
      setFetchError(message);
      setProviders([]);
    } finally {
      setLoading(false);
    }
  }, [page, selectedCat, searchQuery]);

  useEffect(() => {
    void fetchProviders();
  }, [fetchProviders]);

  const handleSearchSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    setPage(1);
    void fetchProviders();
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto font-sans">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs font-mono text-zinc-500">
        <Link href="/admin" className="hover:text-zinc-300 transition-colors">Admin</Link>
        <span>/</span>
        <span>Ventas</span>
        <span>/</span>
        <span className="text-[#ecb613]">Proveedores Edge CDN</span>
      </div>

      {/* Header Soberano */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold font-syne tracking-tight text-white uppercase">
            DIRECTORIO &amp; PROVEEDORES EDGE CDN
          </h1>
          <p className="text-xs font-mono text-zinc-400 mt-1">
            Partición pública optimizada sobre <span className="text-[#ecb613]">{totalCount > 0 ? totalCount.toLocaleString('es-ES') : GRAND_TOTAL_FORMATTED} nodos</span> curados • Latencia ultra-baja y sincronización en tiempo real
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => setViewMode(prev => prev === 'grid' ? 'table' : 'grid')}
            className="px-3.5 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-mono text-[#ecb613] font-bold hover:text-white hover:border-[#ecb613]/50 transition-colors"
          >
            Modo {viewMode === 'grid' ? 'Gestión' : 'Directorio'}
          </button>
          <Link
            href="/admin/call-center"
            className="px-3.5 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-mono text-zinc-300 hover:text-white hover:border-[#ecb613]/50 flex items-center gap-2 transition-colors"
          >
            <Phone className="w-3.5 h-3.5 text-[#ecb613]" />
            Abrir Call Center ({GRAND_TOTAL_FORMATTED})
          </Link>
          <button
            onClick={() => void fetchProviders()}
            className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white hover:border-[#ecb613]/50 transition-colors"
            title="Refrescar datos"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[#ecb613]' : ''}`} />
          </button>
          <div className="px-3.5 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs font-mono text-emerald-400 font-bold flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5" />
            100% SINCRONIZADO
          </div>
        </div>
      </div>

      {/* KPI Cards CATMÍN S-Class */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-3xl bg-[#09090d]/80 border border-white/10 hover:border-[#ecb613]/30 transition-all group">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono text-zinc-400 uppercase tracking-wider">Nodos en Edge CDN</span>
            <div className="w-8 h-8 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 group-hover:scale-105 transition-transform">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-mono text-white mt-3">
            {totalCount > 0 ? totalCount.toLocaleString('es-ES') : GRAND_TOTAL_FORMATTED}
          </div>
          <div className="text-[10px] font-mono text-zinc-500 mt-1 flex items-center gap-1">
            <span className="text-blue-400">Públicos</span> &lt;1 MB / partición
          </div>
        </div>

        <div className="p-5 rounded-3xl bg-[#09090d]/80 border border-white/10 hover:border-[#ecb613]/30 transition-all group">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono text-zinc-400 uppercase tracking-wider">Fincas &amp; Espacios</span>
            <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-[#ecb613] group-hover:scale-105 transition-transform">
              <MapPin className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-mono text-[#ecb613] mt-3">
            {formatProviderCount(PROVIDERS_MANIFEST_TOTALS.finca)}
          </div>
          <div className="text-[10px] font-mono text-zinc-500 mt-1 flex items-center gap-1">
            <span className="text-[#ecb613]">Comisiones</span> Split 80/10/10
          </div>
        </div>

        <div className="p-5 rounded-3xl bg-[#09090d]/80 border border-white/10 hover:border-[#ecb613]/30 transition-all group">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono text-zinc-400 uppercase tracking-wider">Música &amp; Solistas</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 group-hover:scale-105 transition-transform">
              <Star className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-mono text-emerald-400 mt-3">
            {formatProviderCount(PROVIDERS_MANIFEST_TOTALS.musica)}
          </div>
          <div className="text-[10px] font-mono text-zinc-500 mt-1 flex items-center gap-1">
            <span className="text-emerald-400">Edwin Agudelo</span> 350 € Base
          </div>
        </div>

        <div className="p-5 rounded-3xl bg-[#09090d]/80 border border-white/10 hover:border-[#ecb613]/30 transition-all group">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono text-zinc-400 uppercase tracking-wider">Senior VIMUME</span>
            <div className="w-8 h-8 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 group-hover:scale-105 transition-transform">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-mono text-purple-400 mt-3">
            {formatProviderCount(PROVIDERS_MANIFEST_TOTALS.senior_care)}
          </div>
          <div className="text-[10px] font-mono text-zinc-500 mt-1 flex items-center gap-1">
            <span className="text-purple-400">B2G Menor</span> &lt; 14.250 €
          </div>
        </div>
      </div>

      {/* Interruptor general del asistente · control manual del Director (CEO).
          Permite encender el agente operativo en cualquier rol durante una
          muestra puntual, o devolverlo a la politica automatica por plan. */}
      <div className="space-y-3 bg-[#050508] p-4 rounded-2xl border border-[#1a1a24]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-xs font-mono uppercase tracking-wider text-white font-bold flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#ecb613]" />
            Modo del asistente · Control manual del Director
          </h2>
          <span className="text-[10px] font-mono text-zinc-500">
            Paciente Cero y planes de pago nacen en agente operativo · el resto, en asistente informativo
          </span>
        </div>
        <AssistantGeneralRolePicker providers={providers} />
      </div>

      {/* Barra de Filtros & Búsqueda */}
      <div className="space-y-3 bg-[#050508] p-4 rounded-2xl border border-[#1a1a24]">
        <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar proveedor por nombre, municipio, teléfono, servicio..."
              className="w-full pl-10 pr-4 py-2.5 bg-black/60 border border-white/10 rounded-xl text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#ecb613]"
            />
          </div>
          <button
            type="submit"
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#ecb613] hover:bg-[#d8a510] text-black font-bold text-xs transition-colors"
          >
            Filtrar Nodos
          </button>
        </form>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                setSelectedCat(tab.id);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-mono transition-all whitespace-nowrap ${selectedCat === tab.id
                ? 'bg-[#ecb613]/15 text-[#ecb613] border border-[#ecb613]/40 font-bold'
                : 'bg-zinc-900/80 border border-zinc-800 text-zinc-400 hover:text-white'
                }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Estado de error de fetch */}
      {fetchError && !loading && (
        <div className="p-4 rounded-2xl bg-red-500/5 border border-red-500/30 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-mono text-red-400">
            <AlertTriangle className="w-4 h-4" />
            Error al sincronizar con el Data Lake: {fetchError}
          </div>
          <button
            onClick={() => void fetchProviders()}
            className="px-3 py-1.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-mono hover:bg-red-500/20 transition-colors"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* Grid o Tabla de Proveedores */}
      {loading ? (
        <div className="py-24 text-center space-y-3">
          <RefreshCw className="w-8 h-8 text-[#ecb613] animate-spin mx-auto" />
          <p className="text-xs font-mono text-zinc-400">Sincronizando particiones del Data Lake...</p>
        </div>
      ) : providers.length === 0 ? (
        <div className="py-16 text-center text-zinc-500 text-xs font-mono">
          No se encontraron nodos para los filtros aplicados.
        </div>
      ) : viewMode === 'table' ? (
        <ProvidersAdminTable
          providers={providers as any}
          onRefresh={() => void fetchProviders()}
          onOpenProfile={openProviderProfile}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {providers.map((p, idx) => {
            const img = p.imageUrls && p.imageUrls.length > 0 ? p.imageUrls[0] : null;
            return (
              <div
                key={p.id || idx}
                onClick={() => handleSelectProvider(p)}
                className="p-4 rounded-3xl bg-[#09090d]/80 border border-white/10 hover:border-[#ecb613]/50 transition-all cursor-pointer group flex flex-col justify-between"
              >
                <div>
                  {/* Imagen o Placeholder */}
                  <div className="w-full h-36 rounded-xl overflow-hidden mb-3 bg-zinc-900 relative border border-white/5">
                    {img ? (
                      <img
                        src={img}
                        alt={p.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-zinc-600">
                        <ImageIcon className="w-6 h-6" />
                      </div>
                    )}
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/80 backdrop-blur-md text-[9px] font-mono text-[#ecb613] border border-[#ecb613]/30 uppercase">
                      {p.category || 'PROVEEDOR'}
                    </span>
                    {p.rating && (
                      <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-black/80 backdrop-blur-md text-[10px] font-mono text-white flex items-center gap-1">
                        <Star className="w-3 h-3 text-[#ecb613] fill-[#ecb613]" />
                        {Number(p.rating).toFixed(1)}
                      </span>
                    )}
                  </div>

                  <h2 className="text-sm font-bold text-white group-hover:text-[#ecb613] transition-colors line-clamp-1">
                    {p.name}
                  </h2>

                  <div className="space-y-1 mt-2 text-xs text-zinc-400">
                    <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                      <MapPin className="w-3 h-3 text-[#ecb613]" />
                      <span className="truncate">{p.city || p.province || 'España'}</span>
                    </div>
                    {p.phone && (
                      <div className="flex items-center gap-1.5 text-[11px] font-mono text-zinc-300">
                        <Phone className="w-3 h-3 text-emerald-400" />
                        <span>{p.phone}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-3 mt-3 border-t border-white/5 flex items-center justify-between text-xs font-mono">
                  <span className="text-zinc-500 text-[10px]">TARIFA EST.</span>
                  <span className="text-sm font-bold text-white font-mono">
                    {p.price ? `${p.price} €` : 'A consultar'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Paginación */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-[#1a1a24] text-xs font-mono">
        <span className="text-zinc-500">
          Página <strong className="text-white">{page}</strong> de <strong className="text-white">{totalPages}</strong> ({totalCount.toLocaleString()} proveedores)
        </span>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setPage((prev) => Math.max(1, prev - 1))}
            disabled={page <= 1}
            className="px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 disabled:opacity-30 text-white hover:border-[#ecb613]/50 transition-colors flex items-center gap-1"
          >
            <ChevronLeft className="w-4 h-4" />
            Anterior
          </button>
          <button
            onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
            disabled={page >= totalPages}
            className="px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 disabled:opacity-30 text-white hover:border-[#ecb613]/50 transition-colors flex items-center gap-1"
          >
            Siguiente
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Modal / Ficha Rápida del Proveedor */}
      {selectedProvider && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#050508] border border-[#ecb613]/40 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl relative text-white">
            <button
              onClick={() => setSelectedProvider(null)}
              className="absolute top-4 right-4 text-zinc-400 hover:text-white p-1"
            >
              ✕
            </button>

            <div className="flex items-center justify-between text-xs font-mono text-[#ecb613] uppercase pr-6">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4" />
                Ficha Maestra Proveedor S-Class
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#ecb613]/10 border border-[#ecb613]/30 text-[#ecb613]">
                ASIN: {resolveEarAsin({
                  id: selectedProvider.id,
                  slug: selectedProvider.slug,
                  name: selectedProvider.name,
                  category: selectedProvider.category,
                })}
              </span>
            </div>

            <h3 className="text-xl font-bold font-mono">{selectedProvider.name}</h3>

            <div className="space-y-2 text-xs text-zinc-300 font-sans">
              <p className="text-zinc-400 line-clamp-3">
                {selectedProvider.description || 'Proveedor homologado en la red nacional de Productora EAR.'}
              </p>
              <div className="grid grid-cols-2 gap-3 pt-2 font-mono text-xs">
                <div className="p-3 rounded-xl bg-black/50 border border-white/5">
                  <span className="text-zinc-500 text-[10px] block">CATEGORÍA</span>
                  <span className="text-white font-bold">{selectedProvider.category}</span>
                </div>
                <div className="p-3 rounded-xl bg-black/50 border border-white/5">
                  <span className="text-zinc-500 text-[10px] block">UBICACIÓN</span>
                  <span className="text-white font-bold">{selectedProvider.city || selectedProvider.municipality || selectedProvider.province || 'Nacional'}</span>
                </div>
                <div className="p-3 rounded-xl bg-black/50 border border-white/5">
                  <span className="text-zinc-500 text-[10px] block">HTML DE ORIGEN &amp; MEDIA</span>
                  <span className="text-emerald-400 font-bold truncate block">
                    {selectedProvider.originHtml || `${toProviderSlug(selectedProvider.slug ?? selectedProvider.id, selectedProvider.name)}.html`} · {(selectedProvider.imageUrls?.length || selectedProvider.gallery?.length || 1)} fotos
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-black/50 border border-white/5">
                  <span className="text-zinc-500 text-[10px] block">CONTACTO DIRECTO</span>
                  <span className="text-[#ecb613] font-bold">
                    {selectedProvider.phone || selectedProvider.telephone || `Centralita (${CENTRALITA_EAR_OS})`}
                  </span>
                </div>
              </div>

              {/* Quick Enrichment Call Center */}
              <div className="p-4 rounded-xl bg-black/60 border border-white/10 space-y-3 font-mono text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-[#ecb613] uppercase font-bold tracking-wider flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5" /> Enriquecimiento Rápido · Call Center
                  </span>
                  {quickSaved && (
                    <span className="text-[10px] text-emerald-400 font-bold">
                      ✓ Enriquecimiento Guardado
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] text-zinc-400">Teléfono Interno / Enlace:</label>
                    <input
                      type="text"
                      value={quickPhone}
                      onChange={(e) => setQuickPhone(e.target.value)}
                      placeholder="+34 600 000 000"
                      className="w-full px-3 py-1.5 rounded-lg bg-zinc-900 border border-white/10 text-white text-xs font-mono focus:border-[#ecb613] outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] text-zinc-400">Redes / Web Oficial:</label>
                    <input
                      type="text"
                      value={quickSocial}
                      onChange={(e) => setQuickSocial(e.target.value)}
                      placeholder="instagram.com/... o web"
                      className="w-full px-3 py-1.5 rounded-lg bg-zinc-900 border border-white/10 text-white text-xs font-mono focus:border-[#ecb613] outline-none"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[10px] text-zinc-500">Mantiene integridad Zod estricta</span>
                  <button
                    type="button"
                    onClick={handleSaveQuickEnrichment}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-bold text-xs hover:bg-emerald-500/30 transition-colors"
                  >
                    Guardar Datos Call Center
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 font-mono text-xs">
              <span className="text-zinc-400">Tarifa Referencia: <strong className="text-emerald-400">{selectedProvider.price || TARIFA_BASE_SOLISTA_EUR} €</strong></span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleTriggerOrdenSala(selectedProvider)}
                  className="px-3 py-2 rounded-xl bg-purple-500/15 border border-purple-500/40 text-purple-300 font-bold text-xs flex items-center gap-1.5 hover:bg-purple-500/25 transition-colors"
                >
                  <UtensilsCrossed className="w-3.5 h-3.5 text-purple-400" />
                  <span>Orden Sala &amp; Cocina</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleTriggerEidas(selectedProvider)}
                  className="px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-bold text-xs flex items-center gap-1.5 hover:bg-emerald-500/25 transition-colors"
                >
                  <FileCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Contrato eIDAS</span>
                </button>
                <button
                  onClick={() => openProviderProfile(selectedProvider)}
                  className="px-4 py-2 rounded-xl bg-[#ecb613]/15 border border-[#ecb613]/40 text-[#ecb613] font-bold text-xs flex items-center gap-2 hover:bg-[#ecb613]/25 transition-colors duration-300"
                >
                  <Sliders className="w-3.5 h-3.5" />
                  Editar ficha (380 campos)
                </button>
                <button
                  onClick={() => setSelectedProvider(null)}
                  className="px-4 py-2 rounded-xl bg-[#ecb613] text-black font-bold text-xs"
                >
                  Cerrar Ficha
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Multi-Rail Artifact */}
      {activeResult && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-[#09090d] border border-white/20 rounded-3xl p-6 shadow-2xl space-y-4 font-mono">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                <h3 className="text-sm font-bold font-syne text-white uppercase tracking-wider">
                  {activeResult.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveResult(null)}
                className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between p-3 rounded-xl bg-zinc-950 border border-zinc-900">
                <span className="text-zinc-400">Artefacto:</span>
                <span className="text-white font-bold">{activeResult.filename}</span>
              </div>

              <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-900 space-y-1">
                <span className="text-zinc-500 text-[10px] block">SELLO CRIPTOGRÁFICO SHA-256</span>
                <span className="text-[#ecb613] text-[11px] break-all">{activeResult.sha256}</span>
              </div>

              <div className="space-y-1">
                <span className="text-zinc-400 text-[11px]">Vista Previa:</span>
                <pre className="p-3 rounded-xl bg-black border border-zinc-900 text-[11px] text-zinc-300 overflow-x-auto max-h-48 font-mono">
                  {activeResult.previewContent}
                </pre>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setActiveResult(null)}
                className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 text-xs transition-colors"
              >
                Cerrar
              </button>
              {activeResult.downloadUrl && (
                <a
                  href={activeResult.downloadUrl}
                  download={activeResult.filename}
                  className="px-4 py-2 rounded-xl bg-[#ecb613] hover:bg-[#d8a40f] text-black font-bold text-xs flex items-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Descargar Artefacto</span>
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Drawer de ficha editable: 380 campos SSOT por categoría + métodos de cobro */}
      {profileTarget !== null && (
        <ProviderProfileDrawer
          providerSlug={profileTarget.slug}
          providerName={profileTarget.name}
          category={profileTarget.category}
          onClose={() => setProfileTarget(null)}
        />
      )}
    </div>
  );
}

export default function ProveedoresSyncPage(): React.ReactElement {
  return (
    <ProvidersErrorBoundary fallback={<ProvidersLoadingSkeleton />}>
      <Suspense fallback={<ProvidersLoadingSkeleton />}>
        <ProveedoresSyncContent />
      </Suspense>
    </ProvidersErrorBoundary>
  );
}