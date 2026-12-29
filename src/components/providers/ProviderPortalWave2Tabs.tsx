'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  Download,
  Flame,
  Image as ImageIcon,
  Layers,
  PauseCircle,
  PlayCircle,
  QrCode,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload,
  Users,
  Video,
} from 'lucide-react';
import {
  interpolateTemplate,
  type LeadTemperature,
  type ProviderWorkspacePayload,
  type SlaStage,
  type WorkspaceLeadItem,
} from '@/lib/portal/provider-workspace-shared';

const MONTHS_PER_YEAR = 12;

export type Wave2PanelMode = 'embudo' | 'multimedia' | 'reputacion' | 'wallet_roi';

interface ProviderPortalWave2TabsProps {
  readonly providerSlug: string;
  readonly mode: Wave2PanelMode;
}

const TEMP_BADGE: Readonly<Record<LeadTemperature, { label: string; cls: string }>> = {
  LISTO_PARA_FIANZA: {
    label: 'LISTO PARA FIANZA',
    cls: 'border-emerald-400/50 bg-emerald-950/50 text-emerald-300',
  },
  TIBIO: {
    label: 'TIBIO',
    cls: 'border-[#FFEEC8]/50 bg-[#FFEEC8]/15 text-[#FFEEC8]',
  },
  FRIO: {
    label: 'FRÍO',
    cls: 'border-zinc-500/40 bg-zinc-900/60 text-zinc-300',
  },
};

const SLA_LABEL: Readonly<Record<SlaStage, string>> = {
  '0H': '0 h · Recién recibido',
  '12H': '12 h · Recordatorio operativo',
  '20H': '20 h · Ventana crítica antes de escalar',
  '24H': '24 h · Escalado al candidato #2',
};

function formatEur(cents: number): string {
  return `${(cents / 100).toLocaleString('es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} €`;
}

