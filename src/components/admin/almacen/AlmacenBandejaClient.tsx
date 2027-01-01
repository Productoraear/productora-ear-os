'use client';

import React, { useState } from 'react';
import { MessageSquare, Send } from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';

export interface CommsOverviewData {
  readonly tenantId: string;
  readonly channels: Array<{
    id: string;
    slug: string;
    name: string;
    channelType: string;
    messages: Array<{ id: string; senderName: string; senderRole: string; body: string; mentions: string[]; createdAt: string }>;
  }>;
}

export function AlmacenBandejaClient({
  initialData,
  apiBase = '/api/admin/almacen/comunicacion',
  embeddedInPortal = false,
}: {
  readonly initialData: CommsOverviewData;
  readonly apiBase?: string;
  readonly embeddedInPortal?: boolean;
}): React.JSX.Element {
  const [data, setData] = useState<CommsOverviewData>(initialData);
  const [channelId, setChannelId] = useState(initialData.channels[0]?.id ?? '');
  const [body, setBody] = useState('');

  async function reload(): Promise<void> {
    const res = await fetch(apiBase, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (res.ok) {
      const json = await res.json();
      if (json.ok) {
        setData(json);
        if (!channelId && json.channels?.[0]?.id) setChannelId(json.channels[0].id);
      }
    }
  }

  const active = data.channels.find((c) => c.id === channelId) ?? data.channels[0];

  return (
    <div className={embeddedInPortal ? 'space-y-6' : 'min-h-screen bg-[#FFFFFF] px-6 py-8 text-[#050609]'}>
      <div className={embeddedInPortal ? 'space-y-6' : 'mx-auto max-w-7xl space-y-6'}>
        {!embeddedInPortal ? (
          <header className="border-b border-black/10 pb-5">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">Comunicación · Inbox & Equipo</p>
            <h1 className="mt-1 flex items-center gap-2.5 text-[32px] font-semibold leading-none tracking-[-0.03em]">
              <MessageSquare strokeWidth={1.5} className="h-7 w-7 text-[#E5412D]" />
              Bandeja & Chat Interno
            </h1>
            <AlmacenSubNav active="bandeja" />
          </header>
        ) : null}

        <div className="grid gap-4 lg:grid-cols-4">
          <aside className="space-y-2 border border-black/15 bg-[#F9F9F9] p-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#52565E]">Canales</p>
            {data.channels.map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => setChannelId(ch.id)}
                className={`block w-full cursor-pointer rounded-[2px] border px-3 py-2 text-left text-[12px] ${active?.id === ch.id ? 'border-[#050609] bg-[#050609] text-[#FFFFFF]' : 'border-black/10 bg-[#FFFFFF]'}`}
              >
                <span className="font-medium">{ch.name}</span>
                <span className="block font-mono text-[10px] opacity-70">{ch.messages.length} mensajes</span>
              </button>
            ))}
          </aside>

          <section className="flex flex-col border border-black/15 lg:col-span-3">
            <div className="border-b border-black/10 bg-[#F9F9F9] px-4 py-3 font-mono text-[11px] uppercase">
              {active?.name ?? 'Sin canal'}
            </div>
            <div className="flex-1 space-y-2.5 p-4">
              {active?.messages.length === 0 ? (
                <p className="py-8 text-center text-[13px] text-[#52565E]">No hay mensajes en este canal todavía.</p>
              ) : (
                active?.messages.map((m) => (
                  <div key={m.id} className="border border-black/10 bg-[#F9F9F9] p-3 text-[13px]">
                    <div className="flex justify-between font-mono text-[10px] text-[#52565E]">
                      <span>{m.senderName} ({m.senderRole})</span>
                      <span>{m.createdAt.slice(0, 16).replace('T', ' ')}</span>
                    </div>
                    <p className="mt-1">{m.body}</p>
                  </div>
                ))
              )}
            </div>
            {active ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!body.trim()) return;
                  const res = await fetch(apiBase, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    signal: AbortSignal.timeout(8000),
                    body: JSON.stringify({
                      channelId: active.id,
                      senderName: embeddedInPortal ? 'Portal Cliente' : 'Coordinación',
                      senderRole: embeddedInPortal ? 'client' : 'staff',
                      body: body.trim(),
                    }),
                  });
                  if (res.ok) { setBody(''); await reload(); }
                }}
                className="flex gap-2 border-t border-black/10 p-3"
              >
                <input value={body} onChange={(e) => setBody(e.target.value)} placeholder="Escribe un mensaje (usa @nombre para mencionar)..." className="flex-1 rounded-[2px] border border-black/15 px-3 py-2 text-[13px]" />
                <button type="submit" className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] bg-[#E5412D] px-4 py-2 font-mono text-[11px] uppercase text-[#FFFFFF]">
                  <Send className="h-3.5 w-3.5" /> Enviar
                </button>
              </form>
            ) : null}
          </section>
        </div>
      </div>
    </div>
  );
}
