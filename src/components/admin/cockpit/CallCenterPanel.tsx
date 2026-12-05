'use client';

/**
 * ☎️ PANEL · CALL CENTER Y WHATSAPP (Modo Operación)
 * ───────────────────────────────────────────────────────────────────────────
 * Acciones REALES, sin simulaciones:
 *   · Enviar un mensaje al cliente en nombre del proveedor mediante el motor
 *     concierge `POST /api/admin/managed-vendors` (acción `send_concierge_message`).
 *   · Abrir la consola de llamadas (`/admin/call-center`) y el generador de
 *     bloqueo de precio por WhatsApp (`/admin/whatsapp`).
 *
 * El envío exige elegir un cliente gestionado: sin destinatario no hay botón.
 */

import React, { useCallback, useState } from 'react';
import { MessageSquare, Phone } from 'lucide-react';
import { useLiveJson, asArray, asRecord, str } from './useLiveJson';
import { GuardNotice, PanelStatus } from './PanelPrimitives';

interface LeadOption {
  readonly leadId: string;
  readonly vendorId: string;
  readonly label: string;
}

function extractLeads(body: unknown): readonly LeadOption[] {
  const vendors = asArray(asRecord(body)?.vendors);
  const options: LeadOption[] = [];
  for (const rawVendor of vendors) {
    const vendor = asRecord(rawVendor) ?? {};
    const vendorId = str(vendor.id);
    const vendorName = str(vendor.stageName, 'Proveedor');
    for (const rawLead of asArray(vendor.leads)) {
      const lead = asRecord(rawLead) ?? {};
      const leadId = str(lead.id);
      if (!leadId) continue;
      options.push({
        leadId,
        vendorId,
        label: `${str(lead.clientName, 'Cliente')} → ${vendorName}`,
      });
    }
  }
  return options;
}

export default function CallCenterPanel({
  enabled,
  canOperate,
}: {
  enabled: boolean;
  canOperate: boolean;
}) {
  const leads = useLiveJson<readonly LeadOption[]>(
    '/api/admin/managed-vendors',
    extractLeads,
    enabled,
  );
  const [leadId, setLeadId] = useState('');
  const [message, setMessage] = useState('');
  const [state, setState] = useState<{ busy: boolean; text: string | null; ok: boolean }>({
    busy: false,
    text: null,
    ok: false,
  });

  const options = leads.data ?? [];
  const selected = options.find((option) => option.leadId === leadId) ?? null;

  const send = useCallback(async () => {
    if (!canOperate || !selected || message.trim().length === 0) return;
    setState({ busy: true, text: null, ok: false });
    try {
      const response = await fetch('/api/admin/managed-vendors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send_concierge_message',
          leadId: selected.leadId,
          vendorId: selected.vendorId,
          replyMessage: message.trim(),
        }),
      });
      const body = asRecord(await response.json().catch(() => null));
      if (response.ok && body?.success === true) {
        setState({ busy: false, ok: true, text: 'Mensaje enviado al cliente.' });
        setMessage('');
        return;
      }
      setState({ busy: false, ok: false, text: str(body?.error, 'No se pudo enviar el mensaje.') });
    } catch {
      setState({ busy: false, ok: false, text: 'Sin conexión con la centralita.' });
    }
  }, [canOperate, message, selected]);

  const ready = canOperate && selected !== null && message.trim().length > 0 && !state.busy;

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-2 sm:grid-cols-2">
        <a
          href="/admin/call-center"
          className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.05] px-3 text-xs font-bold text-zinc-100 hover:bg-white/10"
        >
          <Phone className="h-4 w-4" aria-hidden="true" />
          Consola de llamadas
        </a>
        <a
          href="/admin/whatsapp"
          className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.05] px-3 text-xs font-bold text-zinc-100 hover:bg-white/10"
        >
          <MessageSquare className="h-4 w-4" aria-hidden="true" />
          Bloqueo de precio por WhatsApp
        </a>
      </div>

      {canOperate ? (
        <div className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-white/[0.02] p-2.5">
          <PanelStatus probe={leads} what="los clientes gestionados" />
          <label className="flex flex-col gap-1 text-[10px] text-zinc-500">
            Cliente
            <select
              value={leadId}
              onChange={(event) => setLeadId(event.target.value)}
              className="min-h-[44px] rounded-lg border border-white/10 bg-[#050508] px-2 text-xs text-zinc-100 focus:border-[#ecb613]/60 focus:outline-none"
            >
              <option value="">Elige un cliente…</option>
              {options.map((option) => (
                <option key={option.leadId} value={option.leadId}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-[10px] text-zinc-500">
            Mensaje
            <textarea
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              rows={3}
              placeholder="Escribe la respuesta que se enviará al cliente."
              className="rounded-lg border border-white/10 bg-[#050508] p-2 text-xs text-zinc-100 placeholder-zinc-600 focus:border-[#ecb613]/60 focus:outline-none"
            />
          </label>

          <button
            type="button"
            onClick={send}
            disabled={!ready}
            className={`min-h-[44px] rounded-lg text-xs font-bold ${
              ready
                ? 'bg-[#ecb613] text-black hover:bg-[#d8a40f]'
                : 'cursor-not-allowed bg-white/[0.06] text-zinc-500'
            }`}
          >
            {state.busy ? 'Enviando…' : 'Enviar mensaje'}
          </button>

          {state.text ? (
            <p
              className={`text-[11px] ${state.ok ? 'text-emerald-400' : 'text-[#FF2B44]'}`}
              role="status"
            >
              {state.text}
            </p>
          ) : null}
        </div>
      ) : (
        <GuardNotice text="El envío de mensajes en nombre de un proveedor requiere el perfil de Dirección." />
      )}
    </div>
  );
}
