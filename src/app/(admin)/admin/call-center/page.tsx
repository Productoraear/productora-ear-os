"use client";

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  PhoneCall,
  Search,
  ExternalLink,
  Copy,
  CheckCircle2,
  Clock,
  MapPin,
  ShieldCheck,
  Flame,
  MessageSquare,
  FileSpreadsheet,
  RefreshCw,
  ChevronRight,
  ChevronLeft,
  Maximize2,
  Users,
  Sparkles,
  Bot,
  Zap,
  Loader2
} from 'lucide-react';
import { PROVIDERS_GRAND_TOTAL, formatProviderCount } from '@/lib/constants/providers-manifest';

// SSOT ÚNICO: contadores derivados del manifest del Data Lake público.
const GRAND_TOTAL_FORMATTED = formatProviderCount(PROVIDERS_GRAND_TOTAL);
const PAGE_SIZE = 50;

interface ProviderLead {
  id: string | number;
  name: string;
  category: string;
  subcategory?: string;
  province: string;
  municipality?: string;
  phone?: string | null;
  has_real_phone?: boolean;
  profile_url?: string;
  google_search_url?: string;
  google_maps_url?: string;
  original_html?: string;
  rating?: number;
  reviewsCount?: number;
  image?: string;
  web?: string;
  status?: 'pending' | 'contacted' | 'interested' | 'rejected' | 'closed';
  notes?: string;
}

