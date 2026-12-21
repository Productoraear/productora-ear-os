"use client";

import React, { useState, useMemo, Suspense, Component, ReactNode, ErrorInfo } from 'react';
import Link from 'next/link';
import {
  Compass,
  Flame,
  CheckCircle2,
  Clock,
  MousePointerClick,
  Sparkles,
  ShieldCheck,
  Search,
  ExternalLink,
  Layers,
  ArrowUpRight,
  AlertTriangle,
  RefreshCw
} from 'lucide-react';

interface JourneyItem {
  id: string;
  query: string;
  temperature: 'FIRE' | 'HOT' | 'WARM';
  efficiency: number;
  clicks: number;
  timeSeconds: number;
  neuralJourney: boolean;
  priceLock: string;
}

const JOURNEYS: JourneyItem[] = [
  { id: 'sim-1-mariachi-edwin-directo', query: 'edwin agudelo madrid', temperature: 'FIRE', efficiency: 100, clicks: 3, timeSeconds: 33.0, neuralJourney: true, priceLock: '100 € LOCKED' },
  { id: 'sim-2-mariachi-urgente-hoy', query: 'mariachi urgente madrid hoy', temperature: 'FIRE', efficiency: 100, clicks: 3, timeSeconds: 33.0, neuralJourney: true, priceLock: '100 € LOCKED' },
  { id: 'sim-3-mariachi-madrid-precio', query: 'precio mariachi madrid', temperature: 'HOT', efficiency: 100, clicks: 3, timeSeconds: 34.2, neuralJourney: true, priceLock: '100 € LOCKED' },
  { id: 'sim-4-solista-boda-toledo', query: 'cantante solista boda toledo', temperature: 'FIRE', efficiency: 100, clicks: 2, timeSeconds: 28.5, neuralJourney: true, priceLock: '100 € LOCKED' },
  { id: 'sim-5-sonido-bose-f1-alquiler', query: 'alquiler bose f1 812 toledo', temperature: 'HOT', efficiency: 100, clicks: 3, timeSeconds: 38.0, neuralJourney: true, priceLock: '100 € LOCKED' },
  { id: 'sim-6-finca-boda-sin-limite-db', query: 'finca para boda toledo musica en vivo', temperature: 'HOT', efficiency: 100, clicks: 3, timeSeconds: 41.5, neuralJourney: true, priceLock: '100 € LOCKED' },
  { id: 'sim-7-b2g-licitacion-menor-toledo', query: 'concierto fiestas patronales ayuntamiento mentrida', temperature: 'FIRE', efficiency: 100, clicks: 2, timeSeconds: 22.0, neuralJourney: true, priceLock: 'ART. 118 LCSP' },
  { id: 'sim-8-vimume-residencia-terapia', query: 'musica estimulacion cognitiva mayores madrid', temperature: 'HOT', efficiency: 100, clicks: 3, timeSeconds: 36.4, neuralJourney: true, priceLock: 'GALA 350 €' },
  { id: 'sim-9-mariachi-monumental-boda', query: 'mariachi monumental 10 musicos madrid', temperature: 'FIRE', efficiency: 100, clicks: 3, timeSeconds: 32.0, neuralJourney: true, priceLock: '100 € LOCKED' },
  { id: 'sim-10-dj-boda-sonido-directo', query: 'dj y sonido profesional boda navalcarnero', temperature: 'HOT', efficiency: 100, clicks: 3, timeSeconds: 35.8, neuralJourney: true, priceLock: '100 € LOCKED' }
];

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class JourneyErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    if (typeof console !== 'undefined') {
      console.error('[JourneyHeatmap ErrorBoundary]', error, errorInfo);
    }
  }

  handleReset = (): void => {
    this.setState({ hasError: false, error: null });
  };

  render(): ReactNode {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }
      return (
        <div className="max-w-3xl mx-auto p-6 rounded-3xl bg-[#09090d]/80 border border-red-900/40">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-950/40 border border-red-800 flex items-center justify-center text-red-400 shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="flex-1">
              <h2 className="text-sm font-bold font-syne text-white uppercase tracking-tight">
                Error en Journey Heatmap
              </h2>
              <p className="text-xs font-mono text-zinc-400 mt-1">
                {this.state.error?.message ?? 'Error desconocido al renderizar el módulo.'}
              </p>
              <button
                onClick={this.handleReset}
                className="mt-3 px-3 py-1.5 rounded-lg bg-[#FFEEC8]/10 border border-[#FFEEC8]/40 text-[11px] font-mono text-[#FFEEC8] hover:bg-[#FFEEC8]/20 flex items-center gap-2 transition-all font-bold"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Reintentar
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function JourneySkeleton(): ReactNode {
  return (
    <div className="space-y-6 max-w-7xl mx-auto font-sans animate-pulse">
      <div className="h-4 w-64 bg-white/5 rounded" />
      <div className="h-10 w-96 bg-white/5 rounded" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map(i => (
          <div key={i} className="p-5 rounded-3xl bg-[#09090d]/80 border border-white/10 h-32" />
        ))}
      </div>
      <div className="h-12 w-full bg-white/5 rounded-xl" />
      <div className="rounded-3xl bg-[#09090d]/80 border border-white/10 h-96" />
    </div>
  );
}

