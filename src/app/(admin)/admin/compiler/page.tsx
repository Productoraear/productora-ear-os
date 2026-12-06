'use client';

import React, { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Copy,
  Cpu,
  Crown,
  ExternalLink,
  Gift,
  Layers,
  Loader2,
  Route,
  Send,
  ShieldCheck,
  Sparkles,
  Terminal,
  XCircle,
} from 'lucide-react';
import { MetaCompilerCommandCenter } from '@/components/admin/MetaCompilerCommandCenter';
import { MetaCompilerFsmPanel } from '@/components/admin/MetaCompilerFsmPanel';
import { CeoSkillsRack } from '@/components/admin/CeoSkillsRack';
import { OmegaHybridCompilerPanel } from '@/components/admin/OmegaHybridCompilerPanel';
import {
  ORACLE_PERSONA_CATALOG,
  refineQueryWithOracle,
  type OraclePersona,
  type OracleRefinedResult,
} from '@/lib/oracle/quantum-oracle-engine';
import {
  ADMIN_SYSTEM_SCRIPTS,
  SCRIPT_CATEGORY_METADATA,
  type ScriptCategory,
} from '@/lib/constants/admin-system-scripts';
import { HOME_ACT_PORTAL_ROUTES } from '@/lib/home-acts/home-acts-contract';

/**
 * ══════════════════════════════════════════════════════════════════════════
 * 🏛️ /admin/compiler — CENTRO DE MANDO COMPETITIVO (5 PESTAÑAS · OLED #030305)
 * ══════════════════════════════════════════════════════════════════════════
 * DIRECTIVA SUPREMA P0 (CEO Edwin Agudelo): resucitar el compilador de adorno
 * a centro de mando REAL, integrando —de forma aditiva— los motores que ya
 * existen en el repositorio. No se inventa ningún motor nuevo:
 *   · Pestaña 1 · MetaCompilador FSM: MetaCompilerCommandCenter + FsmPanel.
 *   · Pestaña 2 · Oráculo Multirrol: refineQueryWithOracle (8 roles) +
 *     consulta a /api/oracle/chat con manejo limpio de errores y estado vacío.
 *   · Pestaña 3 · Cartuchos 0 Tokens: CeoSkillsRack (/api/admin/skills).
 *   · Pestaña 4 · Scripts de Rescate: catálogo ADMIN_SYSTEM_SCRIPTS (5 cat.).
 *   · Pestaña 5 · Auditoría de Rutas: sonda en vivo de los 7 accesos Home.
 * Reglas: cero `Math.random`, cero datos simulados; toda sonda muestra datos
 * reales o `SIN_EVIDENCIA`. `requireAdmin` protege las APIs consumidas.
 * ══════════════════════════════════════════════════════════════════════════
 */

type CompilerTabId = 'hybrid' | 'metacompiler' | 'oracle' | 'cartuchos' | 'scripts' | 'rutas';

interface CompilerTab {
  readonly id: CompilerTabId;
  readonly label: string;
  readonly hint: string;
  readonly icon: typeof Cpu;
}

const COMPILER_TABS: readonly CompilerTab[] = Object.freeze([
  { id: 'hybrid', label: 'Compilador Híbrido', hint: 'Cloud / Ollama 24GB · Quirúrgico / Omega', icon: Sparkles },
  { id: 'metacompiler', label: 'MetaCompilador FSM', hint: 'Conectores · puertas · Zod', icon: Cpu },
  { id: 'oracle', label: 'Oráculo Multirrol', hint: '8 roles + /api/oracle/chat', icon: Bot },
  { id: 'cartuchos', label: 'Cartuchos 0 Tokens', hint: '.xlsx · .pdf · dossier', icon: Gift },
  { id: 'scripts', label: 'Scripts de Rescate', hint: '5 categorías · compuertas', icon: Terminal },
  { id: 'rutas', label: 'Auditoría de Rutas', hint: '7 accesos Home en vivo', icon: Route },
]);

