'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';

const PUBLIC_EMAIL = 'info@productoraear.com';

interface SpectorFooterProps {
  sourceRoute?: string;
}

export function SpectorFooter({ sourceRoute = '/' }: SpectorFooterProps): React.JSX.Element {
  const [email, setEmail] = useState('');
  const [rgpdAccepted, setRgpdAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [newsletterMsg, setNewsletterMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState(false);

  const handleCopy = async (kind: 'email' | 'phone', value: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // Fallback visual feedback even in restricted headless contexts
    }
    if (kind === 'email') {
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2600);
    } else {
      setCopiedPhone(true);
      setTimeout(() => setCopiedPhone(false), 2600);
    }
  };

  const handleSubscribe = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    if (!rgpdAccepted) {
      setNewsletterMsg({ kind: 'err', text: 'Debes aceptar la política de privacidad (RGPD).' });
      return;
    }

    setSubmitting(true);
    setNewsletterMsg(null);
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schemaVersion: 1,
          email: email.trim(),
          sourceRoute,
          rgpdAccepted: true,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; errorCode?: string };
      if (!res.ok || !body.ok) {
        setNewsletterMsg({
          kind: 'err',
          text: `No se pudo completar la suscripción (${body.errorCode ?? res.status}).`,
        });
        return;
      }
      setEmail('');
      setRgpdAccepted(false);
      setNewsletterMsg({ kind: 'ok', text: 'Suscripción confirmada.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <footer
      className="w-full bg-[#050609] text-[#F2F2F2] pt-20 pb-14 border-t border-white/10"
      data-spector-section="footer"
    >
      <div className="mx-auto max-w-[1440px] px-6 lg:px-10 space-y-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-6 space-y-4">
            <div className="text-[48px] sm:text-[72px] font-normal leading-none tracking-[-0.06em]">
              PRODUCTORA <span className="text-[#F94137]">EAR</span>
            </div>
            <p className="spector-mono text-[12px] uppercase tracking-[0.08em] text-[#ADADAD]">
              Dejamos cada evento mejor que el primer boceto.
            </p>
          </div>

          <div className="lg:col-span-6 space-y-4">
            <p className="spector-mono text-[12px] uppercase tracking-[0.08em] text-[#F94137]">
              Newsletter
            </p>
            <p className="text-[18px] leading-[1.3] tracking-[-0.03em] text-[#F2F2F2]/80">
              Guías prácticas y disponibilidad de temporada. Cero ruido.
            </p>
            <form onSubmit={(e) => void handleSubscribe(e)} className="space-y-3" data-spector-newsletter="true">
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tu@correo.com"
                  aria-label="Email newsletter"
                  className="flex-1 bg-transparent border-b border-white/25 focus:border-[#F94137] py-3 text-[16px] text-[#F2F2F2] placeholder:text-white/40 outline-none"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#F94137] hover:bg-[#e1372d] text-[#FFFFFF] text-[14px] font-medium disabled:opacity-50"
                >
                  <span>{submitting ? 'Enviando...' : 'Suscribirme'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              <label className="inline-flex items-center gap-2 text-[12px] text-[#ADADAD]">
                <input
                  type="checkbox"
                  checked={rgpdAccepted}
                  onChange={(e) => setRgpdAccepted(e.target.checked)}
                />
                <span>
                  Acepto la{' '}
                  <Link href="/privacidad" className="underline hover:text-[#F2F2F2]">
                    política de privacidad
                  </Link>{' '}
                  (RGPD).
                </span>
              </label>

              {newsletterMsg && (
                <p
                  role="status"
                  className={`spector-mono text-[12px] ${
                    newsletterMsg.kind === 'ok' ? 'text-emerald-400' : 'text-[#F94137]'
                  }`}
                >
                  {newsletterMsg.text}
                </p>
              )}
            </form>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 border-t border-white/10 pt-10">
          <button
            type="button"
            data-spector-copy="email"
            onClick={() => void handleCopy('email', PUBLIC_EMAIL)}
            className="text-left group space-y-1 cursor-pointer"
          >
            <div className="text-[28px] sm:text-[36px] font-normal tracking-[-0.04em] text-[#F2F2F2] group-hover:text-[#F94137] transition-colors">
              {PUBLIC_EMAIL}
            </div>
            <span className="spector-mono text-[12px] uppercase tracking-[0.06em] text-[#ADADAD] inline-flex items-center gap-1.5">
              {copiedEmail ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  Email copied!
                </>
              ) : (
                'Haz clic para copiar el email'
              )}
            </span>
          </button>

          <button
            type="button"
            data-spector-copy="phone"
            onClick={() => void handleCopy('phone', CENTRALITA_EAR_OS)}
            className="text-left group space-y-1 cursor-pointer"
          >
            <div className="text-[28px] sm:text-[36px] font-normal tracking-[-0.04em] text-[#F2F2F2] group-hover:text-[#F94137] transition-colors">
              {CENTRALITA_EAR_OS}
            </div>
            <span className="spector-mono text-[12px] uppercase tracking-[0.06em] text-[#ADADAD] inline-flex items-center gap-1.5">
              {copiedPhone ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  Phone copied!
                </>
              ) : (
                'Centralita · Haz clic para copiar'
              )}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6 spector-mono text-[12px] text-[#ADADAD]">
          <span>© 2016-2026 Productora EAR · Hub Méntrida, España.</span>
          <div className="flex flex-wrap gap-6">
            <Link href="/nosotros" className="hover:text-[#F2F2F2]">Nosotros</Link>
            <Link href="/lab" className="hover:text-[#F2F2F2]">Lab</Link>
            <Link href="/proveedores" className="hover:text-[#F2F2F2]">Proveedores</Link>
            <Link href="/presupuesto" className="hover:text-[#F2F2F2]">Presupuesto</Link>
            <Link href="/contacto" className="hover:text-[#F2F2F2]">Contacto</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