function JourneyHeatmapContent(): ReactNode {
  const [filterTemp, setFilterTemp] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  const filteredJourneys = useMemo(() => {
    return JOURNEYS.filter(j => {
      if (filterTemp !== 'ALL' && j.temperature !== filterTemp) return false;
      if (search && !j.query.toLowerCase().includes(search.toLowerCase()) && !j.id.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  }, [filterTemp, search]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto font-sans">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs font-mono text-zinc-500">
        <Link href="/admin" className="hover:text-zinc-300 transition-colors">Admin</Link>
        <span>/</span>
        <span>IA &amp; GPU</span>
        <span>/</span>
        <span className="text-[#FFEEC8]">Journey Heatmap UX</span>
      </div>

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <h1 className="text-2xl sm:text-3xl font-bold font-syne tracking-tight text-white uppercase">
              CUSTOMER JOURNEY HEATMAP S-CLASS
            </h1>
            <span className="px-2 py-0.5 rounded border border-[#FFEEC8]/40 bg-[#FFEEC8]/10 text-[10px] font-mono font-bold uppercase text-[#FFEEC8]">
              SIMULADOR / PROYECCIÓN
            </span>
          </div>
          <p className="text-xs font-mono text-zinc-400 mt-1">
            Validación de la regla de oro: Leads HOT capturados en <span className="text-[#FFEEC8]">≤3 clics y ≤45 segundos</span> con depósito Price-Lock SHA-256
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="/admin/journey-heatmap"
            className="px-4 py-2 rounded-xl bg-[#FFEEC8]/10 border border-[#FFEEC8]/40 text-xs font-mono text-[#FFEEC8] hover:bg-[#FFEEC8]/20 flex items-center gap-2 transition-all font-bold shadow-[0_0_15px_rgba(236,182,19,0.15)]"
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
            Reporte Dinámico (58 Tests)
          </a>
        </div>
      </div>

      {/* KPI Cards CATMÍN S-Class */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-3xl bg-[#09090d]/80 border border-white/10 hover:border-[#FFEEC8]/30 transition-all group">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono text-zinc-400 uppercase tracking-wider">Score Eficiencia</span>
            <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-[#FFEEC8] group-hover:scale-105 transition-transform">
              <Sparkles className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-mono text-[#FFEEC8] mt-3">
            100%
          </div>
          <div className="text-[10px] font-mono text-zinc-500 mt-1 flex items-center gap-1">
            <span className="text-[#FFEEC8]">Promedio</span> ponderado
          </div>
        </div>

        <div className="p-5 rounded-3xl bg-[#09090d]/80 border border-white/10 hover:border-[#FFEEC8]/30 transition-all group">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono text-zinc-400 uppercase tracking-wider">Golden Path Pass</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 group-hover:scale-105 transition-transform">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-mono text-emerald-400 mt-3">
            100%
          </div>
          <div className="text-[10px] font-mono text-zinc-500 mt-1 flex items-center gap-1">
            <span className="text-emerald-400">Leads HOT</span> ≤3 clics y ≤45s
          </div>
        </div>

        <div className="p-5 rounded-3xl bg-[#09090d]/80 border border-white/10 hover:border-[#FFEEC8]/30 transition-all group">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono text-zinc-400 uppercase tracking-wider">Simulaciones Auditadas</span>
            <div className="w-8 h-8 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 group-hover:scale-105 transition-transform">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-mono text-white mt-3">
            58 Tests
          </div>
          <div className="text-[10px] font-mono text-zinc-500 mt-1 flex items-center gap-1">
            <span className="text-blue-400">Casos reales</span> evaluados
          </div>
        </div>

        <div className="p-5 rounded-3xl bg-[#09090d]/80 border border-white/10 hover:border-[#FFEEC8]/30 transition-all group">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono text-zinc-400 uppercase tracking-wider">Neural Journey Pass</span>
            <div className="w-8 h-8 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400 group-hover:scale-105 transition-transform">
              <Compass className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-mono text-cyan-400 mt-3">
            100%
          </div>
          <div className="text-[10px] font-mono text-zinc-500 mt-1 flex items-center gap-1">
            <span className="text-cyan-400">Túnel activo</span> en todos los leads
          </div>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Buscar por intención o ID..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full bg-[#050508] border border-[#1a1a24] rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#FFEEC8]/50 font-mono"
          />
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto text-xs font-mono">
          {(['ALL', 'FIRE', 'HOT'] as const).map(t => (
            <button
              key={t}
              onClick={() => setFilterTemp(t)}
              className={`px-3 py-1.5 rounded-lg border transition-colors ${filterTemp === t
                ? 'bg-[#FFEEC8] text-black border-[#FFEEC8] font-bold'
                : 'bg-[#050508] text-zinc-400 border-[#1a1a24] hover:text-white'
                }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Performance Matrix Table */}
      <div className="rounded-3xl bg-[#09090d]/80 border border-white/10 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse font-mono text-xs">
            <thead>
              <tr className="border-b border-[#1a1a24] bg-black/40 text-zinc-500 uppercase">
                <th className="py-3 px-4">ID Viaje</th>
                <th className="py-3 px-4">Intención / Búsqueda</th>
                <th className="py-3 px-4 text-center">Temperatura</th>
                <th className="py-3 px-4 text-center">Eficiencia</th>
                <th className="py-3 px-4 text-center">Clics</th>
                <th className="py-3 px-4 text-right">Tiempo</th>
                <th className="py-3 px-4 text-center">Neural Journey</th>
                <th className="py-3 px-4 text-center">Stripe Price-Lock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1a1a24]">
              {filteredJourneys.map(j => (
                <tr key={j.id} className="hover:bg-white/[0.02] transition-colors">
                  <td className="py-3 px-4 text-zinc-500 text-[11px]">{j.id}</td>
                  <td className="py-3 px-4 text-white font-sans font-medium text-xs">{j.query}</td>
                  <td className="py-3 px-4 text-center">
                    <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold border ${j.temperature === 'FIRE'
                      ? 'bg-red-950/40 text-red-400 border-red-800'
                      : 'bg-amber-950/40 text-amber-400 border-amber-800'
                      }`}>
                      {j.temperature}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-center text-emerald-400 font-bold">{j.efficiency}%</td>
                  <td className="py-3 px-4 text-center text-emerald-400 font-bold">{j.clicks} clics</td>
                  <td className="py-3 px-4 text-right text-zinc-400">{j.timeSeconds.toFixed(1)}s</td>
                  <td className="py-3 px-4 text-center">
                    <span className="text-emerald-400 font-bold text-[11px]">● ACTIVO</span>
                  </td>
                  <td className="py-3 px-4 text-center">
                    <span className="text-[#FFEEC8] font-bold bg-[#FFEEC8]/10 border border-[#FFEEC8]/30 px-2 py-0.5 rounded text-[10px]">
                      {j.priceLock}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default function JourneyHeatmapAdminPage(): ReactNode {
  return (
    <JourneyErrorBoundary>
      <Suspense fallback={<JourneySkeleton />}>
        <JourneyHeatmapContent />
      </Suspense>
    </JourneyErrorBoundary>
  );
}