export default function CompilerPage(): React.JSX.Element {
  const [activeTab, setActiveTab] = useState<CompilerTabId>('hybrid');

  return (
    <div className="min-h-screen space-y-5 bg-[#030305] p-4 font-sans text-zinc-100 sm:p-6">
      {/* ── Cabecera ejecutiva ─────────────────────────────────────────────── */}
      <header className="flex flex-col gap-3 border-b border-white/10 pb-5 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-[#ecb613]/30 bg-[#ecb613]/10 px-3 py-1 font-mono text-xs font-bold uppercase tracking-wider text-[#ecb613]">
            <Crown className="h-3.5 w-3.5" />
            <span>Consola de Decisión Ejecutiva · EAR OS v13</span>
          </div>
          <h1 className="font-[family-name:var(--font-src-syne)] text-2xl font-black uppercase tracking-tight text-white sm:text-3xl">
            Centro de Mando del Compilador
          </h1>
          <p className="mt-1 max-w-2xl text-xs text-zinc-400">
            Cinco pestañas operativas sobre motores REALES del repositorio: metacompilador FSM,
            oráculo multirrol, cartuchos ejecutivos, scripts de rescate y auditoría de rutas vivas.
            Cero datos simulados.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/cockpit"
            className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3.5 py-1.5 font-mono text-xs text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Layers className="h-3.5 w-3.5 text-cyan-400" />
            <span>Cockpit</span>
          </Link>
          <Link
            href="/admin/command-center"
            className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3.5 py-1.5 font-mono text-xs text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            <span>Command Center</span>
          </Link>
        </div>
      </header>

      {/* ── Barra de pestañas ─────────────────────────────────────────────── */}
      <nav aria-label="Pestañas del compilador" className="flex gap-2 overflow-x-auto pb-1 custom-scrollbar">
        {COMPILER_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              aria-pressed={isActive}
              className={`flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2 text-left transition-all ${isActive
                ? 'border-[#ecb613]/60 bg-[#ecb613]/15 text-white shadow-[0_0_18px_rgba(236,182,19,0.22)]'
                : 'border-white/10 bg-white/[0.02] text-zinc-400 hover:bg-white/5 hover:text-white'
                }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#ecb613]' : 'text-zinc-500'}`} />
              <span className="flex flex-col">
                <span className="font-mono text-xs font-bold uppercase tracking-wide">{tab.label}</span>
                <span className="font-sans text-[10px] text-zinc-500">{tab.hint}</span>
              </span>
            </button>
          );
        })}
      </nav>

      {/* ── Contenido por pestaña ─────────────────────────────────────────── */}
      <section className="space-y-5">
        {activeTab === 'hybrid' && <OmegaHybridCompilerPanel />}
        {activeTab === 'metacompiler' && (
          <div className="space-y-5">
            <MetaCompilerCommandCenter />
            <MetaCompilerFsmPanel />
          </div>
        )}
        {activeTab === 'oracle' && <OracleMultiroleTab />}
        {activeTab === 'cartuchos' && <CeoSkillsRack />}
        {activeTab === 'scripts' && <RescueScriptsTab />}
        {activeTab === 'rutas' && <RouteAuditTab />}
      </section>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
 * PESTAÑA 2 · ORÁCULO & REFINADOR DE PROMPTS MULTIRROL
 * Refina con `refineQueryWithOracle` (8 roles ROLE_DIRECTIVE reales) y permite
 * consultar `/api/oracle/chat`. Manejo limpio de errores HTTP y estado vacío.
 * ══════════════════════════════════════════════════════════════════════════ */

type ChatState =
  | { readonly status: 'idle' }
  | { readonly status: 'loading' }
  | { readonly status: 'ok'; readonly answer: string }
  | { readonly status: 'error'; readonly message: string };

