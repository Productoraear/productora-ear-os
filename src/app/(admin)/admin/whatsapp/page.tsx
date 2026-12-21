"use client";

import { useState, Suspense, Component, ReactNode, ErrorInfo } from 'react';
import {
  MessageSquare,
  PhoneCall,
  Send,
  Sparkles,
  Music,
  HeartPulse,
  Building2,
  Copy,
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
  AlertTriangle,
  Loader2
} from 'lucide-react';
import {
  generateWhatsAppDispatchLink,
  CENTRAL_PHONE,
  DISPLAY_PHONE,
  MARIACHI_DEFAULT_TOTAL_EUR,
  DispatchTemplateType
} from '@/lib/whatsapp/whatsapp-dispatch';
import { AJUSTE_PREVENTIVO_B2G_EUR, TARIFA_BASE_SOLISTA_EUR } from '@/lib/constants/ear-os-ssot';

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class WhatsAppErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    if (typeof window !== 'undefined') {
      // eslint-disable-next-line no-console
      console.error('[EAR OS][WhatsAppDispatch] ErrorBoundary:', error, errorInfo);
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
        <div className="min-h-screen bg-[#080807] text-white p-6 sm:p-10 flex items-center justify-center">
          <div className="max-w-lg w-full p-6 rounded-3xl bg-[#09090d]/80 border border-red-500/30 backdrop-blur-md space-y-4 shadow-2xl">
            <div className="flex items-center gap-2 text-red-400">
              <AlertTriangle size={18} />
              <h2 className="text-sm font-bold font-syne uppercase tracking-wider">
                Error en Centralita WhatsApp
              </h2>
            </div>
            <p className="text-xs font-mono text-zinc-400">
              {this.state.error?.message ?? 'Se produjo un error inesperado al generar el despacho.'}
            </p>
            <button
              type="button"
              onClick={this.handleReset}
              className="px-4 py-2 rounded-xl bg-[#FFEEC8]/10 hover:bg-[#FFEEC8]/20 border border-[#FFEEC8]/40 text-[#FFEEC8] text-xs font-mono transition-all"
            >
              Reintentar
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function WhatsAppDispatchSkeleton(): ReactNode {
  return (
    <div className="min-h-screen bg-[#080807] text-white p-6 sm:p-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/10 pb-6">
        <div className="space-y-3">
          <div className="h-5 w-48 rounded-full bg-white/5 animate-pulse" />
          <div className="h-8 w-80 rounded-lg bg-white/5 animate-pulse" />
          <div className="h-3 w-96 rounded bg-white/5 animate-pulse" />
        </div>
        <div className="h-10 w-40 rounded-xl bg-white/5 animate-pulse" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-1 p-6 rounded-3xl bg-[#09090d]/80 border border-white/10 space-y-5">
          <div className="h-4 w-40 rounded bg-white/5 animate-pulse" />
          <div className="grid grid-cols-2 gap-2">
            <div className="h-12 rounded-xl bg-white/5 animate-pulse" />
            <div className="h-12 rounded-xl bg-white/5 animate-pulse" />
            <div className="h-12 rounded-xl bg-white/5 animate-pulse" />
            <div className="h-12 rounded-xl bg-white/5 animate-pulse" />
          </div>
          <div className="h-10 rounded-xl bg-white/5 animate-pulse" />
          <div className="h-10 rounded-xl bg-white/5 animate-pulse" />
          <div className="h-10 rounded-xl bg-white/5 animate-pulse" />
        </div>
        <div className="lg:col-span-2 p-6 rounded-3xl bg-[#09090d]/80 border border-white/10 space-y-6">
          <div className="h-4 w-56 rounded bg-white/5 animate-pulse" />
          <div className="h-64 rounded-3xl bg-white/5 animate-pulse" />
          <div className="h-14 rounded-2xl bg-white/5 animate-pulse" />
        </div>
      </div>
      <div className="flex items-center justify-center gap-2 text-zinc-500 font-mono text-xs">
        <Loader2 size={14} className="animate-spin" />
        Cargando Centralita WhatsApp...
      </div>
    </div>
  );
}

function WhatsAppDispatchContent(): ReactNode {
  const [templateType, setTemplateType] = useState<DispatchTemplateType>('solista');
  const [clientName, setClientName] = useState<string>('');
  const [province, setProvince] = useState<string>('Madrid');
  const [eventDate, setEventDate] = useState<string>('');
  const [customPrice, setCustomPrice] = useState<number>(TARIFA_BASE_SOLISTA_EUR);
  const [copied, setCopied] = useState<boolean>(false);

  const [simPhone, setSimPhone] = useState<string>('+34600111222');
  const [simMessage, setSimMessage] = useState<string>('Hola, quiero música para boda');
  const [simLoading, setSimLoading] = useState<boolean>(false);
  const [simTurns, setSimTurns] = useState<
    Array<{
      id: string;
      role: 'user' | 'assistant';
      text: string;
      stage?: string;
      prefillUrl?: string;
      handoffToHuman?: boolean;
    }>
  >([]);
  const [simError, setSimError] = useState<string | null>(null);

  const runWhatsAppSimulation = async (resetThread = false): Promise<void> => {
    const trimmed = simMessage.trim();
    if (!resetThread && !trimmed) return;
    setSimLoading(true);
    setSimError(null);
    try {
      const payload = {
        from: simPhone.trim() || '+34600111222',
        message: resetThread ? 'Hola, empiezo una nueva consulta' : trimmed,
        artistSlug: 'edwin-agudelo',
        resetThread,
      };
      const res = await fetch('/api/webhooks/whatsapp-concierge', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(8000),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        replyText?: string;
        stage?: string;
        prefillUrl?: string;
        handoffToHuman?: boolean;
        detail?: string;
      };
      if (!res.ok && !data.replyText) {
        setSimError(data.detail || `Error HTTP ${res.status}`);
        return;
      }
      if (resetThread) {
        setSimTurns([
          {
            id: `wa-a-${Date.now()}`,
            role: 'assistant',
            text: data.replyText || 'Hilo reiniciado.',
            stage: data.stage,
            prefillUrl: data.prefillUrl,
            handoffToHuman: data.handoffToHuman,
          },
        ]);
      } else {
        setSimTurns((prev) => [
          ...prev,
          { id: `wa-u-${Date.now()}`, role: 'user', text: trimmed },
          {
            id: `wa-a-${Date.now() + 1}`,
            role: 'assistant',
            text: data.replyText || data.detail || 'Sin respuesta.',
            stage: data.stage,
            prefillUrl: data.prefillUrl,
            handoffToHuman: data.handoffToHuman,
          },
        ]);
        setSimMessage('');
      }
    } catch (err: unknown) {
      setSimError(err instanceof Error ? err.message : 'Error de red en simulador');
    } finally {
      setSimLoading(false);
    }
  };

  const dispatchData = generateWhatsAppDispatchLink({
    type: templateType,
    clientName: clientName || undefined,
    province,
    eventDate: eventDate || undefined,
    totalEur: customPrice
  });

  const handleCopyText = (): void => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(dispatchData.rawText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="min-h-screen bg-[#080807] text-white p-6 sm:p-10 space-y-8">
      {/* Cabecera */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFEEC8]/10 border border-[#FFEEC8]/30 text-[#FFEEC8] text-xs font-mono uppercase tracking-wider mb-2">
            <Sparkles size={12} />
            Centralita Oficial WhatsApp
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold font-syne text-white">
            Despacho Central WhatsApp ({DISPLAY_PHONE})
          </h1>
          <p className="text-xs text-zinc-400 font-mono mt-1">
            Plantillas contractuales deterministas para Solista, Mariachi, VIMUME y Licitaciones B2G.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <a
            href={`tel:${CENTRAL_PHONE.replace(/[^\d+]/g, '')}`}
            className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-mono text-zinc-300 flex items-center gap-2 transition-all"
          >
            <PhoneCall size={14} className="text-[#FFEEC8]" />
            Llamar Centralita
          </a>
        </div>
      </div>

      {/* Grid Principal */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Columna Izquierda: Formulario de Configuración */}
        <div className="lg:col-span-1 p-6 rounded-3xl bg-[#09090d]/80 border border-white/10 backdrop-blur-md space-y-5 shadow-2xl">
          <h2 className="text-sm font-bold font-syne text-white uppercase tracking-wider flex items-center gap-2">
            <MessageSquare size={16} className="text-[#FFEEC8]" />
            Configurar Plantilla
          </h2>

          {/* Selector de Plantilla */}
          <div className="space-y-2">
            <label className="text-[11px] font-mono text-zinc-400">Tipo de Contrato / Servicio</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => { setTemplateType('solista'); setCustomPrice(TARIFA_BASE_SOLISTA_EUR); }}
                className={`p-3 rounded-xl border text-left font-mono text-xs flex items-center gap-2 transition-all ${templateType === 'solista'
                  ? 'bg-[#FFEEC8]/10 border-[#FFEEC8] text-[#FFEEC8]'
                  : 'bg-white/5 border-white/5 text-zinc-400 hover:text-white'
                  }`}
              >
                <Music size={14} />
                Solista {TARIFA_BASE_SOLISTA_EUR.toFixed(2)} €
              </button>

              <button
                type="button"
                onClick={() => { setTemplateType('mariachi'); setCustomPrice(MARIACHI_DEFAULT_TOTAL_EUR); }}
                className={`p-3 rounded-xl border text-left font-mono text-xs flex items-center gap-2 transition-all ${templateType === 'mariachi'
                  ? 'bg-[#FFEEC8]/10 border-[#FFEEC8] text-[#FFEEC8]'
                  : 'bg-white/5 border-white/5 text-zinc-400 hover:text-white'
                  }`}
              >
                <Sparkles size={14} />
                Mariachi
              </button>

              <button
                type="button"
                onClick={() => { setTemplateType('vimume'); setCustomPrice(0); }}
                className={`p-3 rounded-xl border text-left font-mono text-xs flex items-center gap-2 transition-all ${templateType === 'vimume'
                  ? 'bg-violet-950/30 border-violet-500 text-violet-400'
                  : 'bg-white/5 border-white/5 text-zinc-400 hover:text-white'
                  }`}
              >
                <HeartPulse size={14} />
                VIMUME 14D
              </button>

              <button
                type="button"
                onClick={() => { setTemplateType('b2g'); setCustomPrice(AJUSTE_PREVENTIVO_B2G_EUR); }}
                className={`p-3 rounded-xl border text-left font-mono text-xs flex items-center gap-2 transition-all ${templateType === 'b2g'
                  ? 'bg-cyan-950/30 border-cyan-500 text-cyan-400'
                  : 'bg-white/5 border-white/5 text-zinc-400 hover:text-white'
                  }`}
              >
                <Building2 size={14} />
                B2G Licitación
              </button>
            </div>
          </div>

          {/* Campos de Entrada */}
          <div className="space-y-3">
            <div>
              <label className="text-[11px] font-mono text-zinc-400 block mb-1">Nombre del Cliente / Entidad</label>
              <input
                type="text"
                placeholder="Ej: Carmen Gómez / Ayto. de Toledo"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/10 text-xs text-white focus:border-[#FFEEC8] focus:outline-none font-mono"
              />
            </div>

            <div>
              <label className="text-[11px] font-mono text-zinc-400 block mb-1">Provincia</label>
              <input
                type="text"
                value={province}
                onChange={(e) => setProvince(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/10 text-xs text-white focus:border-[#FFEEC8] focus:outline-none font-mono"
              />
            </div>

            <div>
              <label className="text-[11px] font-mono text-zinc-400 block mb-1">Fecha del Evento</label>
              <input
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/10 text-xs text-white focus:border-[#FFEEC8] focus:outline-none font-mono"
              />
            </div>

            {templateType !== 'vimume' && (
              <div>
                <label className="text-[11px] font-mono text-zinc-400 block mb-1">Importe Total (€)</label>
                <input
                  type="number"
                  value={customPrice}
                  onChange={(e) => setCustomPrice(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/10 text-xs text-white focus:border-[#FFEEC8] focus:outline-none font-mono"
                />
              </div>
            )}
          </div>
        </div>

        {/* Columna Derecha: Vista Previa y Disparo Directo */}
        <div className="lg:col-span-2 p-6 rounded-3xl bg-[#09090d]/80 border border-white/10 backdrop-blur-md space-y-6 flex flex-col justify-between shadow-2xl">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-widest text-[#FFEEC8] flex items-center gap-1.5">
                <ShieldCheck size={14} /> Vista Previa del Mensaje
              </span>
              <button
                type="button"
                onClick={handleCopyText}
                className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] font-mono text-zinc-300 flex items-center gap-1 transition-all"
              >
                {copied ? <CheckCircle2 size={12} className="text-emerald-400" /> : <Copy size={12} />}
                {copied ? 'Copiado' : 'Copiar Texto'}
              </button>
            </div>

            <pre className="p-5 rounded-3xl bg-[#09090d]/80 border border-white/10 text-xs font-mono text-zinc-200 whitespace-pre-wrap leading-relaxed max-h-80 overflow-y-auto">
              {dispatchData.rawText}
            </pre>
          </div>

          <div className="space-y-3 pt-4 border-t border-white/10">
            <a
              href={dispatchData.url}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-4 rounded-2xl bg-[#25D366] hover:bg-[#20bd5a] text-black font-bold font-mono text-sm flex items-center justify-center gap-2 shadow-xl shadow-[#25D366]/20 transition-all"
            >
              <Send size={18} />
              Abrir y Enviar por WhatsApp (+34 693 693 048)
              <ExternalLink size={14} />
            </a>
            <p className="text-[10px] text-center font-mono text-zinc-500">
              Garantía Price-Lock 100 € Stripe · Liquidación 80/10/10 · Telemetría Auditoría EAR OS
            </p>
          </div>
        </div>
      </div>

      {/* Simulador en Vivo · Agente WhatsApp Edwin Agudelo */}
      <section className="p-6 rounded-3xl bg-[#09090d]/85 border border-[#FFEEC8]/30 backdrop-blur-md space-y-4 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div>
            <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#FFEEC8]">
              Prueba en Vivo · Agente WhatsApp Edwin Agudelo
            </span>
            <h2 className="text-lg font-bold font-syne text-white mt-0.5">
              Simulador Multi-Turno contra /api/webhooks/whatsapp-concierge
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              void runWhatsAppSimulation(true);
            }}
            disabled={simLoading}
            className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-mono text-zinc-200 transition-all disabled:opacity-50"
          >
            Reiniciar hilo
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label className="text-[11px] font-mono text-zinc-400 block mb-1">Teléfono simulado</label>
            <input
              type="text"
              value={simPhone}
              onChange={(e) => setSimPhone(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/10 text-xs text-white font-mono focus:border-[#FFEEC8] focus:outline-none"
            />
          </div>
          <div className="md:col-span-3 flex gap-2 items-end">
            <div className="flex-1">
              <label className="text-[11px] font-mono text-zinc-400 block mb-1">Mensaje del cliente por WhatsApp</label>
              <input
                type="text"
                value={simMessage}
                onChange={(e) => setSimMessage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void runWhatsAppSimulation(false);
                  }
                }}
                placeholder="Ej: 18 de octubre en Toledo para 120 personas, quiero emocionar a mi madre"
                className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/10 text-xs text-white font-mono focus:border-[#FFEEC8] focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                void runWhatsAppSimulation(false);
              }}
              disabled={simLoading}
              className="px-4 py-2 rounded-xl bg-[#FFEEC8] hover:bg-[#f7cb45] text-black font-bold font-mono text-xs transition-all disabled:opacity-50"
            >
              {simLoading ? 'Enviando...' : 'Enviar turno'}
            </button>
          </div>
        </div>

        {simError && (
          <p className="text-xs font-mono text-red-400">
            {simError}
          </p>
        )}

        <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
          {simTurns.length === 0 ? (
            <p className="text-xs font-mono text-zinc-500">
              Pulsa &quot;Enviar turno&quot; para probar Discovery → Pitch 3 Pilares → Objeciones → Handoff con memoria por teléfono.
            </p>
          ) : (
            simTurns.map((turn) => (
              <div
                key={turn.id}
                className={`p-4 rounded-2xl border text-xs font-mono whitespace-pre-wrap ${
                  turn.role === 'user'
                    ? 'bg-white/5 border-white/10 text-zinc-200 ml-8'
                    : 'bg-[#0c0c10] border-[#FFEEC8]/30 text-zinc-100 mr-8'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5 text-[10px] uppercase tracking-wider">
                  <span className="text-[#FFEEC8] font-bold">
                    {turn.role === 'user' ? `Cliente (${simPhone})` : 'Agente WhatsApp · Edwin Agudelo'}
                  </span>
                  {turn.stage && (
                    <span className="px-2 py-0.5 rounded bg-[#FFEEC8]/15 text-[#FFEEC8] border border-[#FFEEC8]/30">
                      {turn.stage}
                      {turn.handoffToHuman ? ' · HANDOFF' : ''}
                    </span>
                  )}
                </div>
                <p className="leading-relaxed">{turn.text}</p>
                {turn.prefillUrl && (
                  <a
                    href={turn.prefillUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 mt-2 text-[11px] text-emerald-400 underline"
                  >
                    Abrir enlace de presupuesto: {turn.prefillUrl}
                  </a>
                )}
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

export default function WhatsAppDispatchPage(): ReactNode {
  return (
    <WhatsAppErrorBoundary>
      <Suspense fallback={<WhatsAppDispatchSkeleton />}>
        <WhatsAppDispatchContent />
      </Suspense>
    </WhatsAppErrorBoundary>
  );
}