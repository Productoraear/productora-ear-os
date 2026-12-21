'use client';

import React, { useState, Suspense, Component, ReactNode, ErrorInfo } from 'react';
import {
  Calendar, Zap, Shield, Cpu, Activity, Play, CheckCircle2,
  Clock, AlertTriangle, Layers, Filter, Terminal, Sparkles, Plus,
  ArrowRight, Radio, RefreshCw
} from 'lucide-react';
import { QronosMultiAgentPipeline } from '@/app/components/qronos/QronosMultiAgentPipeline';
import { QronosGanttScheduler } from '@/app/components/qronos/QronosGanttScheduler';
import { QronosGuardrails } from '@/app/components/qronos/QronosGuardrails';
import { QronosAgentInbox } from '@/app/components/qronos/QronosAgentInbox';
import { QronosInsightsDashboard } from '@/app/components/qronos/QronosInsightsDashboard';
import { QronosHatchingDivider } from '@/app/components/qronos/QronosHatchingDivider';

/* ───────────────────────────────────────────────────────────────────────── */
/* S-CLASS ERROR BOUNDARY                                                    */
/* ───────────────────────────────────────────────────────────────────────── */

interface QronosErrorBoundaryProps {
  children: ReactNode;
  fallbackLabel?: string;
}

interface QronosErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