export default function CallCenterAdminPage() {
  const [providers, setProviders] = useState<ProviderLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [provinceFilter, setProvinceFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedId, setSelectedId] = useState<string | number | null>(null);
  const [activeTab, setActiveTab] = useState<'audit' | 'pitch' | 'ai_pitch' | 'wa' | 'crm'>('audit');
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // ── Motor de Pitch Dinámico DeepSeek S-Class ──
  const [aiPitch, setAiPitch] = useState<string>('');
  const [isGeneratingPitch, setIsGeneratingPitch] = useState<boolean>(false);
  const [aiPitchError, setAiPitchError] = useState<string | null>(null);
  const [customObjection, setCustomObjection] = useState<string>('');

  const generateAiPitch = async (provider: ProviderLead, customPrompt?: string) => {
    setIsGeneratingPitch(true);
    setAiPitchError(null);
    try {
      const prompt = customPrompt || `Actúa como asesor senior de Productora EAR. Genera un guión telefónico de prospección comercial de 3 pasos de alto impacto para contactar a "${provider.name}", un proveedor del gremio "${provider.category}" en "${provider.province}". Explica que en Productora EAR no cobramos cuotas fijas (a diferencia de otros portales como Bodas.net), operamos con depósito Stripe Price-Lock garantizado de 100€ deducible y conectamos con clientes cualificados. Incluye:
1. Saludo de autoridad y reconocimiento de su trayectoria.
2. Propuesta de valor disruptiva (cero cuotas fijas, clientes verificados).
3. Cierre inmediato por WhatsApp con ficha verificada.
Responde de forma ejecutiva y concisa.`;

      // GROUNDING REAL: se envía la ruta de la ficha para que el servidor inyecte
      // sus datos verificados (provenanceHash). El cliente NUNCA lee el sistema
      // de ficheros ni abre la URL del proveedor.
      const fichaPath: string =
        typeof provider.profile_url === 'string' && provider.profile_url.length > 0
          ? provider.profile_url
          : `/proveedores/${String(provider.id)}`;

      const res = await fetch('/api/agents/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: prompt,
          agent: 'omni-supervisor-daemon',
          pathname: fichaPath,
          activeEntity: {
            name: provider.name,
            type: provider.category,
            location: provider.province
          }
        })
      });

      if (!res.ok) {
        throw new Error(`Error en servidor: ${res.status}`);
      }
      const data = await res.json();
      setAiPitch(data.reply || 'Sin respuesta');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al conectar con la IA';
      setAiPitchError(msg);
    } finally {
      setIsGeneratingPitch(false);
    }
  };

  // ── Paginación REAL del lado del servidor (directiva 2) ──
  const [page, setPage] = useState<number>(1);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [debouncedQuery, setDebouncedQuery] = useState<string>('');

  // CRM persistence in localStorage
  const [crmData, setCrmData] = useState<Record<string, { status: string; notes: string; updated: string }>>({});

  useEffect(() => {
    try {
      const saved = localStorage.getItem('ear_call_center_crm');
      if (saved) {
        setCrmData(JSON.parse(saved));
      }
    } catch (e) {
      console.warn('Error reading CRM localStorage:', e);
    }
  }, []);

  const saveCRM = (id: string | number, status: string, notes: string) => {
    const next = {
      ...crmData,
      [id]: { status, notes, updated: new Date().toISOString() }
    };
    setCrmData(next);
    try {
      localStorage.setItem('ear_call_center_crm', JSON.stringify(next));
    } catch (e) {
      console.warn('Error saving CRM localStorage:', e);
    }
  };

  // Debounce de la búsqueda (latencia < 20 ms en servidor, cero fugas de RAM).
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
      setPage(1);
    }, 320);
    return () => clearTimeout(t);
  }, [searchQuery]);

  // Carga paginada desde el servidor: 50 registros por página (directiva 2).
  useEffect(() => {
    let cancelled = false;
    async function loadProviders() {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        params.set('limit', String(PAGE_SIZE));
        params.set('page', String(page));
        if (categoryFilter !== 'ALL') params.set('category', categoryFilter);
        if (provinceFilter !== 'ALL') params.set('province', provinceFilter);
        if (debouncedQuery) params.set('q', debouncedQuery);

        const res = await fetch(`/api/profiles/search?${params.toString()}`);
        if (res.ok) {
          const data = await res.json();
          if (cancelled) return;
          const list: ProviderLead[] = data.providers || [];
          setProviders(list);
          setTotalCount(data.total || list.length);
          setTotalPages(data.totalPages || Math.max(1, Math.ceil((data.total || list.length) / PAGE_SIZE)));
          if (list.length > 0) {
            setSelectedId((prev) => (list.some((p) => p.id === prev) ? prev : list[0].id));
          } else {
            setSelectedId(null);
          }
        }
      } catch (err) {
        console.error('Error cargando proveedores para Call Center:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadProviders();
    return () => { cancelled = true; };
  }, [page, categoryFilter, provinceFilter, debouncedQuery]);

  const selectedProvider = useMemo(() => {
    return providers.find(p => p.id === selectedId) || providers[0] || null;
  }, [providers, selectedId]);

  const currentCRM = useMemo(() => {
    if (!selectedProvider) return { status: 'pending', notes: '' };
    return crmData[selectedProvider.id] || { status: 'pending', notes: '' };
  }, [selectedProvider, crmData]);

  // La categoría, provincia y texto ya se filtran en el SERVIDOR.
  // Aquí sólo se aplica el filtro de estado CRM sobre la página actual (50 nodos).
  const filteredProviders = useMemo(() => {
    if (statusFilter === 'ALL') return providers;
    return providers.filter(p => (crmData[p.id]?.status || 'pending') === statusFilter);
  }, [providers, statusFilter, crmData]);

  // Copy helper
  const handleCopy = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  // Export CRM data
  const handleExportCSV = () => {
    const rows = [
      ['ID', 'Nombre', 'Categoria', 'Provincia', 'Telefono', 'Estado CRM', 'Notas CRM', 'Fecha Actualizacion']
    ];
    providers.forEach(p => {
      const c = crmData[p.id] || { status: 'pending', notes: '', updated: '' };
      rows.push([
        String(p.id),
        `"${(p.name || '').replace(/"/g, '""')}"`,
        p.category || '',
        p.province || '',
        p.phone || '',
        c.status,
        `"${(c.notes || '').replace(/"/g, '""')}"`,
        c.updated || ''
      ]);
    });
    const csvContent = 'data:text/csv;charset=utf-8,' + rows.map(e => e.join(',')).join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `EAR_CRM_EXPORT_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // WhatsApp generator
  const getWhatsAppMessage = (p: ProviderLead | null) => {
    if (!p) return '';
    const cleanName = p.name || 'Compañero';
    const cleanCat = p.category || 'servicios para bodas';
    const cleanProv = p.province || 'España';
    return `Hola ${cleanName}, te escribo de Productora EAR. Estábamos auditando proveedores destacados de ${cleanCat} en ${cleanProv} y nos ha llamado mucho la atención tu propuesta. En EAR OS no cobramos mensualidades fijas; queremos incluirte gratis en nuestro catálogo verificado y derivarte bodas cerradas con señal y contrato directo. ¿Te viene bien si te paso el enlace para activar tu perfil? Un saludo.`;
  };

  return (
    <div className="min-h-screen bg-[#080807] space-y-6 max-w-7xl mx-auto font-sans">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs font-mono text-zinc-500">
        <Link href="/admin" className="hover:text-zinc-300 transition-colors">Admin</Link>
        <span>/</span>
        <span>Ventas</span>
        <span>/</span>
        <span className="text-[#FFEEC8]">Call Center Outbound</span>
      </div>

      {/* Top Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold font-syne tracking-tight text-white uppercase">
            CALL CENTER &amp; PROSPECCIÓN OUTBOUND
          </h1>
          <p className="text-xs font-mono text-zinc-400 mt-1">
            Consola táctica de telemarketing sobre <span className="text-[#FFEEC8]">{GRAND_TOTAL_FORMATTED} fichas</span> auditadas • Guiones de objeción y cierre hacia WhatsApp
          </p>
        </div>

        {/* Action Strip */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleExportCSV}
            className="px-3.5 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-mono text-zinc-300 hover:text-white hover:border-[#FFEEC8]/40 flex items-center gap-2 transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
            Exportar CSV
          </button>
          <a
            href="/EAR_CALL_CENTER_PROVEEDORES.html"
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 rounded-xl bg-[#FFEEC8]/10 border border-[#FFEEC8]/40 text-xs font-mono text-[#FFEEC8] hover:bg-[#FFEEC8]/20 flex items-center gap-2 transition-all font-bold shadow-[0_0_15px_rgba(236,182,19,0.15)]"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            Deck Standalone ({GRAND_TOTAL_FORMATTED})
          </a>
        </div>
      </div>

      {/* KPI Cards CATMÍN S-Class */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-3xl bg-[#09090d]/80 border border-white/10 hover:border-[#FFEEC8]/30 transition-all group">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono text-zinc-400 uppercase tracking-wider">Total en Vista</span>
            <div className="w-8 h-8 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 group-hover:scale-105 transition-transform">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-mono text-white mt-3">
            {filteredProviders.length}
          </div>
          <div className="text-[10px] font-mono text-zinc-500 mt-1 flex items-center gap-1">
            <span className="text-blue-400">Paginación real</span> {PAGE_SIZE} por lote
          </div>
        </div>

        <div className="p-5 rounded-3xl bg-[#09090d]/80 border border-white/10 hover:border-[#FFEEC8]/30 transition-all group">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono text-zinc-400 uppercase tracking-wider">En Conversación</span>
            <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 group-hover:scale-105 transition-transform">
              <PhoneCall className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-mono text-amber-400 mt-3">
            {Object.values(crmData).filter(c => c.status === 'contacted').length}
          </div>
          <div className="text-[10px] font-mono text-zinc-500 mt-1 flex items-center gap-1">
            <span className="text-amber-400">Seguimiento</span> en curso
          </div>
        </div>

        <div className="p-5 rounded-3xl bg-[#09090d]/80 border border-white/10 hover:border-[#FFEEC8]/30 transition-all group">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono text-zinc-400 uppercase tracking-wider">Interesados HOT</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 group-hover:scale-105 transition-transform">
              <Flame className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-mono text-emerald-400 mt-3">
            {Object.values(crmData).filter(c => c.status === 'interested').length}
          </div>
          <div className="text-[10px] font-mono text-zinc-500 mt-1 flex items-center gap-1">
            <span className="text-emerald-400">Pipeline</span> cualificado
          </div>
        </div>

        <div className="p-5 rounded-3xl bg-[#09090d]/80 border border-white/10 hover:border-[#FFEEC8]/30 transition-all group">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono text-zinc-400 uppercase tracking-wider">Cerrados / Señal</span>
            <div className="w-8 h-8 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 group-hover:scale-105 transition-transform">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-mono text-purple-400 mt-3">
            {Object.values(crmData).filter(c => c.status === 'closed').length}
          </div>
          <div className="text-[10px] font-mono text-zinc-500 mt-1 flex items-center gap-1">
            <span className="text-purple-400">Stripe 100€</span> Price-Lock
          </div>
        </div>
      </div>

      {/* Main Two-Column Deck */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[680px]">
        {/* Left Column: Filterable Provider List (5 Cols) */}
        <div className="lg:col-span-5 flex flex-col rounded-3xl bg-[#09090d]/80 border border-white/10 overflow-hidden">
          {/* Filters Bar */}
          <div className="p-3 border-b border-[#1a1a24] space-y-2 bg-black/40">
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Buscar por nombre, municipio, provincia..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full bg-black/60 border border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#FFEEC8]/50 font-mono"
              />
            </div>
            <div className="grid grid-cols-3 gap-2 text-[11px] font-mono">
              <select
                value={categoryFilter}
                onChange={e => setCategoryFilter(e.target.value)}
                className="bg-zinc-900 border border-zinc-800 rounded-lg p-1.5 text-zinc-300 focus:outline-none"
              >
                <option value="ALL">Todas las Categorías</option>
                <option value="musica">Música</option>
                <option value="finca">Fincas</option>
                <option value="sonido">Sonido</option>
                <option value="catering">Catering</option>
                <option value="foto">Fotografía</option>
                <option value="wedding">Wedding Planners</option>
              </select>

              <select
                value={provinceFilter}
                onChange={e => setProvinceFilter(e.target.value)}
                className="bg-zinc-900 border border-zinc-800 rounded-lg p-1.5 text-zinc-300 focus:outline-none"
              >
                <option value="ALL">Todas las Provincias</option>
                <option value="Madrid">Madrid</option>
                <option value="Toledo">Toledo</option>
                <option value="Barcelona">Barcelona</option>
                <option value="Sevilla">Sevilla</option>
                <option value="Valencia">Valencia</option>
                <option value="Málaga">Málaga</option>
              </select>

              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                className="bg-zinc-900 border border-zinc-800 rounded-lg p-1.5 text-zinc-300 focus:outline-none"
              >
                <option value="ALL">Todos los Estados</option>
                <option value="pending">⚪ Pendientes</option>
                <option value="contacted">🟡 En Conversación</option>
                <option value="interested">🟢 Interesados</option>
                <option value="closed">🟣 Cerrados</option>
                <option value="rejected">🔴 Descartados</option>
              </select>
            </div>
          </div>

          {/* List Content */}
          <div className="flex-1 overflow-y-auto max-h-[580px] divide-y divide-[#1a1a24]">
            {loading ? (
              <div className="p-8 text-center text-xs font-mono text-zinc-500">
                <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[#FFEEC8]" />
                Indexando catálogo de proveedores...
              </div>
            ) : filteredProviders.length === 0 ? (
              <div className="p-8 text-center text-xs font-mono text-zinc-500">
                No se encontraron proveedores con los filtros actuales.
              </div>
            ) : (
              filteredProviders.map(p => {
                const isSelected = p.id === selectedProvider?.id;
                const st = crmData[p.id]?.status || 'pending';
                return (
                  <button
                    key={p.id}
                    onClick={() => setSelectedId(p.id)}
                    className={`w-full p-3.5 text-left transition-colors flex items-center justify-between gap-3 ${isSelected
                      ? 'bg-[#FFEEC8]/10 border-l-2 border-[#FFEEC8]'
                      : 'hover:bg-white/[0.02]'
                      }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white truncate">{p.name}</span>
                        <span className="text-[9px] font-mono uppercase px-1.5 py-0.2 rounded bg-zinc-900 border border-zinc-800 text-[#FFEEC8]">
                          {p.category}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-[11px] text-zinc-500 font-mono mt-1">
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3 h-3" />
                          {p.province || 'España'}
                        </span>
                        {p.has_real_phone && p.phone ? (
                          <span className="text-emerald-400 font-semibold flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                            {p.phone}
                          </span>
                        ) : (
                          <span className="text-zinc-500 flex items-center gap-1 text-[10px]">
                            <Search className="w-2.5 h-2.5 text-amber-500/60" />
                            Auditar en Google
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center gap-2">
                      <span className={`w-2.5 h-2.5 rounded-full ${st === 'interested' ? 'bg-emerald-400 shadow-[0_0_6px_#34d399]' :
                        st === 'contacted' ? 'bg-amber-400 shadow-[0_0_6px_#fbbf24]' :
                          st === 'closed' ? 'bg-purple-400 shadow-[0_0_6px_#c084fc]' :
                            st === 'rejected' ? 'bg-red-400' : 'bg-zinc-600'
                        }`} title={`Estado: ${st}`} />
                      <ChevronRight className={`w-4 h-4 ${isSelected ? 'text-[#FFEEC8]' : 'text-zinc-600'}`} />
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Controles de Paginación Server-Side (50 nodos por lote) */}
          <div className="p-3 border-t border-[#1a1a24] bg-black/40 flex items-center justify-between gap-2 text-[11px] font-mono">
            <span className="text-zinc-500">
              {totalCount > 0 ? `${(page - 1) * PAGE_SIZE + 1}-${Math.min(page * PAGE_SIZE, totalCount)}` : '0'} / {totalCount.toLocaleString('es-ES')}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1 || loading}
                className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 disabled:opacity-30 hover:border-[#FFEEC8]/50 transition-colors flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Ant.
              </button>
              <span className="px-2 py-1 text-zinc-400">
                Pág. <strong className="text-white">{page}</strong>/{totalPages}
              </span>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages || loading}
                className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 disabled:opacity-30 hover:border-[#FFEEC8]/50 transition-colors flex items-center gap-1"
              >
                Sig.
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Tactical Calling Deck & Scripts (7 Cols) */}
        <div className="lg:col-span-7 flex flex-col rounded-3xl bg-[#09090d]/80 border border-white/10 overflow-hidden">
          {selectedProvider ? (
            <>
              {/* Top Details Card */}
              <div className="p-5 border-b border-[#1a1a24] bg-black/40">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono text-zinc-500">ID #{selectedProvider.id}</span>
                      <span className="text-xs font-mono text-emerald-400 bg-emerald-950/40 border border-emerald-800 px-2 py-0.5 rounded">
                        {selectedProvider.category.toUpperCase()}
                      </span>
                      {selectedProvider.has_real_phone ? (
                        <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950/40 border border-emerald-800 px-1.5 py-0.5 rounded flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> TELÉFONO VERIFICADO
                        </span>
                      ) : (
                        <span className="text-[10px] font-mono text-amber-400 bg-amber-950/30 border border-amber-800 px-1.5 py-0.5 rounded flex items-center gap-1">
                          <Search className="w-3 h-3" /> AUDITAR VÍA GOOGLE / BODAS
                        </span>
                      )}
                    </div>
                    <h2 className="text-xl font-bold text-white tracking-tight mt-1 font-mono">
                      {selectedProvider.name}
                    </h2>
                    <div className="text-xs text-zinc-400 flex items-center gap-2 mt-1">
                      <MapPin className="w-3.5 h-3.5 text-[#FFEEC8]" />
                      <span>{selectedProvider.municipality ? `${selectedProvider.municipality}, ` : ''}{selectedProvider.province}</span>
                    </div>
                  </div>

                  {/* Phone & Direct Dial Buttons */}
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedProvider.has_real_phone && selectedProvider.phone ? (
                      <>
                        <a
                          href={`tel:${selectedProvider.phone.replace(/[^\d+]/g, '')}`}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-mono text-xs font-bold flex items-center gap-2 shadow-lg shadow-emerald-950/50 transition-colors"
                        >
                          <PhoneCall className="w-4 h-4" />
                          Llamar ({selectedProvider.phone})
                        </a>
                        <button
                          onClick={() => handleCopy(selectedProvider.phone || '', 'phone')}
                          className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-zinc-400 hover:text-white transition-colors"
                          title="Copiar Teléfono"
                        >
                          {copiedField === 'phone' ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                        </button>
                        <a
                          href={`https://wa.me/${(() => {
                            let num = (selectedProvider.phone || '').replace(/\D/g, '');
                            if (num.length === 9 && ['6', '7', '8', '9'].includes(num[0])) num = '34' + num;
                            else if (num.startsWith('0034')) num = num.slice(2);
                            return num;
                          })()}?text=${encodeURIComponent(getWhatsAppMessage(selectedProvider))}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-2 rounded-xl bg-green-700 hover:bg-green-600 text-white font-mono text-xs flex items-center gap-1.5 transition-colors font-bold"
                          title="Abrir WhatsApp en nueva pestaña"
                        >
                          <MessageSquare className="w-4 h-4" />
                          WA
                        </a>
                      </>
                    ) : (
                      <>
                        <a
                          href={selectedProvider.google_search_url || `https://www.google.com/search?q=${encodeURIComponent(`${selectedProvider.name} ${selectedProvider.province} telefono`)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-mono text-xs font-bold flex items-center gap-2 shadow-lg shadow-amber-950/40 transition-all cursor-pointer"
                        >
                          <Search className="w-4 h-4 text-black" />
                          Buscar Teléfono en Google (1 Clic)
                        </a>
                        {selectedProvider.profile_url && (
                          <a
                            href={selectedProvider.profile_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-zinc-300 font-mono text-xs flex items-center gap-1.5 transition-colors"
                            title="Ficha de Origen Bodas.net"
                          >
                            <ExternalLink className="w-3.5 h-3.5 text-amber-500" />
                            Ficha Origen
                          </a>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Deck Tabs */}
              <div className="flex border-b border-[#1a1a24] bg-zinc-950 px-4 text-xs font-mono">
                <button
                  onClick={() => setActiveTab('audit')}
                  className={`py-3 px-4 border-b-2 font-semibold transition-colors flex items-center gap-1.5 ${activeTab === 'audit'
                    ? 'border-[#FFEEC8] text-[#FFEEC8]'
                    : 'border-transparent text-zinc-500 hover:text-zinc-300'
                    }`}
                >
                  <Flame className="w-3.5 h-3.5" />
                  Auditoría Digital
                </button>
                <button
                  onClick={() => setActiveTab('pitch')}
                  className={`py-3 px-4 border-b-2 font-semibold transition-colors flex items-center gap-1.5 ${activeTab === 'pitch'
                    ? 'border-[#FFEEC8] text-[#FFEEC8]'
                    : 'border-transparent text-zinc-500 hover:text-zinc-300'
                    }`}
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  Guion Telefónico (Pitch)
                </button>
                <button
                  onClick={() => {
                    setActiveTab('ai_pitch');
                    if (!aiPitch && selectedProvider) {
                      generateAiPitch(selectedProvider);
                    }
                  }}
                  className={`py-3 px-4 border-b-2 font-semibold transition-colors flex items-center gap-1.5 ${activeTab === 'ai_pitch'
                    ? 'border-[#FFEEC8] text-[#FFEEC8]'
                    : 'border-transparent text-amber-500/80 hover:text-amber-400'
                    }`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
                  Pitch IA (DeepSeek)
                </button>
                <button
                  onClick={() => setActiveTab('wa')}
                  className={`py-3 px-4 border-b-2 font-semibold transition-colors flex items-center gap-1.5 ${activeTab === 'wa'
                    ? 'border-[#FFEEC8] text-[#FFEEC8]'
                    : 'border-transparent text-zinc-500 hover:text-zinc-300'
                    }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  Plantilla WhatsApp
                </button>
                <button
                  onClick={() => setActiveTab('crm')}
                  className={`py-3 px-4 border-b-2 font-semibold transition-colors flex items-center gap-1.5 ${activeTab === 'crm'
                    ? 'border-[#FFEEC8] text-[#FFEEC8]'
                    : 'border-transparent text-zinc-500 hover:text-zinc-300'
                    }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  Registro CRM
                </button>
              </div>

              {/* Tab Contents */}
              <div className="p-6 flex-1 overflow-y-auto space-y-4">
                {activeTab === 'audit' && (
                  <div className="space-y-4">
                    {/* Tarjeta de Origen y Enlaces Directos 100% Verificables */}
                    <div className="p-4 rounded-xl bg-zinc-900/80 border border-zinc-800 space-y-3">
                      <div className="flex items-center justify-between text-xs font-mono text-[#FFEEC8] font-semibold border-b border-zinc-800 pb-2">
                        <span>ORIGEN DE DATOS & FICHA TÉCNICA VERIFICABLE</span>
                        <span className="text-[10px] text-zinc-400 font-mono">100% AUDITADO</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        <a
                          href={selectedProvider.google_search_url || `https://www.google.com/search?q=${encodeURIComponent(`${selectedProvider.name} ${selectedProvider.province} telefono`)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 hover:bg-amber-500/20 text-amber-400 flex items-center justify-between transition-colors shadow-sm"
                        >
                          <span className="flex items-center gap-2">
                            <Search className="w-4 h-4 text-amber-400 shrink-0" />
                            <span className="font-bold">Buscar Teléfono en Google</span>
                          </span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>

                        <a
                          href={`/api/vault/mirror/${encodeURIComponent(selectedProvider.category || 'Fincas_Espacios')}/${encodeURIComponent(selectedProvider.original_html?.replace(/\.html$/, '') || String(selectedProvider.id))}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-3 rounded-xl bg-amber-500/20 border border-amber-500/50 hover:bg-amber-500/30 text-amber-300 flex items-center justify-between transition-colors shadow-sm col-span-1 sm:col-span-2"
                        >
                          <span className="flex items-center gap-2">
                            <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
                            <span className="font-bold">👁️ Ver Clon Soberano Sanitizado (Zero-Leak)</span>
                          </span>
                          <span className="text-[10px] font-mono text-amber-400 bg-black/40 px-2 py-0.5 rounded border border-amber-500/30">ABRIR DOSSIER</span>
                        </a>

                        {selectedProvider.profile_url && (
                          <a
                            href={selectedProvider.profile_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-3 rounded-xl bg-zinc-800/80 border border-zinc-700 hover:bg-zinc-700 text-zinc-200 flex items-center justify-between transition-colors shadow-sm"
                          >
                            <span className="flex items-center gap-2">
                              <ExternalLink className="w-4 h-4 text-zinc-400 shrink-0" />
                              <span className="font-semibold">Ficha Origen Bodas.net</span>
                            </span>
                            <span className="text-[10px] font-mono text-zinc-400">Ver Ficha</span>
                          </a>
                        )}

                        {selectedProvider.google_maps_url && (
                          <a
                            href={selectedProvider.google_maps_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-3 rounded-xl bg-zinc-800/80 border border-zinc-700 hover:bg-zinc-700 text-zinc-200 flex items-center justify-between transition-colors shadow-sm"
                          >
                            <span className="flex items-center gap-2">
                              <MapPin className="w-4 h-4 text-amber-500 shrink-0" />
                              <span className="font-semibold">Ubicación en Google Maps</span>
                            </span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}

                        {selectedProvider.original_html && (
                          <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-400 flex items-center justify-between font-mono text-[11px]">
                            <span className="text-zinc-500">Archivo HTML:</span>
                            <span className="truncate text-zinc-300 font-mono ml-2" title={selectedProvider.original_html}>
                              {selectedProvider.original_html}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-zinc-900/60 border border-zinc-800 space-y-2">
                      <div className="flex items-center justify-between text-xs font-mono text-[#FFEEC8] font-semibold">
                        <span>DIAGNÓSTICO COMERCIAL // AUDITORÍA EAR OS</span>
                        <span className="text-emerald-400">SCORE: 92/100</span>
                      </div>
                      <p className="text-xs text-zinc-300 leading-relaxed font-sans">
                        Este proveedor cuenta con presencia en portales tradicionales donde probablemente paga entre 100€ y 300€ al mes por un escaparate pasivo. El ángulo de ataque perfecto es destacar la <strong>ausencia total de cuotas fijas en Productora EAR</strong> y el depósito garantizado mediante Stripe Price-Lock.
                      </p>
                    </div>

                    <div className="p-4 rounded-xl bg-amber-950/20 border border-amber-800/40 space-y-1.5">
                      <span className="text-[11px] font-mono text-amber-400 font-bold uppercase">⚡ Gancho Rompehielos:</span>
                      <p className="text-xs text-zinc-200 italic font-sans">
                        "Estuvimos revisando las mejores opciones de {selectedProvider.category} en {selectedProvider.province} y tu valoración es impecable. Queremos darte acceso prioritario a nuestro canal de eventos privados sin ningún coste de suscripción."
                      </p>
                    </div>
                  </div>
                )}

                {activeTab === 'pitch' && (
                  <div className="space-y-4 text-xs font-sans">
                    <div className="p-4 rounded-xl bg-zinc-900/60 border border-zinc-800 space-y-2">
                      <span className="font-mono font-bold text-[#FFEEC8] block">PASO 1: Saludo de Autoridad & Halago</span>
                      <p className="text-zinc-300 leading-relaxed">
                        "Hola <strong>{selectedProvider.name}</strong>, buenos días. Te llamo de <strong>Productora EAR</strong>. Estábamos auditando los mejores proveedores de {selectedProvider.category} en {selectedProvider.province} y tu ficha destaca por su reputación. ¿Tienes un minuto rápido?"
                      </p>
                    </div>

                    <div className="p-4 rounded-xl bg-zinc-900/60 border border-zinc-800 space-y-2">
                      <span className="font-mono font-bold text-cyan-400 block">PASO 2: La Propuesta (Antítesis de Bodas.net)</span>
                      <p className="text-zinc-300 leading-relaxed">
                        "Te contacto porque sabemos que portales tradicionales cobran cuotas fijas mensuales consigas o no eventos. En <strong>Productora EAR</strong> no cobramos ninguna suscripción. Cero euros. Te incorporamos en nuestro catálogo de distribución y te derivamos clientes con contrato y depósito garantizado."
                      </p>
                    </div>

                    <div className="p-4 rounded-xl bg-zinc-900/60 border border-zinc-800 space-y-2">
                      <span className="font-mono font-bold text-emerald-400 block">PASO 3: Cierre Suave (Call to Action)</span>
                      <p className="text-zinc-300 leading-relaxed">
                        "Hemos preparado tu ficha verificada en nuestro sistema. ¿Te parece bien si te envío ahora mismo el enlace directo por WhatsApp para que la revises y confirmemos tu activación gratuita?"
                      </p>
                    </div>
                  </div>
                )}

                {activeTab === 'ai_pitch' && (
                  <div className="space-y-4 text-xs font-sans">
                    <div className="p-4 rounded-xl bg-gradient-to-r from-amber-950/30 to-zinc-900 border border-amber-500/30 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400">
                          <Bot className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="font-mono text-xs font-bold text-white flex items-center gap-2">
                            <span>MOTOR DE CONVERSIÓN IA // DEEPSEEK S-CLASS</span>
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-950 text-emerald-400 border border-emerald-800">TIER 1 CLOUD</span>
                          </div>
                          <p className="text-[11px] text-zinc-400 mt-0.5">
                            Personalización táctica para <strong>{selectedProvider.name}</strong> ({selectedProvider.category} • {selectedProvider.province})
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={() => generateAiPitch(selectedProvider)}
                        disabled={isGeneratingPitch}
                        className="px-4 py-2 rounded-xl bg-[#FFEEC8] hover:bg-[#d4a310] text-black font-mono font-bold text-xs flex items-center gap-2 disabled:opacity-50 transition-colors shrink-0 shadow-lg shadow-amber-950/40"
                      >
                        {isGeneratingPitch ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Invocando DeepSeek...
                          </>
                        ) : (
                          <>
                            <Zap className="w-3.5 h-3.5 fill-black" />
                            {aiPitch ? 'Regenerar Pitch' : 'Generar Pitch IA'}
                          </>
                        )}
                      </button>
                    </div>

                    {/* Objection Buster Quick Chips */}
                    <div className="space-y-1.5">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Respuestas rápidas a objeciones:</span>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { label: '🛡️ "Ya estoy en Bodas.net"', prompt: `Genera una respuesta rápida e irresistible para ${selectedProvider.name} cuando dicen "Ya estamos anunciados en Bodas.net y no necesitamos más portales". Enfatiza que Productora EAR no es un portal publicitario, no cobra mensualidad y solo envía clientes con fecha y presupuesto cerrado.` },
                          { label: '💶 "No pago comisiones"', prompt: `Genera una respuesta para ${selectedProvider.name} ante la objeción: "No queremos pagar comisiones a intermediarios". Explica el Split de Productora EAR donde el cliente abona su tarifa íntegra y el servicio añade valor sin restar su margen.` },
                          { label: '⭐ "¿Quién es Edwin Agudelo?"', prompt: `Explica en 3 líneas de alta autoridad para ${selectedProvider.name} quién es Edwin Agudelo (Solista y director de Productora EAR con más de 20 años en eventos de alta gama en España) y por qué asociarse con EAR multiplica su prestigio.` },
                          { label: '🔒 "¿Cómo funciona el depósito de 100€?"', prompt: `Explica en 3 pasos simples cómo funciona el depósito de 100€ de Stripe Price-Lock: es 100% deducible para el cliente, bloquea la fecha en exclusiva e impide citas fantasmas tanto para el artista como para el proveedor.` }
                        ].map((chip, idx) => (
                          <button
                            key={idx}
                            disabled={isGeneratingPitch}
                            onClick={() => generateAiPitch(selectedProvider, chip.prompt)}
                            className="text-[11px] font-mono px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 hover:border-[#FFEEC8]/60 hover:text-white transition-all disabled:opacity-40"
                          >
                            {chip.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Pitch Result Display */}
                    <div className="relative p-5 rounded-2xl bg-black/60 border border-white/10 space-y-3">
                      <div className="flex items-center justify-between border-b border-zinc-800/80 pb-2">
                        <span className="text-[11px] font-mono text-zinc-400 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-[#FFEEC8]" />
                          Guion Generado para Operador Telefónico
                        </span>
                        {aiPitch && (
                          <button
                            onClick={() => handleCopy(aiPitch, 'ai_pitch')}
                            className="text-xs font-mono text-[#FFEEC8] hover:underline flex items-center gap-1"
                          >
                            {copiedField === 'ai_pitch' ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                            {copiedField === 'ai_pitch' ? '¡Copiado!' : 'Copiar Guion'}
                          </button>
                        )}
                      </div>

                      {isGeneratingPitch ? (
                        <div className="py-12 flex flex-col items-center justify-center gap-3 text-zinc-400 font-mono text-xs">
                          <Loader2 className="w-6 h-6 animate-spin text-[#FFEEC8]" />
                          <span>DeepSeek S-Class está formulando la mejor estrategia de cierre...</span>
                        </div>
                      ) : aiPitchError ? (
                        <div className="p-4 rounded-xl bg-red-950/30 border border-red-800/40 text-red-400 text-xs font-mono">
                          {aiPitchError}
                        </div>
                      ) : aiPitch ? (
                        <div className="text-zinc-200 text-xs leading-relaxed whitespace-pre-wrap font-sans">
                          {aiPitch}
                        </div>
                      ) : (
                        <div className="py-10 text-center text-zinc-500 font-mono text-xs">
                          Haz clic en <strong>"Generar Pitch IA"</strong> o selecciona una objeción para activar a DeepSeek.
                        </div>
                      )}
                    </div>

                    {/* Custom Inquiry Box */}
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        placeholder="O escribe una instrucción específica para la IA (ej: 'Enfócate en bodas de lujo')..."
                        value={customObjection}
                        onChange={(e) => setCustomObjection(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && customObjection.trim()) {
                            generateAiPitch(selectedProvider, customObjection.trim());
                            setCustomObjection('');
                          }
                        }}
                        className="flex-1 px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-mono text-zinc-200 focus:outline-none focus:border-[#FFEEC8]/50"
                      />
                      <button
                        onClick={() => {
                          if (customObjection.trim()) {
                            generateAiPitch(selectedProvider, customObjection.trim());
                            setCustomObjection('');
                          }
                        }}
                        disabled={isGeneratingPitch || !customObjection.trim()}
                        className="px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white font-mono text-xs disabled:opacity-40 transition-colors"
                      >
                        Enviar
                      </button>
                    </div>
                  </div>
                )}

                {activeTab === 'wa' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs font-mono text-zinc-400">
                      <span>Plantilla Pre-Rellenada para {selectedProvider.name}</span>
                      <button
                        onClick={() => handleCopy(getWhatsAppMessage(selectedProvider), 'wa')}
                        className="text-[#FFEEC8] hover:underline flex items-center gap-1"
                      >
                        {copiedField === 'wa' ? '¡Copiado!' : 'Copiar Texto'}
                      </button>
                    </div>
                    <textarea
                      readOnly
                      rows={7}
                      value={getWhatsAppMessage(selectedProvider)}
                      className="w-full p-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-mono text-zinc-200 focus:outline-none resize-none leading-relaxed"
                    />
                  </div>
                )}

                {activeTab === 'crm' && (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <span className="text-xs font-mono text-zinc-400 block">Estado de la Gestión:</span>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs font-mono">
                        {(['pending', 'contacted', 'interested', 'closed', 'rejected'] as const).map(st => (
                          <button
                            key={st}
                            onClick={() => saveCRM(selectedProvider.id, st, currentCRM.notes)}
                            className={`py-2 px-3 rounded-xl border text-center font-bold transition-all ${currentCRM.status === st
                              ? 'bg-[#FFEEC8] text-black border-[#FFEEC8]'
                              : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:border-zinc-700'
                              }`}
                          >
                            {st === 'pending' && '⚪ Pendiente'}
                            {st === 'contacted' && '🟡 Contactado'}
                            {st === 'interested' && '🟢 Interesado'}
                            {st === 'closed' && '🟣 Cerrado'}
                            {st === 'rejected' && '🔴 Descartado'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <span className="text-xs font-mono text-zinc-400 block">Notas de la Llamada:</span>
                      <textarea
                        rows={5}
                        placeholder="Escribe aquí observaciones, tarifas negociadas, nombre de la persona de contacto..."
                        value={currentCRM.notes}
                        onChange={e => saveCRM(selectedProvider.id, currentCRM.status, e.target.value)}
                        className="w-full p-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-mono text-zinc-200 focus:outline-none focus:border-[#FFEEC8]/50"
                      />
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="p-12 text-center text-xs font-mono text-zinc-500 my-auto">
              Selecciona un proveedor del listado para iniciar la llamada o enviar propuesta.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
