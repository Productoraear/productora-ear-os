'use client';

import React, { useMemo, useState } from 'react';
import {
  MessageCircle,
  Copy,
  Check,
  ExternalLink,
  Lock,
  Calendar,
  MapPin,
  User,
  Music,
  Send,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import { DEPOSITO_STRIPE_EUR } from '@/lib/constants/ear-os-ssot';
import { ARTIST_FORMATS } from '@/lib/reservar/solista-catalog';
import {
  computeSolistaPresupuesto,
  defaultSolistaFormat,
  resolveSolistaFormat,
} from '@/lib/reservar/solista-pricing';
import { buildReservaSolistaLink } from '@/lib/reservar/solista-link';
import {
  buildLeadIntakeId,
  buildLeadIntakePayload,
  describeLeadIntakeResponse,
  toOriginPathname,
  type LeadIntakeOutcome,
} from '@/lib/whatsapp/lead-intake-contract';

/** Intención del lead tal como la espera el workflow n8n (slug minúsculas). */
const LEAD_INTENT = 'whatsapp.price_lock_generator';

export default function WhatsAppPriceLockGenerator() {
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [eventDate, setEventDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().split('T')[0];
  });
  const [location, setLocation] = useState('Madrid / Toledo');
  const [selectedFormatId, setSelectedFormatId] = useState(() => defaultSolistaFormat().id);
  const [copied, setCopied] = useState(false);
  const [sendingToN8n, setSendingToN8n] = useState(false);
  const [n8nOutcome, setN8nOutcome] = useState<LeadIntakeOutcome | null>(null);

  // El formato SIEMPRE sale del catálogo canónico (MARIACHI_FORMATS vía
  // solista-catalog): cero tabla de precios paralela en este componente.
  const selectedFormat = resolveSolistaFormat(selectedFormatId) ?? defaultSolistaFormat();

  // Presupuesto canónico: tarifa base del SSOT + logística del Hub Méntrida.
  const presupuesto = useMemo(
    () => computeSolistaPresupuesto({ formato: selectedFormat.id, distanciaKm: 0 }),
    [selectedFormat.id],
  );

  const generatedUrl = useMemo(() => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://productoraear.com';
    return buildReservaSolistaLink({
      formato: selectedFormat.id,
      fecha: eventDate,
      origin,
      ref: 'wa_ceo',
    }).url;
  }, [selectedFormat.id, eventDate]);

  // Mensaje Persuasivo de WhatsApp para Novias / Ayuntamientos
  const rawMessage = `Hola ${clientName.trim() || 'estimad@ cliente'}, te saluda Edwin Agudelo de Productora EAR.

Para garantizar y bloquear de forma exclusiva tu fecha del *${eventDate}* en *${location}* para el formato *${selectedFormat.name}* (Presupuesto base: ${presupuesto.totalEur.toFixed(2)} €), puedes formalizar el bloqueo inmediato con el depósito oficial de *${DEPOSITO_STRIPE_EUR.toFixed(2)} €*.

🔒 *Garantía S-Class:*
• 100% deducible del importe total de tu evento.
• Bloqueo inmutable en nuestro calendario oficial.
• Cobertura legal acústica y seguro RC 1.000.000 €.

👉 *Enlace directo de reserva con Price-Lock (válido 72h):*
${generatedUrl}

Quedo a tu disposición si necesitas resolver cualquier detalle antes del bloqueo.`;

  const cleanPhone = clientPhone.replace(/\D/g, '');
  const whatsappTargetUrl = cleanPhone
    ? `https://wa.me/${cleanPhone.startsWith('34') ? cleanPhone : '34' + cleanPhone}?text=${encodeURIComponent(rawMessage)}`
    : `https://wa.me/?text=${encodeURIComponent(rawMessage)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rawMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch {
      // Fallback: el botón de WhatsApp sigue entregando el mensaje completo.
    }
  };

  const handleDispatchN8n = async () => {
    setSendingToN8n(true);
    setN8nOutcome(null);
    try {
      // Payload alineado al Zod de `/api/webhooks/call-center-intake`.
      // INV-14: no viaja el teléfono ni el nombre del cliente, sólo la línea
      // pública de centralita y la ruta de origen sin query ni fragmento.
      const originPath =
        typeof window !== 'undefined'
          ? toOriginPathname(window.location.pathname) ?? '/admin/whatsapp'
          : '/admin/whatsapp';

      const payload = buildLeadIntakePayload({
        leadId: buildLeadIntakeId(`${eventDate}-${selectedFormat.id}-${Date.now()}`),
        channel: 'whatsapp',
        intent: LEAD_INTENT,
        surface: 'inline',
        origin: originPath,
      });

      const res = await fetch('/api/webhooks/call-center-intake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const body: unknown = await res.json().catch(() => null);
      setN8nOutcome(describeLeadIntakeResponse(res.status, body));
    } catch (error: unknown) {
      // Cero `catch {}` mudo: si la red falla, el CEO lo ve y sabe qué hacer.
      const detalle = error instanceof Error ? error.message : 'Error de red desconocido';
      setN8nOutcome({
        ok: false,
        accepted: false,
        delivered: null,
        deduplicated: false,
        message: `No se pudo contactar con n8n (${detalle}). Envía el enlace por WhatsApp y reintenta.`,
      });
    } finally {
      setSendingToN8n(false);
    }
  };

  const dispatchLabel = (): string => {
    if (sendingToN8n) return 'Sincronizando...';
    if (n8nOutcome === null) return 'Registrar en n8n';
    if (n8nOutcome.delivered === true) return 'Lead registrado en n8n';
    if (n8nOutcome.delivered === null && n8nOutcome.accepted) return 'Entrega diferida';
    return 'Reintentar registro';
  };

  return (
    <div className="rounded-3xl border border-[#ecb613]/30 bg-[#09090d]/90 p-6 sm:p-8 backdrop-blur-md shadow-2xl relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-[#ecb613]/10 blur-3xl"
      />

      {/* Cabecera del generador */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6 pb-5 border-b border-white/10">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#ecb613]/40 bg-[#ecb613]/10 px-3 py-1 font-mono text-xs font-bold uppercase tracking-wider text-[#ecb613] mb-2">
            <Lock size={12} />
            <span>Cierre Express WhatsApp · Stripe Price-Lock</span>
          </div>
          <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
            Generador de Enlaces de Reserva con Depósito de {DEPOSITO_STRIPE_EUR.toFixed(2)} €
          </h2>
          <p className="text-sm text-zinc-300 mt-1">
            Envía a una novia o concejal un enlace con la fianza deducible en 1 clic. El cliente paga en &lt; 1 min desde su móvil.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDispatchN8n}
          disabled={sendingToN8n}
          className="flex items-center gap-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 px-3.5 py-2 text-xs font-mono font-semibold text-zinc-200 transition-all cursor-pointer"
        >
          <Send size={13} className={sendingToN8n ? 'animate-spin text-[#ecb613]' : 'text-[#ecb613]'} />
          <span>{dispatchLabel()}</span>
        </button>
      </div>

      {/* Resultado real del despacho a n8n (cero verde por defecto · AF-5) */}
      {n8nOutcome !== null && (
        <div
          role="status"
          className={`mb-5 flex items-start gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-mono ${
            n8nOutcome.ok
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
          }`}
        >
          {n8nOutcome.ok ? <Check size={14} /> : <AlertTriangle size={14} />}
          <span>{n8nOutcome.message}</span>
        </div>
      )}

      {/* Formulario de parámetros */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div>
          <label className="block text-xs font-mono uppercase tracking-wider text-zinc-400 mb-1.5 flex items-center gap-1.5">
            <User size={13} className="text-[#ecb613]" />
            Nombre del Cliente
          </label>
          <input
            type="text"
            placeholder="Ej: Laura & Carlos (Boda)"
            value={clientName}
            onChange={(e) => setClientName(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-black/50 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-[#ecb613] focus:outline-none font-sans"
          />
        </div>

        <div>
          <label className="block text-xs font-mono uppercase tracking-wider text-zinc-400 mb-1.5 flex items-center gap-1.5">
            <MessageCircle size={13} className="text-[#ecb613]" />
            WhatsApp Destino
          </label>
          <input
            type="tel"
            placeholder="600 000 000"
            value={clientPhone}
            onChange={(e) => setClientPhone(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-black/50 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-[#ecb613] focus:outline-none font-sans"
          />
        </div>

        <div>
          <label className="block text-xs font-mono uppercase tracking-wider text-zinc-400 mb-1.5 flex items-center gap-1.5">
            <Calendar size={13} className="text-[#ecb613]" />
            Fecha del Evento
          </label>
          <input
            type="date"
            value={eventDate}
            onChange={(e) => setEventDate(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-black/50 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-[#ecb613] focus:outline-none font-sans"
          />
        </div>

        <div>
          <label className="block text-xs font-mono uppercase tracking-wider text-zinc-400 mb-1.5 flex items-center gap-1.5">
            <MapPin size={13} className="text-[#ecb613]" />
            Municipio / Espacio
          </label>
          <input
            type="text"
            placeholder="Ej: Finca Las Tinajas"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-black/50 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-[#ecb613] focus:outline-none font-sans"
          />
        </div>
      </div>

      {/* Selector de formato artístico · catálogo canónico (MARIACHI_FORMATS) */}
      <div className="mb-6">
        <label className="block text-xs font-mono uppercase tracking-wider text-zinc-400 mb-2 flex items-center gap-1.5">
          <Music size={13} className="text-[#ecb613]" />
          Selecciona el Formato Musical
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {ARTIST_FORMATS.map((f) => {
            const total = computeSolistaPresupuesto({ formato: f.id, distanciaKm: 0 }).totalEur;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setSelectedFormatId(f.id)}
                className={`rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                  selectedFormatId === f.id
                    ? 'border-[#ecb613] bg-[#ecb613]/15 text-white shadow-[0_0_15px_rgba(236,182,19,0.2)]'
                    : 'border-white/10 bg-white/[0.02] text-zinc-400 hover:border-white/20 hover:text-white'
                }`}
              >
                <div className="text-xs font-bold font-sans line-clamp-1">{f.name}</div>
                <div className="text-sm font-mono font-bold text-[#ecb613] mt-1">
                  {total.toFixed(2)} €
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Vista previa del mensaje */}
      <div className="rounded-2xl border border-white/10 bg-black/60 p-4 mb-6">
        <span className="text-[11px] font-mono text-zinc-400 uppercase tracking-wider block mb-2">
          Vista previa del mensaje a enviar por WhatsApp:
        </span>
        <pre className="text-xs text-zinc-200 whitespace-pre-wrap font-sans leading-relaxed bg-[#030305] p-3.5 rounded-xl border border-white/5 max-h-48 overflow-y-auto">
          {rawMessage}
        </pre>
      </div>

      {/* Acciones principales */}
      <div className="flex flex-col sm:flex-row items-center gap-3">
        <a
          href={whatsappTargetUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-2xl bg-[#25D366] hover:bg-[#20ba59] text-black font-mono text-sm font-bold px-6 py-3.5 transition-all shadow-[0_0_20px_rgba(37,211,102,0.3)] hover:scale-[1.02]"
        >
          <MessageCircle size={16} />
          <span>Abrir y Enviar por WhatsApp</span>
          <ExternalLink size={14} />
        </a>

        <button
          type="button"
          onClick={handleCopy}
          className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-2xl border border-white/20 hover:border-white/40 bg-white/5 hover:bg-white/10 text-white font-mono text-sm font-semibold px-6 py-3.5 transition-all cursor-pointer"
        >
          {copied ? <Check size={16} className="text-emerald-400" /> : <Copy size={16} />}
          <span>{copied ? '¡Copiado al Portapapeles!' : 'Copiar Texto y Enlace'}</span>
        </button>

        <div className="sm:ml-auto flex items-center gap-2 text-xs text-zinc-400 font-mono">
          <ShieldCheck size={14} className="text-emerald-400" />
          <span>Fianza 100 € deducible · Stripe Price-Lock</span>
        </div>
      </div>
    </div>
  );
}