function OracleMultiroleTab(): React.JSX.Element {
  const [persona, setPersona] = useState<OraclePersona>('CEO');
  const [query, setQuery] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);
  const [chat, setChat] = useState<ChatState>({ status: 'idle' });

  // Refinado determinista en cliente con el motor real del Oráculo (0 tokens).
  const refined: OracleRefinedResult | null = useMemo(() => {
    if (query.trim().length === 0) return null;
    return refineQueryWithOracle(query, persona);
  }, [query, persona]);

  const copyRefined = useCallback(async () => {
    if (refined === null) return;
    try {
      await navigator.clipboard.writeText(refined.refinedPrompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Portapapeles denegado: sin efecto colateral.
    }
  }, [refined]);

  const askOracle = useCallback(async () => {
    if (query.trim().length === 0) {
      setChat({ status: 'error', message: 'Escribe una consulta antes de enviar.' });
      return;
    }
    setChat({ status: 'loading' });
    try {
      const response = await fetch('/api/oracle/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: [{ role: 'user', content: query }] }),
      });
      if (!response.ok) {
        setChat({ status: 'error', message: `El Oráculo respondió HTTP ${response.status}.` });
        return;
      }
      const answer = (await response.text()).trim();
      if (answer.length === 0) {
        setChat({ status: 'error', message: 'Respuesta vacía del Oráculo: SIN_EVIDENCIA.' });
        return;
      }
      setChat({ status: 'ok', answer });
    } catch {
      setChat({ status: 'error', message: 'No se pudo contactar con /api/oracle/chat.' });
    }
  }, [query]);

  return (
    <div className="space-y-4">
      <div className="rounded-3xl border border-white/10 bg-[#09090d] p-5">
        <div className="mb-3 flex items-center gap-2">
          <Bot className="h-4 w-4 text-cyan-400" />
          <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-white">
            Oráculo & Refinador de Prompts Multirrol
          </h2>
        </div>

        {/* Selector de rol (8 roles ROLE_DIRECTIVE del motor real). */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {ORACLE_PERSONA_CATALOG.map((descriptor) => {
            const isActive = persona === descriptor.id;
            return (
              <button
                key={descriptor.id}
                type="button"
                onClick={() => setPersona(descriptor.id)}
                aria-pressed={isActive}
                className={`rounded-xl border px-2.5 py-2 text-left transition-all ${isActive
                  ? 'border-cyan-500/50 bg-cyan-500/15 text-white'
                  : 'border-white/10 bg-white/[0.02] text-zinc-400 hover:bg-white/5 hover:text-white'
                  }`}
              >
                <span className="block font-mono text-[11px] font-bold uppercase">{descriptor.label}</span>
                <span className="mt-0.5 block text-[10px] leading-tight text-zinc-500">{descriptor.purpose}</span>
              </button>
            );
          })}
        </div>

        <textarea
          rows={4}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Describe la visión o la duda: p. ej. «Los novios piden rebajar 100 € porque otra finca les regala la barra libre»."
          className="mt-3 w-full resize-y rounded-2xl border border-white/15 bg-black/60 p-3 text-sm text-white placeholder-zinc-500 focus:border-[#ecb613] focus:outline-none"
        />

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void copyRefined()}
            disabled={refined === null}
            className="flex items-center gap-1.5 rounded-xl bg-[#ecb613] px-4 py-2 font-mono text-xs font-bold uppercase text-black transition-colors hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Copy className="h-3.5 w-3.5" />
            {copied ? 'Copiado' : 'Copiar prompt refinado'}
          </button>
          <button
            type="button"
            onClick={() => void askOracle()}
            disabled={chat.status === 'loading'}
            className="flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/20 px-4 py-2 font-mono text-xs font-bold uppercase text-cyan-300 transition-colors hover:bg-cyan-500/30 disabled:opacity-40"
          >
            {chat.status === 'loading' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            Preguntar al Oráculo
          </button>
        </div>
      </div>

      {refined === null ? (
        <p className="rounded-2xl border border-white/10 bg-[#09090d] p-4 font-mono text-[11px] text-zinc-500">
          Escribe una consulta para que el motor del Oráculo refine el prompt del rol seleccionado.
        </p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-white/10 bg-[#09090d] p-4">
            <p className="mb-2 flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-400">
              <ShieldCheck className="h-3.5 w-3.5" /> Prompt refinado · {refined.persona}
            </p>
            <pre className="whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-zinc-200">
              {refined.refinedPrompt}
            </pre>
          </div>
          <div className="space-y-3">
            <div className="rounded-2xl border border-white/10 bg-[#09090d] p-4">
              <p className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#ecb613]">
                Palancas tácticas
              </p>
              <ul className="space-y-1">
                {refined.tacticalLevers.map((lever, index) => (
                  <li key={`${lever}-${index}`} className="flex items-start gap-1.5 text-[11px] text-zinc-300">
                    <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-[#ecb613]" />
                    <span>{lever}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#09090d] p-4">
              <p className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-400">
                Acción sugerida
              </p>
              <p className="text-[11px] text-zinc-300">{refined.suggestedAction}</p>
            </div>
          </div>
        </div>
      )}

      {chat.status === 'error' && (
        <div className="flex items-start gap-2 rounded-2xl border border-rose-500/30 bg-rose-950/20 p-4 text-[11px] text-rose-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{chat.message}</span>
        </div>
      )}
      {chat.status === 'ok' && (
        <div className="rounded-2xl border border-emerald-500/25 bg-emerald-950/10 p-4">
          <p className="mb-2 flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5" /> Respuesta de /api/oracle/chat
          </p>
          <pre className="whitespace-pre-wrap break-words text-[11px] leading-relaxed text-zinc-200">
            {chat.answer}
          </pre>
        </div>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
 * PESTAÑA 4 · CONSOLA DE SCRIPTS DE RESCATE & SANIDAD
 * Catálogo ADMIN_SYSTEM_SCRIPTS (5 categorías) con su comando literal y su
 * compuerta. La UI NO ejecuta shell (seguridad): copia el comando y muestra la
 * compuerta asociada. Los scripts peligrosos se marcan explícitamente.
 * ══════════════════════════════════════════════════════════════════════════ */

const SCRIPT_CATEGORY_ORDER: readonly ScriptCategory[] = Object.freeze([
  'runtime_resilience',
  'type_sanity',
  'database_seeds',
  'payments_webhooks',
  'maintenance_housekeeping',
]);

function RescueScriptsTab(): React.JSX.Element {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyCommand = useCallback(async (id: string, command: string) => {
    try {
      await navigator.clipboard.writeText(command);
      setCopiedId(id);
      setTimeout(() => setCopiedId((current) => (current === id ? null : current)), 1600);
    } catch {
      // Portapapeles denegado: sin efecto colateral.
    }
  }, []);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#ecb613]/25 bg-[#0b0b10] p-4">
        <div className="flex items-center gap-2">
          <Terminal className="h-4 w-4 text-[#ecb613]" />
          <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-white">
            Consola de Scripts de Rescate & Sanidad
          </h2>
        </div>
        <p className="mt-1 max-w-3xl text-[11px] leading-relaxed text-zinc-400">
          Catálogo canónico del ecosistema en 5 categorías. Copia el comando y ejecútalo en la
          terminal del servidor; aquí nunca se lanza shell desde el navegador (SEC-1). Los scripts
          marcados como peligrosos exigen confirmación humana en consola.
        </p>
      </div>

      {SCRIPT_CATEGORY_ORDER.map((category) => {
        const meta = SCRIPT_CATEGORY_METADATA[category];
        const scripts = ADMIN_SYSTEM_SCRIPTS.filter((script) => script.category === category);
        return (
          <section key={category} className="rounded-2xl border border-white/10 bg-[#09090d] p-4">
            <header className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: meta.color }} aria-hidden="true" />
                <h3 className="font-mono text-[11px] font-bold uppercase tracking-wider text-white">
                  {meta.label}
                </h3>
              </div>
              <span className="font-mono text-[10px] text-zinc-500">{scripts.length} scripts</span>
            </header>
            <p className="mb-2 text-[10px] text-zinc-500">{meta.desc}</p>
            <ul className="space-y-2">
              {scripts.map((script) => (
                <li
                  key={script.id}
                  className="rounded-xl border border-white/5 bg-black/40 p-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-[11px] font-bold text-zinc-100">
                      {script.isDangerous ? (
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      )}
                      {script.name}
                      <span className="rounded border border-white/10 px-1.5 py-0.5 font-mono text-[9px] uppercase text-zinc-400">
                        {script.badge}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyCommand(script.id, script.command)}
                      className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 font-mono text-[10px] text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
                    >
                      {copiedId === script.id ? (
                        <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      {copiedId === script.id ? 'Copiado' : 'Copiar'}
                    </button>
                  </div>
                  <p className="mt-1 text-[10px] text-zinc-500">{script.description}</p>
                  <code className="mt-1.5 block overflow-x-auto rounded-lg bg-black/60 px-2 py-1 font-mono text-[10px] text-[#a5f3d0]">
                    {script.command}
                  </code>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
 * PESTAÑA 5 · AUDITORÍA DE RUTAS & ENLACES VIVOS
 * Sondea EN VIVO (fetch same-origin) los 7 accesos de la Home y las rutas
 * críticas. Muestra el HTTP real de cada una o `SIN_EVIDENCIA` si la red falla.
 * Cero datos simulados: la píldora de estado refleja la respuesta del servidor.
 * ══════════════════════════════════════════════════════════════════════════ */

interface RouteProbe {
  readonly path: string;
  readonly label: string;
}

const SEVEN_ACCESS_PROBES: readonly RouteProbe[] = Object.freeze(
  (Object.keys(HOME_ACT_PORTAL_ROUTES) as Array<keyof typeof HOME_ACT_PORTAL_ROUTES>).map((key) => ({
    path: HOME_ACT_PORTAL_ROUTES[key],
    label: `Acceso · ${key}`,
  })),
);

const CRITICAL_ROUTE_PROBES: readonly RouteProbe[] = Object.freeze([
  { path: '/', label: 'Home' },
  { path: '/calculadora', label: 'Presupuestador' },
  { path: '/cotizador', label: 'Cotizador' },
  { path: '/reservar/solista', label: 'Reserva solista' },
  { path: '/licitaciones', label: 'Licitaciones B2G' },
  { path: '/proveedores', label: 'Directorio proveedores' },
  { path: '/admin/compiler', label: 'Este compilador' },
]);

type ProbeStatus =
  | { readonly state: 'pending' }
  | { readonly state: 'ok'; readonly http: number }
  | { readonly state: 'fail'; readonly http: number }
  | { readonly state: 'error'; readonly message: string };

function RouteAuditTab(): React.JSX.Element {
  const [results, setResults] = useState<Record<string, ProbeStatus>>({});
  const [running, setRunning] = useState<boolean>(false);

  const probeAll = useCallback(async () => {
    setRunning(true);
    const targets: readonly RouteProbe[] = [...SEVEN_ACCESS_PROBES, ...CRITICAL_ROUTE_PROBES];
    const pending: Record<string, ProbeStatus> = {};
    for (const target of targets) pending[target.path] = { state: 'pending' };
    setResults(pending);

    await Promise.all(
      targets.map(async (target) => {
        try {
          // `redirect: 'manual'` para leer el status real sin seguir bucles de 307.
          const response = await fetch(target.path, {
            method: 'GET',
            redirect: 'manual',
            cache: 'no-store',
            credentials: 'same-origin',
          });
          const http = response.status;
          const next: ProbeStatus =
            http >= 200 && http < 400 ? { state: 'ok', http } : { state: 'fail', http };
          setResults((previous) => ({ ...previous, [target.path]: next }));
        } catch {
          setResults((previous) => ({
            ...previous,
            [target.path]: { state: 'error', message: 'SIN_EVIDENCIA' },
          }));
        }
      }),
    );
    setRunning(false);
  }, []);

  const renderRow = (target: RouteProbe): React.JSX.Element => {
    const status: ProbeStatus = results[target.path] ?? { state: 'pending' };
    let pill: React.JSX.Element;
    if (status.state === 'pending') {
      pill = (
        <span className="flex items-center gap-1 font-mono text-[10px] text-zinc-500">
          <Activity className="h-3 w-3" /> sin sondear
        </span>
      );
    } else if (status.state === 'ok') {
      pill = (
        <span className="flex items-center gap-1 font-mono text-[10px] font-bold text-emerald-400">
          <CheckCircle2 className="h-3 w-3" /> HTTP {status.http}
        </span>
      );
    } else if (status.state === 'fail') {
      pill = (
        <span className="flex items-center gap-1 font-mono text-[10px] font-bold text-rose-400">
          <XCircle className="h-3 w-3" /> HTTP {status.http}
        </span>
      );
    } else {
      pill = (
        <span className="flex items-center gap-1 font-mono text-[10px] font-bold text-amber-300">
          <AlertTriangle className="h-3 w-3" /> {status.message}
        </span>
      );
    }

    return (
      <li
        key={target.path}
        className="flex items-center justify-between gap-2 rounded-lg border border-white/5 bg-black/40 px-2.5 py-1.5"
      >
        <span className="min-w-0 truncate">
          <span className="font-mono text-[11px] text-zinc-200">{target.path}</span>
          <span className="ml-2 text-[10px] text-zinc-500">{target.label}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <Link
            href={target.path}
            className="text-zinc-500 transition-colors hover:text-[#ecb613]"
            aria-label={`Abrir ${target.path}`}
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
          {pill}
        </span>
      </li>
    );
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#ecb613]/25 bg-[#0b0b10] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Route className="h-4 w-4 text-[#ecb613]" />
            <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-white">
              Auditoría de Rutas & Enlaces Vivos
            </h2>
          </div>
          <button
            type="button"
            onClick={() => void probeAll()}
            disabled={running}
            className="flex items-center gap-1.5 rounded-xl bg-[#ecb613] px-4 py-2 font-mono text-xs font-bold uppercase text-black transition-colors hover:bg-amber-300 disabled:opacity-40"
          >
            {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Activity className="h-3.5 w-3.5" />}
            Sondear rutas
          </button>
        </div>
        <p className="mt-1 max-w-3xl text-[11px] leading-relaxed text-zinc-400">
          Sonda en vivo las 7 rutas de acceso de la Home y las rutas críticas de conversión.
          Muestra el HTTP real de cada una; una ruta que no responde se declara{' '}
          <span className="font-mono text-amber-300">SIN_EVIDENCIA</span>, nunca verde por defecto.
        </p>
      </div>

      <section className="rounded-2xl border border-white/10 bg-[#09090d] p-4">
        <h3 className="mb-2 font-mono text-[11px] font-bold uppercase tracking-wider text-zinc-300">
          Los 7 accesos de la Home
        </h3>
        <ul className="space-y-1.5">{SEVEN_ACCESS_PROBES.map(renderRow)}</ul>
      </section>

      <section className="rounded-2xl border border-white/10 bg-[#09090d] p-4">
        <h3 className="mb-2 font-mono text-[11px] font-bold uppercase tracking-wider text-zinc-300">
          Rutas críticas de conversión
        </h3>
        <ul className="space-y-1.5">{CRITICAL_ROUTE_PROBES.map(renderRow)}</ul>
      </section>
    </div>
  );
}




