'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';
import { SpectorNavbar } from './SpectorNavbar';
import { SpectorFooter } from './SpectorFooter';

export function SpectorContactView(): React.JSX.Element {
  const [budget, setBudget] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const cleanPhone = CENTRALITA_EAR_OS.replace(/[^0-9]/g, '');

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const normalizedPhone = phone.trim().startsWith('+')
        ? phone.trim()
        : `+34${phone.replace(/\s+/g, '')}`;
      const res = await fetch('/api/leads/contact-intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          leadId: `lead_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          channel: 'call',
          intent: 'contact_spector',
          surface: 'inline',
          phone: normalizedPhone,
          origin: '/contacto',
          timestamp: new Date().toISOString(),
          metadata: { nombre: name, email, presupuesto: budget, mensaje: message },
        }),
      });
      if (!res.ok) {
        setErrorMsg('No se pudo enviar tu solicitud. Puedes escribirnos directamente por WhatsApp.');
        return;
      }
      setDone(true);
    } catch {
      setErrorMsg('Error de conexión. Puedes llamarnos directamente a la Centralita.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="spector-root min-h-screen bg-[#FFFFFF] text-[#262A2D]">
      <SpectorNavbar activePath="/contacto" />

      <main className="spector-light-surface mx-auto max-w-[1440px] px-6 lg:px-10 py-16 lg:py-24 space-y-14">
        <header className="space-y-4 border-b border-black/10 pb-10">
          <h1 className="text-[48px] sm:text-[84px] lg:text-[120px] font-normal leading-[0.95] tracking-[-0.06em] uppercase text-[#262A2D]">
            HABLE<span className="text-[#F94137]">MOS</span>
          </h1>
          <p className="text-[18px] leading-[1.35] tracking-[-0.03em] text-[#262A2D]/75 max-w-2xl">
            Cuéntanos tu fecha, provincia y qué tipo de celebración estás preparando. Revisamos disponibilidad real y te respondemos con un desglose claro por escrito.
          </p>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          <section className="lg:col-span-7">
            {done ? (
              <div className="p-8 border border-black/15 bg-[#F9F9F9] space-y-3">
                <div className="inline-flex items-center gap-2 text-emerald-700 font-medium">
                  <CheckCircle2 className="w-5 h-5" /> Solicitud recibida
                </div>
                <p className="text-[18px] text-[#262A2D]/80">
                  Te responderemos desde la Centralita ({CENTRALITA_EAR_OS}) con los siguientes pasos.
                </p>
              </div>
            ) : (
              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <input
                    type="text"
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    placeholder="Presupuesto estimado (ej. 350 € - 1.500 €)"
                    className="w-full border-b border-black/20 focus:border-[#F94137] py-3 text-[16px] bg-transparent outline-none"
                  />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Tu nombre"
                    className="w-full border-b border-black/20 focus:border-[#F94137] py-3 text-[16px] bg-transparent outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Tu email"
                    className="w-full border-b border-black/20 focus:border-[#F94137] py-3 text-[16px] bg-transparent outline-none"
                  />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Tu teléfono"
                    className="w-full border-b border-black/20 focus:border-[#F94137] py-3 text-[16px] bg-transparent outline-none"
                  />
                </div>
                <textarea
                  rows={4}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Fecha aproximada, localidad y qué necesitas"
                  className="w-full border-b border-black/20 focus:border-[#F94137] py-3 text-[16px] bg-transparent outline-none"
                />

                {errorMsg && (
                  <p className="spector-mono text-[12px] text-[#F94137]">{errorMsg}</p>
                )}

                <div className="flex flex-wrap items-center gap-6 pt-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-3 text-[22px] font-medium tracking-[-0.03em] text-[#262A2D] hover:text-[#F94137] transition-colors disabled:opacity-50"
                  >
                    <span>{submitting ? 'Enviando...' : 'Enviar'}</span>
                    <ArrowRight className="w-6 h-6 text-[#F94137]" />
                  </button>
                  <p className="spector-mono text-[11px] uppercase tracking-[0.04em] text-[#262A2D]/60 max-w-xs">
                    Al enviar aceptas nuestra{' '}
                    <Link href="/privacidad" className="underline">
                      política de privacidad
                    </Link>
                    .
                  </p>
                </div>
              </form>
            )}
          </section>

          <aside className="lg:col-span-5 space-y-8">
            <div className="divide-y divide-black/15 border-t border-b border-black/15">
              <a
                href={`https://wa.me/${cleanPhone}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between py-3.5 spector-mono text-[13px] uppercase tracking-[0.06em] hover:text-[#F94137]"
              >
                <span>WhatsApp Centralita</span>
                <ArrowRight className="w-4 h-4" />
              </a>
              <a
                href={`tel:${cleanPhone}`}
                className="flex items-center justify-between py-3.5 spector-mono text-[13px] uppercase tracking-[0.06em] hover:text-[#F94137]"
              >
                <span>{CENTRALITA_EAR_OS}</span>
                <ArrowRight className="w-4 h-4" />
              </a>
              <Link
                href="/presupuesto"
                className="flex items-center justify-between py-3.5 spector-mono text-[13px] uppercase tracking-[0.06em] hover:text-[#F94137]"
              >
                <span>Calculadora de Presupuesto</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="p-6 bg-[#F9F9F9] border border-black/10 space-y-2">
              <p className="text-[18px] font-medium tracking-[-0.03em] text-[#262A2D]">
                Atención directa de producción
              </p>
              <p className="spector-mono text-[12px] uppercase tracking-[0.06em] text-[#262A2D]/70">
                Centralita Oficial · {CENTRALITA_EAR_OS}
              </p>
              <p className="text-[15px] text-[#262A2D]/75">
                Trabajamos con agenda limitada por fecha para garantizar puntualidad y coordinación real en cada evento.
              </p>
            </div>
          </aside>
        </div>
      </main>

      <SpectorFooter sourceRoute="/contacto" />
    </div>
  );
}