class QronosErrorBoundary extends Component<QronosErrorBoundaryProps, QronosErrorBoundaryState> {
  constructor(props: QronosErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: null };
  }

  static getDerivedStateFromError(error: Error): QronosErrorBoundaryState {
    return { hasError: true, errorMessage: error.message };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    if (typeof console !== 'undefined') {
      console.error('[QRONOS-ERROR-BOUNDARY]', this.props.fallbackLabel ?? 'unknown', error, errorInfo);
    }
  }

  handleReset = (): void => {
    this.setState({ hasError: false, errorMessage: null });
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="rounded-xl border border-red-500/40 bg-red-500/5 p-5 font-mono text-xs text-red-300 space-y-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
            <span className="font-bold uppercase tracking-wider">
              Fallo en módulo: {this.props.fallbackLabel ?? 'desconocido'}
            </span>
          </div>
          {this.state.errorMessage && (
            <p className="text-red-400/80 break-all">{this.state.errorMessage}</p>
          )}
          <button
            type="button"
            onClick={this.handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/10 border border-red-500/40 text-red-200 hover:bg-red-500/20 transition-colors"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Reintentar módulo</span>
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

/* ───────────────────────────────────────────────────────────────────────── */
/* S-CLASS SUSPENSE FALLBACK                                                 */
/* ───────────────────────────────────────────────────────────────────────── */

function QronosModuleSkeleton({ label }: { label: string }): React.JSX.Element {
  return (
    <div className="rounded-xl border border-white/[0.08] bg-zinc-900/40 p-6 space-y-3 animate-pulse">
      <div className="flex items-center gap-2 text-xs font-mono text-zinc-500">
        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
        <span>Cargando módulo: {label}…</span>
      </div>
      <div className="h-3 w-2/3 rounded bg-zinc-800/80" />
      <div className="h-3 w-1/2 rounded bg-zinc-800/60" />
      <div className="h-3 w-3/4 rounded bg-zinc-800/40" />
    </div>
  );
}

/* ───────────────────────────────────────────────────────────────────────── */
/* PAGE                                                                      */
/* ───────────────────────────────────────────────────────────────────────── */

export default function AdminSchedulerPage(): React.JSX.Element {
  const [activeTab, setActiveTab] = useState<'all' | 'pipeline' | 'gantt' | 'guardrails' | 'inbox' | 'insights'>('all');
  const [isDeployingTask, setIsDeployingTask] = useState<boolean>(false);
  const [newTaskTitle, setNewTaskTitle] = useState<string>('');
  const [newTaskTrigger, setNewTaskTrigger] = useState<string>('cron');
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  const handleQueueTask = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    if (!newTaskTitle) return;
    setIsDeployingTask(true);
    setStatusFeedback(null);
    try {
      const res = await fetch('/api/admin/tasks/inject', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          task: {
            title: newTaskTitle,
            status: "QUEUED",
            action: newTaskTitle
          }
        })
      });

      if (!res.ok) {
        throw new Error(`Error ${res.status}: ${await res.text()}`);
      }

      setStatusFeedback(`Tarea inyectada con éxito en .antigravity/tasks_queue.json: "${newTaskTitle}"`);
      setNewTaskTitle('');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error desconocido';
      setStatusFeedback(`❌ Error al encolar tarea: ${msg}`);
    } finally {
      setIsDeployingTask(false);
      setTimeout(() => setStatusFeedback(null), 4000);
    }
  };

  return (
    <div className="space-y-8 pb-16">

      {/* ───────────────────────────────────────────────────────────────────── */}
      {/* 1. ENCABEZADO MAESTRO S-CLASS (CATMİN + QRONOS VAMPIRIZED)            */}
      {/* ───────────────────────────────────────────────────────────────────── */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-zinc-800/80 pb-6">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#FFEEC8] mb-1">
            <Calendar className="w-3.5 h-3.5" />
            <span>ORQUESTADOR AUTÓNOMO QRONOS · VAMPIRE RAG ENGINE</span>
            <span className="px-2 py-0.5 rounded border border-[#FFEEC8]/40 bg-[#FFEEC8]/10 text-[10px] font-bold uppercase text-[#FFEEC8]">
              SIMULADOR / PROYECCIÓN
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black font-syne text-white tracking-tight flex items-center gap-3">
            Programador y Despacho Multi-Agente
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#FFEEC8]/10 text-[#FFEEC8] border border-[#FFEEC8]/30 font-mono font-bold">
              GPU 24GB
            </span>
          </h1>
          <p className="mt-1 text-sm text-zinc-400 max-w-3xl">
            Control de ejecuciones periódicas (crons), webhooks en tiempo real y disparadores adaptativos gobernados por guardarraíles inmutables y memoria Zero-Token.
          </p>
        </div>

        {/* PILLS DE TELEMETRÍA SSOT */}
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          <div className="px-3 py-1.5 rounded-lg bg-zinc-900/80 border border-zinc-800 text-zinc-300 flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Ollama: 11434 (Qwen 27B)</span>
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-[#FFEEC8]/10 border border-[#FFEEC8]/30 text-[#FFEEC8] font-bold">
            Split 80/10/10
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 font-bold">
            100€ SHA-256
          </div>
        </div>
      </div>

      {/* FEEDBACK BANNER */}
      {statusFeedback && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/40 text-emerald-300 text-xs font-mono flex items-center gap-2 animate-fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{statusFeedback}</span>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────────────────── */}
      {/* 2. TABS SELECTORAS DE VISTA                                          */}
      {/* ───────────────────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-1 border-b border-zinc-800/80 pb-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab('all')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-mono transition-colors whitespace-nowrap ${activeTab === 'all'
            ? 'bg-[#FFEEC8] text-black font-bold shadow-md'
            : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
            }`}
        >
          Visión Completa 360°
        </button>
        <button
          onClick={() => setActiveTab('pipeline')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-mono transition-colors whitespace-nowrap ${activeTab === 'pipeline'
            ? 'bg-[#FFEEC8] text-black font-bold shadow-md'
            : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
            }`}
        >
          Pipeline Multi-Agente (SVG Live)
        </button>
        <button
          onClick={() => setActiveTab('gantt')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-mono transition-colors whitespace-nowrap ${activeTab === 'gantt'
            ? 'bg-[#FFEEC8] text-black font-bold shadow-md'
            : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
            }`}
        >
          Cronograma Gantt 7 Días
        </button>
        <button
          onClick={() => setActiveTab('guardrails')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-mono transition-colors whitespace-nowrap ${activeTab === 'guardrails'
            ? 'bg-[#FFEEC8] text-black font-bold shadow-md'
            : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
            }`}
        >
          Guardarraíles & Blindaje
        </button>
        <button
          onClick={() => setActiveTab('inbox')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-mono transition-colors whitespace-nowrap ${activeTab === 'inbox'
            ? 'bg-[#FFEEC8] text-black font-bold shadow-md'
            : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
            }`}
        >
          Bandeja de Aprobaciones
        </button>
        <button
          onClick={() => setActiveTab('insights')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-mono transition-colors whitespace-nowrap ${activeTab === 'insights'
            ? 'bg-[#FFEEC8] text-black font-bold shadow-md'
            : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
            }`}
        >
          Métricas & Telemetría
        </button>
      </div>

      {/* ───────────────────────────────────────────────────────────────────── */}
      {/* 3. FORMULARIO RÁPIDO PARA ENCOLAR TAREAS                              */}
      {/* ───────────────────────────────────────────────────────────────────── */}
      <form
        onSubmit={handleQueueTask}
        className="rounded-xl border border-white/[0.08] bg-zinc-900/40 p-4 flex flex-col sm:flex-row items-center gap-3"
      >
        <div className="flex-1 w-full">
          <input
            type="text"
            placeholder="Nueva tarea autónoma (ej. Prospección fincas Toledo norte o auditoría B2G Méntrida)..."
            value={newTaskTitle}
            onChange={(e) => setNewTaskTitle(e.target.value)}
            className="w-full rounded-lg bg-black/60 border border-white/10 px-3.5 py-2 text-xs text-zinc-100 placeholder-zinc-500 font-mono focus:border-[#FFEEC8] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={newTaskTrigger}
            onChange={(e) => setNewTaskTrigger(e.target.value)}
            className="rounded-lg bg-black/60 border border-zinc-800 px-3 py-2 text-xs text-zinc-300 font-mono focus:border-[#FFEEC8] focus:outline-none"
          >
            <option value="cron">Cron Diario</option>
            <option value="webhook">Webhook Reactivo</option>
            <option value="adaptive">Adaptativo Agente</option>
          </select>

          <button
            type="submit"
            disabled={isDeployingTask || !newTaskTitle}
            className="px-4 py-2 rounded-lg bg-[#FFEEC8] text-black font-bold text-xs font-mono hover:bg-[#ffd147] transition-all disabled:opacity-50 shrink-0 flex items-center gap-1.5 shadow-md"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isDeployingTask ? 'Encolando...' : 'Programar Tarea'}</span>
          </button>
        </div>
      </form>

      {/* ───────────────────────────────────────────────────────────────────── */}
      {/* 4. CONTENIDO DE LAS VISTAS SEGÚN TAB SELECCIONADA                     */}
      {/* ───────────────────────────────────────────────────────────────────── */}

      {/* VISTA 1: PIPELINE MULTI-AGENTE */}
      {(activeTab === 'all' || activeTab === 'pipeline') && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white font-display flex items-center gap-2">
              <Zap className="w-4 h-4 text-[#FFEEC8]" /> Flujo de Datos & Orquestación en Tiempo Real
            </h2>
            <span className="text-xs font-mono text-zinc-500">Malla GPU AMD RX 7900 XTX</span>
          </div>
          <QronosErrorBoundary fallbackLabel="Pipeline Multi-Agente">
            <Suspense fallback={<QronosModuleSkeleton label="Pipeline Multi-Agente" />}>
              <QronosMultiAgentPipeline />
            </Suspense>
          </QronosErrorBoundary>
        </section>
      )}

      {/* SEPARADOR HATCHING CARACTERÍSTICO DE QRONOS */}
      {activeTab === 'all' && <QronosHatchingDivider className="my-6" />}

      {/* VISTA 2: GANTT TIMELINE 7 DÍAS */}
      {(activeTab === 'all' || activeTab === 'gantt') && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white font-display flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#FFEEC8]" /> Cronograma Autónomo Gantt (7 Días)
            </h2>
            <span className="text-xs font-mono text-zinc-500">Gatillos Programados & Handoffs</span>
          </div>
          <QronosErrorBoundary fallbackLabel="Cronograma Gantt">
            <Suspense fallback={<QronosModuleSkeleton label="Cronograma Gantt" />}>
              <QronosGanttScheduler />
            </Suspense>
          </QronosErrorBoundary>
        </section>
      )}

      {/* SEPARADOR HATCHING */}
      {activeTab === 'all' && <QronosHatchingDivider className="my-6" />}

      {/* VISTA 3: GUARDARRAÍLES & BLINDAJE JURÍDICO */}
      {(activeTab === 'all' || activeTab === 'guardrails') && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white font-display flex items-center gap-2">
              <Shield className="w-4 h-4 text-emerald-400" /> Límites de Ejecución & Guardarraíles
            </h2>
            <span className="text-xs font-mono text-zinc-500">Cero Exposición de Secretos</span>
          </div>
          <QronosErrorBoundary fallbackLabel="Guardarraíles">
            <Suspense fallback={<QronosModuleSkeleton label="Guardarraíles" />}>
              <QronosGuardrails />
            </Suspense>
          </QronosErrorBoundary>
        </section>
      )}

      {/* SEPARADOR HATCHING */}
      {activeTab === 'all' && <QronosHatchingDivider className="my-6" />}

      {/* VISTA 4 & 5: BANDEJA DE ACCIONES + MÉTRICAS */}
      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {(activeTab === 'all' || activeTab === 'inbox') && (
          <div className={activeTab === 'inbox' ? 'col-span-12' : 'lg:col-span-6'}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold text-white font-display flex items-center gap-2">
                <Terminal className="w-4 h-4 text-cyan-400" /> Cola de Aprobaciones Humanas
              </h2>
            </div>
            <QronosErrorBoundary fallbackLabel="Bandeja de Aprobaciones">
              <Suspense fallback={<QronosModuleSkeleton label="Bandeja de Aprobaciones" />}>
                <QronosAgentInbox />
              </Suspense>
            </QronosErrorBoundary>
          </div>
        )}

        {(activeTab === 'all' || activeTab === 'insights') && (
          <div className={activeTab === 'insights' ? 'col-span-12' : 'lg:col-span-6'}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold text-white font-display flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#FFEEC8]" /> Panel de Insights & Telemetría
              </h2>
            </div>
            <QronosErrorBoundary fallbackLabel="Insights & Telemetría">
              <Suspense fallback={<QronosModuleSkeleton label="Insights & Telemetría" />}>
                <QronosInsightsDashboard />
              </Suspense>
            </QronosErrorBoundary>
          </div>
        )}
      </div>

    </div>
  );
}