export function ProviderPortalWave2Tabs({
  providerSlug,
  mode,
}: ProviderPortalWave2TabsProps): React.JSX.Element {
  const [workspace, setWorkspace] = useState<ProviderWorkspacePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const [videoProvider, setVideoProvider] = useState<'youtube' | 'vimeo'>('youtube');
  const [videoId, setVideoId] = useState('');
  const [videoTitle, setVideoTitle] = useState('');

  const [roiTicketEur, setRoiTicketEur] = useState(1400);
  const [roiMonthlyEvents, setRoiMonthlyEvents] = useState(3);
  const [pauseReason, setPauseReason] = useState('Agenda completa temporalmente este mes');
  const [reviewReplyMap, setReviewReplyMap] = useState<Record<string, string>>({});

  const fetchWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/portal/proveedor/workspace?slug=${encodeURIComponent(providerSlug)}`,
        { signal: AbortSignal.timeout(8000) },
      );
      const json = (await res.json()) as {
        ok: boolean;
        workspace?: ProviderWorkspacePayload;
        error?: string;
      };
      if (res.ok && json.ok && json.workspace) {
        setWorkspace(json.workspace);
        if (!selectedLeadId && json.workspace.leads.length > 0) {
          setSelectedLeadId(json.workspace.leads[0]?.id ?? null);
        }
      }
    } catch {
      setNotice('No se pudo sincronizar el panel ahora. Reintenta en unos segundos.');
    } finally {
      setLoading(false);
    }
  }, [providerSlug, selectedLeadId]);

  useEffect(() => {
    void fetchWorkspace();
  }, [fetchWorkspace]);

  async function runAction(
    actionName: string,
    payload: Record<string, unknown>,
    successMsg: string,
  ): Promise<void> {
    setBusyAction(actionName);
    setNotice(null);
    try {
      const res = await fetch('/api/portal/proveedor/workspace', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ providerSlug, action: actionName, ...payload }),
        signal: AbortSignal.timeout(8000),
      });
      const json = (await res.json()) as {
        ok: boolean;
        workspace?: ProviderWorkspacePayload;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.workspace) {
        setNotice(json.error || 'No se pudo completar la acción.');
        return;
      }
      setWorkspace(json.workspace);
      setNotice(successMsg);
    } catch {
      setNotice('Tiempo de espera agotado al guardar cambios.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleFileUpload(fileList: FileList | null): Promise<void> {
    if (!fileList || fileList.length === 0 || !workspace) return;
    setUploadError(null);
    setBusyAction('UPLOAD_MEDIA');
    try {
      for (const file of Array.from(fileList)) {
        const fd = new FormData();
        fd.append('file', file);
        const res = await fetch(
          `/api/vendor/media/upload?vendorId=${encodeURIComponent(workspace.vendorId)}`,
          { method: 'POST', body: fd, signal: AbortSignal.timeout(8000) },
        );
        const json = (await res.json()) as { success?: boolean; error?: string };
        if (!res.ok || !json.success) {
          setUploadError(json.error || `Error al subir ${file.name}.`);
          break;
        }
      }
      await fetchWorkspace();
    } catch {
      setUploadError('Error de red al subir la galería WebP.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDeleteMedia(assetId: string): Promise<void> {
    if (!workspace) return;
    setBusyAction(`DEL_${assetId}`);
    try {
      await fetch(
        `/api/vendor/media/upload?id=${encodeURIComponent(assetId)}&vendorId=${encodeURIComponent(workspace.vendorId)}`,
        { method: 'DELETE', signal: AbortSignal.timeout(8000) },
      );
      await fetchWorkspace();
    } finally {
      setBusyAction(null);
    }
  }

  if (loading && !workspace) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#07070a] p-6 font-mono text-xs text-[#BDBAB3]">
        Sincronizando métricas reales, bandeja de leads y cartera de proveedor...
      </div>
    );
  }

  if (!workspace) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#07070a] p-6 text-xs text-[#BDBAB3]">
        No se pudo cargar el espacio de proveedor.{' '}
        <button
          type="button"
          onClick={() => void fetchWorkspace()}
          className="text-[#FFEEC8] underline"
        >
          Reintentar
        </button>
      </div>
    );
  }

  const activeLead: WorkspaceLeadItem | null =
    workspace.leads.find((l) => l.id === selectedLeadId) ?? workspace.leads[0] ?? null;

  return (
    <div className="space-y-6">
      {/* Cabecera contextual por vertical (6 verticales canónicas) */}
      <div className="rounded-2xl border border-[#FFEEC8]/30 bg-[#09090d] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-[2px] border border-[#FFEEC8]/40 bg-[#FFEEC8]/15 font-mono text-[10px] uppercase tracking-wider text-[#FFEEC8]">
              Vertical: {workspace.verticalContext.badge}
            </span>
            <span className="px-2.5 py-0.5 rounded-[2px] border border-white/15 bg-white/5 font-mono text-[10px] uppercase tracking-wider text-[#BDBAB3]">
              Plan: {workspace.membershipTier === 'SOVEREIGN_FOUNDER' ? 'Fundador (0% comisión)' : workspace.membershipTier === 'CLAIMED_PRO' ? 'Pro Verificado' : 'Directorio Gratuito (sin límite de métricas)'}
            </span>
            {workspace.pausedVisibility ? (
              <span className="px-2.5 py-0.5 rounded-[2px] border border-amber-400/50 bg-amber-950/50 font-mono text-[10px] uppercase tracking-wider text-amber-200">
                Pausa Gratuita Activa
              </span>
            ) : null}
          </div>
          <h3 className="font-serif text-xl text-[#FFFBF2]">{workspace.verticalContext.headline}</h3>
          <p className="font-mono text-[11px] text-[#BDBAB3]">
            Foco KPI: {workspace.verticalContext.kpiFocus}
          </p>
        </div>

        <ul className="space-y-1 text-xs text-[#BDBAB3]">
          {workspace.verticalContext.checklist.map((item) => (
            <li key={item} className="flex items-center gap-2">
              <CheckCircle2 size={13} className="shrink-0 text-[#FFEEC8]" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      {notice ? (
        <div className="rounded-[2px] border border-[#FFEEC8]/50 bg-[#FFEEC8]/10 px-4 py-2.5 text-xs text-[#FFEEC8] flex items-center justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="font-mono text-[10px] underline">
            Cerrar
          </button>
        </div>
      ) : null}

      {/* MODO 1: EMBUDO 5 PASOS + BANDEJA VENDOR THREAD + SLA 24H + CSV */}
      {mode === 'embudo' && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-white/10 bg-[#07070a]/90 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#FFFBF2] uppercase tracking-wide flex items-center gap-2">
                  <Activity size={16} className="text-[#FFEEC8]" />
                  Embudo Visual en 5 Pasos (Métricas reales sin capar)
                </h3>
                <p className="text-xs text-[#BDBAB3]">
                  Todos los planes ven impresiones, consultas, lectura de propuestas, retenciones 24h y cierres en tiempo real.
                </p>
              </div>
              <a
                href={`/api/portal/proveedor/leads/export?slug=${encodeURIComponent(workspace.providerSlug)}`}
                className="inline-flex items-center gap-2 rounded-[2px] border border-white/20 bg-white/5 px-4 py-2 font-mono text-xs text-[#FFFBF2] hover:border-[#FFEEC8] hover:text-[#FFEEC8] transition-colors"
              >
                <Download size={14} />
                <span>Exportar Leads CSV (Gratis)</span>
              </a>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {workspace.funnel.map((step) => (
                <div
                  key={step.step}
                  className="rounded-[2px] border border-white/10 bg-[#0b0b0f] p-4 space-y-1"
                >
                  <span className="font-mono text-[10px] text-[#FFEEC8] uppercase">
                    Paso {step.step}
                  </span>
                  <p className="font-serif text-2xl text-[#FFFBF2] tabular-nums">{step.count}</p>
                  <p className="text-xs text-[#BDBAB3]">{step.label}</p>
                  <span className="block font-mono text-[10px] text-emerald-400">
                    {step.conversionPct}% paso
                  </span>
                </div>
              ))}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Lista de Leads */}
            <div className="lg:col-span-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-mono text-xs uppercase tracking-wider text-[#FFEEC8]">
                  Buzón de Solicitudes ({workspace.leads.length})
                </h4>
                <button
                  type="button"
                  onClick={() => void fetchWorkspace()}
                  className="inline-flex items-center gap-1 font-mono text-[11px] text-[#BDBAB3] hover:text-[#FFEEC8]"
                >
                  <RefreshCw size={12} /> Actualizar
                </button>
              </div>

              {workspace.leads.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-[#07070a] p-5 text-xs text-[#BDBAB3]">
                  Aún no han entrado solicitudes en tu bandeja para esta ficha.
                </div>
              ) : (
                workspace.leads.map((lead) => {
                  const temp = TEMP_BADGE[lead.temperature];
                  const isActive = activeLead?.id === lead.id;
                  return (
                    <button
                      key={lead.id}
                      type="button"
                      onClick={() => setSelectedLeadId(lead.id)}
                      className={`w-full text-left rounded-[2px] border p-4 transition-colors space-y-2 ${
                        isActive
                          ? 'border-[#FFEEC8] bg-[#FFEEC8]/10'
                          : 'border-white/10 bg-[#09090d] hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-sm text-[#FFFBF2]">{lead.clientName}</strong>
                        <span className={`px-2 py-0.5 rounded-[2px] border font-mono text-[9px] ${temp.cls}`}>
                          <Flame size={10} className="inline mr-1" />
                          {temp.label}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-[#BDBAB3]">
                        <span>{lead.eventDate || 'Fecha flexible'}</span>
                        <span>· {lead.pax} pax</span>
                        <span className="text-[#FFEEC8] font-bold">{formatEur(lead.budgetCents)}</span>
                      </div>
                      <div className="flex items-center justify-between font-mono text-[10px]">
                        <span className="text-amber-300 flex items-center gap-1">
                          <Clock size={11} /> {SLA_LABEL[lead.slaStage]}
                        </span>
                        <span className="text-[#BDBAB3]">Estado: {lead.status}</span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Hilo activo + Plantillas + Aceptar 1 clic 24h */}
            <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#07070a]/90 p-5 space-y-4">
              {!activeLead ? (
                <p className="text-xs text-[#BDBAB3]">Selecciona una solicitud para responder o aceptar la retención de 24 h.</p>
              ) : (
                <>
                  <div className="border-b border-white/10 pb-4 flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h4 className="font-serif text-xl text-[#FFFBF2]">{activeLead.clientName}</h4>
                      <p className="font-mono text-xs text-[#BDBAB3]">
                        Teléfono: {activeLead.unlockedByVendor ? activeLead.clientPhoneMasked : 'Protegido hasta reserva'} · {activeLead.pax} invitados · Presupuesto {formatEur(activeLead.budgetCents)}
                      </p>
                      <p className="mt-1 font-mono text-[11px] text-[#FFEEC8]">
                        Ventana SLA 24 h: {SLA_LABEL[activeLead.slaStage]} ({activeLead.slaRemainingMinutes} min restantes)
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {!activeLead.unlockedByVendor && (
                        <button
                          type="button"
                          disabled={busyAction === 'UNLOCK_LEAD_WITH_CREDITS'}
                          onClick={() =>
                            void runAction(
                              'UNLOCK_LEAD_WITH_CREDITS',
                              { leadId: activeLead.id },
                              `Solicitud desbloqueada (-${activeLead.unlockCreditCost} créditos de proveedor).`,
                            )
                          }
                          className="rounded-[2px] border border-[#FFEEC8] bg-[#FFEEC8]/15 px-3 py-2 font-mono text-xs text-[#FFEEC8] hover:bg-[#FFEEC8] hover:text-[#080807]"
                        >
                          Desbloquear lead ({activeLead.unlockCreditCost} créditos)
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={busyAction === 'ACCEPT_HOLD_24H' || activeLead.status === 'ACCEPTED'}
                        onClick={() =>
                          void runAction(
                            'ACCEPT_HOLD_24H',
                            { leadId: activeLead.id },
                            'Retención 24 h aceptada con Stripe Connect (captura manual PSD2).',
                          )
                        }
                        className="rounded-[2px] border border-emerald-400 bg-emerald-500/20 px-4 py-2 font-mono text-xs font-bold text-emerald-200 hover:bg-emerald-400 hover:text-[#080807] disabled:opacity-50"
                      >
                        {activeLead.status === 'ACCEPTED'
                          ? 'Retención 24h Aceptada'
                          : 'Aceptar en 1 clic (Retención 24h Connect)'}
                      </button>
                    </div>
                  </div>

                  {/* Hilo VendorThread */}
                  <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                    {activeLead.threads.length === 0 ? (
                      <p className="text-xs text-[#BDBAB3]">Sin mensajes aún en este hilo.</p>
                    ) : (
                      activeLead.threads.map((msg) => (
                        <div
                          key={msg.id}
                          className={`rounded-[2px] border p-3 text-xs ${
                            msg.sender === 'VENDOR'
                              ? 'border-[#FFEEC8]/40 bg-[#FFEEC8]/10 text-[#FFFBF2] ml-6'
                              : msg.sender === 'SYSTEM'
                                ? 'border-emerald-500/30 bg-emerald-950/30 text-emerald-200'
                                : 'border-white/10 bg-[#0b0b0f] text-[#BDBAB3] mr-6'
                          }`}
                        >
                          <div className="flex items-center justify-between font-mono text-[10px] opacity-75 mb-1">
                            <span>{msg.sender}</span>
                            <span>{new Date(msg.createdAt).toLocaleString('es-ES')}</span>
                          </div>
                          <p>{msg.body}</p>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Plantillas rápidas con variables */}
                  <div className="space-y-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#BDBAB3]">
                      Plantillas rápidas con variables:
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {workspace.templates.map((tpl) => (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() =>
                            setReplyBody(
                              interpolateTemplate(tpl.bodyTemplate, {
                                clientName: activeLead.clientName,
                                businessName: workspace.businessName,
                                eventDate: activeLead.eventDate,
                                pax: activeLead.pax,
                                budgetCents: activeLead.budgetCents,
                              }),
                            )
                          }
                          className="rounded-[2px] border border-white/15 bg-white/5 px-2.5 py-1 font-mono text-[11px] text-[#FFEEC8] hover:border-[#FFEEC8]"
                        >
                          {tpl.title}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <textarea
                      rows={2}
                      value={replyBody}
                      onChange={(e) => setReplyBody(e.target.value)}
                      placeholder="Escribe tu respuesta al cliente..."
                      className="flex-1 rounded-[2px] border border-white/15 bg-[#080807] p-2.5 text-xs text-[#FFFBF2] focus:border-[#FFEEC8] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={busyAction === 'SEND_THREAD_REPLY' || replyBody.trim().length < 2}
                      onClick={() => {
                        const text = replyBody.trim();
                        setReplyBody('');
                        void runAction(
                          'SEND_THREAD_REPLY',
                          { leadId: activeLead.id, body: text },
                          'Mensaje enviado al hilo del cliente.',
                        );
                      }}
                      className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#FFEEC8] px-4 py-2 font-mono text-xs font-bold text-[#080807] hover:bg-[#FFEEC8] disabled:opacity-50"
                    >
                      <Send size={13} /> Enviar
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODO 2: GALERÍA WEBP DRAG & DROP SIN MARCAS DE AGUA + VÍDEOS YOUTUBE/VIMEO */}
      {mode === 'multimedia' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#07070a]/90 p-5 space-y-4">
            <h3 className="text-base font-bold text-[#FFFBF2] uppercase flex items-center gap-2">
              <ImageIcon size={16} className="text-[#FFEEC8]" />
              Galería WebP Drag & Drop (Filtro Anti-Marcas de Agua)
            </h3>

            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                void handleFileUpload(e.dataTransfer.files);
              }}
              className={`flex flex-col items-center justify-center rounded-[2px] border border-dashed p-6 text-center cursor-pointer transition-colors ${
                dragActive ? 'border-[#FFEEC8] bg-[#FFEEC8]/10' : 'border-white/20 bg-[#09090d]'
              }`}
            >
              <Upload size={22} className="text-[#FFEEC8] mb-2" />
              <span className="text-sm text-[#FFFBF2] font-medium">
                Arrastra imágenes WebP / JPEG / PNG limpias (sin marcas de agua)
              </span>
              <span className="mt-1 font-mono text-[11px] text-[#BDBAB3]">
                Revisión automática anti-sellos de terceros · Máx. 25 MB por archivo
              </span>
              <input
                type="file"
                accept="image/webp,image/jpeg,image/png"
                multiple
                onChange={(e) => void handleFileUpload(e.target.files)}
                className="sr-only"
              />
            </label>

            {uploadError ? (
              <p className="rounded-[2px] border border-red-500/40 bg-red-950/30 p-3 text-xs text-red-200 flex items-center gap-2">
                <AlertTriangle size={14} /> {uploadError}
              </p>
            ) : null}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {workspace.media.items.map((asset) => (
                <div
                  key={asset.id}
                  className="rounded-[2px] border border-white/10 bg-[#0b0b0f] overflow-hidden flex flex-col justify-between"
                >
                  {asset.type === 'IMAGE' ? (
                    <div className="aspect-[3/4] w-full overflow-hidden bg-black">
                      <img
                        src={asset.url}
                        alt={asset.fileName}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className="aspect-[3/4] flex items-center justify-center p-3 text-xs font-mono text-[#BDBAB3]">
                      {asset.fileName}
                    </div>
                  )}
                  <div className="p-2 flex items-center justify-between gap-2 text-[10px] font-mono text-[#BDBAB3]">
                    <span className="truncate">{asset.fileName}</span>
                    <button
                      type="button"
                      onClick={() => void handleDeleteMedia(asset.id)}
                      aria-label={`Eliminar ${asset.fileName}`}
                      className="text-red-300 hover:text-red-200"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#07070a]/90 p-5 space-y-4">
            <h3 className="text-base font-bold text-[#FFFBF2] uppercase flex items-center gap-2">
              <Video size={16} className="text-[#FFEEC8]" />
              Vídeos por ID (YouTube Sin Cookies / Vimeo)
            </h3>
            <div className="space-y-3">
              <div className="flex gap-2">
                {(['youtube', 'vimeo'] as const).map((prov) => (
                  <button
                    key={prov}
                    type="button"
                    onClick={() => setVideoProvider(prov)}
                    className={`flex-1 rounded-[2px] border py-2 font-mono text-xs uppercase ${
                      videoProvider === prov
                        ? 'border-[#FFEEC8] bg-[#FFEEC8]/15 text-[#FFEEC8]'
                        : 'border-white/15 bg-[#09090d] text-[#BDBAB3]'
                    }`}
                  >
                    {prov}
                  </button>
                ))}
              </div>

              <input
                type="text"
                value={videoId}
                onChange={(e) => setVideoId(e.target.value)}
                placeholder={videoProvider === 'youtube' ? 'ID YouTube (ej. tx3Jc5A-0Lk)' : 'ID numérico Vimeo'}
                className="w-full rounded-[2px] border border-white/15 bg-[#080807] px-3 py-2 text-xs text-[#FFFBF2]"
              />
              <input
                type="text"
                value={videoTitle}
                onChange={(e) => setVideoTitle(e.target.value)}
                placeholder="Título del vídeo en directo"
                className="w-full rounded-[2px] border border-white/15 bg-[#080807] px-3 py-2 text-xs text-[#FFFBF2]"
              />
              <button
                type="button"
                disabled={busyAction === 'SAVE_VIDEO_EMBED' || !videoId.trim() || !videoTitle.trim()}
                onClick={() => {
                  const cleanId = videoId.trim();
                  const cleanTitle = videoTitle.trim();
                  setVideoId('');
                  setVideoTitle('');
                  void runAction(
                    'SAVE_VIDEO_EMBED',
                    { provider: videoProvider, videoId: cleanId, title: cleanTitle },
                    'Vídeo añadido con embed seguro sin cookies.',
                  );
                }}
                className="w-full rounded-[2px] bg-[#FFEEC8] py-2 font-mono text-xs font-bold text-[#080807] hover:bg-[#FFEEC8] disabled:opacity-50"
              >
                Añadir vídeo por ID
              </button>
            </div>

            <div className="space-y-3 pt-2">
              {workspace.media.videos.map((v) => (
                <div key={v.id} className="rounded-[2px] border border-white/10 bg-[#0b0b0f] p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <strong className="text-[#FFFBF2]">{v.title}</strong>
                    <button
                      type="button"
                      onClick={() =>
                        void runAction('DELETE_VIDEO_EMBED', { id: v.id }, 'Vídeo retirado.')
                      }
                      className="text-red-300"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                  <div className="aspect-[3/2] w-full overflow-hidden rounded-[2px] border border-white/10">
                    <iframe
                      src={v.embedUrl}
                      title={v.title}
                      allowFullScreen
                      className="h-full w-full border-0"
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* MODO 3: /VALORAR/[SLUG] + QR DESCARGABLE + WIDGET/SELLO OFICIAL */}
      {mode === 'reputacion' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#07070a]/90 p-5 space-y-4">
            <h3 className="text-base font-bold text-[#FFFBF2] uppercase flex items-center gap-2">
              <QrCode size={16} className="text-[#FFEEC8]" />
              Enlace /valorar y QR Descargable
            </h3>
            <p className="text-xs text-[#BDBAB3]">
              Entrega este código QR al finalizar cada evento o envíalo por WhatsApp para recoger opiniones verificadas reales.
            </p>
            <div className="flex items-center gap-4">
              <img
                src={workspace.reputation.qrSvgDataUri}
                alt={`QR Valorar ${workspace.businessName}`}
                width={112}
                height={112}
                className="h-28 w-28 rounded-[2px] border border-[#FFEEC8]/40 bg-[#FFFBF2] p-1.5"
              />
              <div className="space-y-2 text-xs">
                <p className="font-mono text-[11px] text-[#FFEEC8] break-all">
                  {workspace.reputation.valorarPath}
                </p>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={workspace.reputation.qrSvgDataUri}
                    download={`qr-valorar-${workspace.providerSlug}.svg`}
                    className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#FFEEC8] px-3 py-1.5 font-mono text-[11px] font-bold text-[#080807]"
                  >
                    <Download size={12} /> Descargar QR SVG
                  </a>
                  <Link
                    href={workspace.reputation.valorarPath}
                    target="_blank"
                    className="inline-flex items-center gap-1.5 rounded-[2px] border border-white/20 px-3 py-1.5 font-mono text-[11px] text-[#FFFBF2]"
                  >
                    Abrir formulario público
                  </Link>
                </div>
              </div>
            </div>

            <div className="border-t border-white/10 pt-4 space-y-2">
              <span className="font-mono text-[11px] uppercase text-[#FFEEC8]">
                Widget / Sello Oficial para tu web
              </span>
              <pre className="overflow-x-auto rounded-[2px] border border-white/10 bg-black p-3 font-mono text-[10px] text-[#BDBAB3]">
                {workspace.reputation.widgetSnippetHtml}
              </pre>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(workspace.reputation.widgetSnippetHtml);
                  setNotice('Código HTML del sello oficial copiado.');
                }}
                className="inline-flex items-center gap-1.5 rounded-[2px] border border-white/20 px-3 py-1.5 font-mono text-[11px] text-[#FFFBF2]"
              >
                <Copy size={12} /> Copiar HTML del Sello Oficial
              </button>
            </div>
          </section>

          <section className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#07070a]/90 p-5 space-y-4">
            <h3 className="text-base font-bold text-[#FFFBF2] uppercase flex items-center gap-2">
              <Award size={16} className="text-[#FFEEC8]" />
              Opiniones Recibidas ({workspace.reputation.totalReviews})
            </h3>
            {workspace.reputation.reviews.length === 0 ? (
              <p className="text-xs text-[#BDBAB3]">
                Todavía no hay reseñas enviadas. Comparte {workspace.reputation.valorarPath} con tus últimas parejas o clientes corporativos.
              </p>
            ) : (
              workspace.reputation.reviews.map((rev) => (
                <div key={rev.id} className="rounded-[2px] border border-white/10 bg-[#0b0b0f] p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <strong className="text-[#FFFBF2]">{rev.clientName}</strong>
                    <span className="font-mono text-[#FFEEC8]">{rev.rating}/5 ★ · {rev.eventDate}</span>
                  </div>
                  <p className="text-xs text-[#BDBAB3]">{rev.comment}</p>
                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={reviewReplyMap[rev.id] ?? rev.replyText ?? ''}
                      onChange={(e) =>
                        setReviewReplyMap((prev) => ({ ...prev, [rev.id]: e.target.value }))
                      }
                      placeholder="Responder públicamente a esta valoración..."
                      className="flex-1 rounded-[2px] border border-white/15 bg-[#080807] px-2.5 py-1.5 text-xs text-[#FFFBF2]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        void runAction(
                          'REPLY_REVIEW',
                          {
                            reviewId: rev.id,
                            replyText: (reviewReplyMap[rev.id] ?? rev.replyText ?? '').trim(),
                          },
                          'Respuesta publicada en la reseña.',
                        )
                      }
                      className="rounded-[2px] bg-[#FFEEC8] px-3 py-1.5 font-mono text-[11px] font-bold text-[#080807]"
                    >
                      Responder
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>
        </div>
      )}

      {/* MODO 4: AURAWALLET + SIMULADOR ROI + AFILIACIÓN 5% + EURO A EURO + PAUSA GRATUITA */}
      {mode === 'wallet_roi' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* auraWallet exclusivo proveedor (5-15 créditos/lead) */}
            <section className="lg:col-span-6 rounded-2xl border border-[#FFEEC8]/30 bg-[#07070a]/90 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#FFFBF2] uppercase flex items-center gap-2">
                  <Coins size={16} className="text-[#FFEEC8]" />
                  Cartera de Créditos de Proveedor (auraWallet)
                </h3>
                <span className="font-serif text-2xl text-[#FFEEC8] tabular-nums">
                  {workspace.auraWallet.creditsBalance} créditos
                </span>
              </div>
              <p className="text-xs text-[#BDBAB3]">
                Bono flexible sin cuota mensual: cada lead puntual en tu vertical ({workspace.verticalContext.badge}) consume{' '}
                <strong className="text-[#FFFBF2]">{workspace.auraWallet.creditCostPerLead} créditos</strong> (rango plataforma 5–15). Independiente del crédito de cliente (10,00 €).
              </p>
              <div className="grid grid-cols-3 gap-2">
                {[50, 150, 350].map((pack) => (
                  <button
                    key={pack}
                    type="button"
                    disabled={busyAction === 'TOPUP_AURA_CREDITS'}
                    onClick={() =>
                      void runAction(
                        'TOPUP_AURA_CREDITS',
                        { credits: pack, idempotencyKey: `${Date.now()}_${pack}` },
                        `Recarga acreditada: +${pack} créditos de proveedor.`,
                      )
                    }
                    className="rounded-[2px] border border-[#FFEEC8]/40 bg-[#FFEEC8]/10 py-2 font-mono text-xs text-[#FFEEC8] hover:bg-[#FFEEC8] hover:text-[#080807]"
                  >
                    +{pack} créditos
                  </button>
                ))}
              </div>
            </section>

            {/* Simulador ROI */}
            <section className="lg:col-span-6 rounded-2xl border border-white/10 bg-[#07070a]/90 p-5 space-y-4">
              <h3 className="text-base font-bold text-[#FFFBF2] uppercase flex items-center gap-2">
                <TrendingUp size={16} className="text-[#FFEEC8]" />
                Simulador ROI en Directo
              </h3>
              <div className="grid grid-cols-2 gap-4 text-xs">
                <label className="space-y-1">
                  <span className="font-mono text-[#BDBAB3]">Ticket medio evento ({roiTicketEur} €)</span>
                  <input
                    type="range"
                    min={350}
                    max={15000}
                    step={50}
                    value={roiTicketEur}
                    onChange={(e) => setRoiTicketEur(Number(e.target.value))}
                    className="w-full accent-[#FFEEC8]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-mono text-[#BDBAB3]">Eventos / mes ({roiMonthlyEvents})</span>
                  <input
                    type="range"
                    min={1}
                    max={15}
                    step={1}
                    value={roiMonthlyEvents}
                    onChange={(e) => setRoiMonthlyEvents(Number(e.target.value))}
                    className="w-full accent-[#FFEEC8]"
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="rounded-[2px] border border-white/10 bg-[#0b0b0f] p-3">
                  <span className="font-mono text-[10px] text-[#BDBAB3] uppercase">Facturación anual estimada</span>
                  <p className="font-serif text-2xl text-[#FFEEC8] tabular-nums">
                    {(roiTicketEur * roiMonthlyEvents * MONTHS_PER_YEAR).toLocaleString('es-ES')} €
                  </p>
                </div>
                <div className="rounded-[2px] border border-emerald-500/30 bg-emerald-950/20 p-3">
                  <span className="font-mono text-[10px] text-emerald-300 uppercase">Neto Fundador (0% comisión)</span>
                  <p className="font-serif text-2xl text-emerald-200 tabular-nums">
                    {(roiTicketEur * roiMonthlyEvents * MONTHS_PER_YEAR).toLocaleString('es-ES')} €
                  </p>
                </div>
              </div>
            </section>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Panel Euro a Euro */}
            <section className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#07070a]/90 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#FFFBF2] uppercase flex items-center gap-2">
                  <ShieldCheck size={16} className="text-[#FFEEC8]" />
                  Panel «Euro a Euro» ({workspace.euroAEuro.commissionMode === 'DIRECT_0_COMMISSION' ? 'Fundador 0% Comisión' : 'Reparto 80/10/10'})
                </h3>
                <span className="font-mono text-xs text-emerald-300">
                  Neto acumulado: {formatEur(workspace.euroAEuro.artistaNetCents)}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2 text-xs">
                <div className="rounded-[2px] border border-white/10 bg-[#0b0b0f] p-3">
                  <span className="font-mono text-[10px] text-[#BDBAB3]">Bruto</span>
                  <p className="font-mono font-bold text-[#FFFBF2]">{formatEur(workspace.euroAEuro.grossCents)}</p>
                </div>
                <div className="rounded-[2px] border border-emerald-500/30 bg-emerald-950/20 p-3">
                  <span className="font-mono text-[10px] text-emerald-300">Tu neto</span>
                  <p className="font-mono font-bold text-emerald-200">{formatEur(workspace.euroAEuro.artistaNetCents)}</p>
                </div>
                <div className="rounded-[2px] border border-white/10 bg-[#0b0b0f] p-3">
                  <span className="font-mono text-[10px] text-[#BDBAB3]">Plataforma</span>
                  <p className="font-mono font-bold text-[#FFFBF2]">{formatEur(workspace.euroAEuro.platformCents)}</p>
                </div>
                <div className="rounded-[2px] border border-[#FFEEC8]/30 bg-[#FFEEC8]/10 p-3">
                  <span className="font-mono text-[10px] text-[#FFEEC8]">VIMUME</span>
                  <p className="font-mono font-bold text-[#FFEEC8]">{formatEur(workspace.euroAEuro.vimumeCents)}</p>
                </div>
              </div>
              <p className="font-mono text-[11px] text-[#BDBAB3]">
                Liquidación automática vía Stripe Connect (+48 h tras finalizar evento sin incidencias). Facturas emitidas: {workspace.euroAEuro.rows.length}.
              </p>
            </section>

            {/* Afiliación 5% + Flujo de retención en baja (Pausa Gratuita) */}
            <section className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#07070a]/90 p-5 space-y-5">
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-[#FFFBF2] uppercase flex items-center gap-2">
                  <Users size={15} className="text-[#FFEEC8]" />
                  Programa de Afiliación ({workspace.affiliate.ratePct} %)
                </h3>
                <p className="text-xs text-[#BDBAB3]">
                  Código: <strong className="font-mono text-[#FFEEC8]">{workspace.affiliate.code}</strong> · Referidos: {workspace.affiliate.referralsCount} · Pendiente: {formatEur(workspace.affiliate.commissionDueCents)}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void runAction('REGISTER_AFFILIATE', {}, 'Enlace de afiliación 5% activado.')}
                    className="rounded-[2px] border border-[#FFEEC8] bg-[#FFEEC8]/15 px-3 py-1.5 font-mono text-[11px] text-[#FFEEC8]"
                  >
                    <Sparkles size={11} className="inline mr-1" /> Activar afiliación 5%
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(workspace.affiliate.referralUrl);
                      setNotice('Enlace de referido copiado.');
                    }}
                    className="rounded-[2px] border border-white/20 px-3 py-1.5 font-mono text-[11px] text-[#FFFBF2]"
                  >
                    Copiar enlace /f/{workspace.affiliate.code}
                  </button>
                </div>
              </div>

              <div className="border-t border-white/10 pt-4 space-y-2">
                <h4 className="text-sm font-bold text-[#FFFBF2] uppercase flex items-center gap-2">
                  <Layers size={15} className="text-[#FFEEC8]" />
                  Gestión de Visibilidad y Baja (Pausa Gratuita)
                </h4>
                <p className="text-xs text-[#BDBAB3]">
                  ¿Temporada completa o descanso? Activa la Pausa Gratuita sin perder tus reseñas, enlaces ni histórico.
                </p>
                <input
                  type="text"
                  value={pauseReason}
                  onChange={(e) => setPauseReason(e.target.value)}
                  className="w-full rounded-[2px] border border-white/15 bg-[#080807] px-2.5 py-1.5 text-xs text-[#FFFBF2]"
                />
                <button
                  type="button"
                  disabled={busyAction === 'TOGGLE_PAUSED_VISIBILITY'}
                  onClick={() =>
                    void runAction(
                      'TOGGLE_PAUSED_VISIBILITY',
                      { paused: !workspace.pausedVisibility, reason: pauseReason },
                      workspace.pausedVisibility
                        ? 'Visibilidad de ficha reactivada.'
                        : 'Ficha en Pausa Gratuita (conservas histórico y reseñas).',
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-[2px] border border-amber-400/50 bg-amber-950/30 px-4 py-2 font-mono text-xs text-amber-200 hover:bg-amber-900/40"
                >
                  {workspace.pausedVisibility ? <PlayCircle size={14} /> : <PauseCircle size={14} />}
                  <span>
                    {workspace.pausedVisibility
                      ? 'Reactivar mi ficha ahora'
                      : 'Activar Pausa Gratuita sin darse de baja'}
                  </span>
                </button>
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
