'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';

const STORAGE_KEY = 'ear_rgpd_consent';

export function RgpdConsentBanner(): React.JSX.Element | null {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (!saved) {
        setVisible(true);
      }
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  if (!visible) return null;

  const handleDecision = (accepted: boolean) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, accepted ? 'accepted' : 'rejected');
    } catch {
      // Ignore storage restrictions
    }
    if (accepted) {
      window.dispatchEvent(new CustomEvent('ear:rgpd-consent-accepted'));
    }
    setVisible(false);
  };

  return (
    <aside
      aria-label="Preferencias de privacidad y cookies"
      className="fixed bottom-[calc(var(--ear-dock-h,5rem)+0.75rem)] lg:bottom-4 left-4 right-4 z-[90] mx-auto max-w-3xl rounded-[2px] border border-[#FFEEC8]/40 bg-[#080807]/95 p-4 text-[#F4F1EA] shadow-elevation-2 backdrop-blur-xl sm:flex sm:items-center sm:justify-between sm:gap-4"
    >
      <p className="text-xs leading-relaxed text-[#D6D2C7]">
        Usamos cookies técnicas necesarias y, solo si aceptas, analítica anónima para mejorar tu experiencia. Consulta nuestra{' '}
        <Link href="/privacidad" className="text-[#FFEEC8] underline underline-offset-2">
          Política de Privacidad
        </Link>{' '}
        y{' '}
        <Link href="/cookies" className="text-[#FFEEC8] underline underline-offset-2">
          Cookies
        </Link>
        .
      </p>
      <div className="mt-3 flex shrink-0 items-center gap-2 sm:mt-0">
        <button
          type="button"
          onClick={() => handleDecision(false)}
          className="rounded-[2px] border border-white/20 px-3 py-2 font-mono text-[11px] uppercase tracking-wider text-[#C9C4B8] transition-colors hover:border-white/40 hover:text-white"
        >
          Rechazar
        </button>
        <button
          type="button"
          onClick={() => handleDecision(true)}
          className="rounded-[2px] bg-[#FFEEC8] px-3.5 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#080807] transition-colors hover:bg-[#f5c83b]"
        >
          Aceptar analítica
        </button>
      </div>
    </aside>
  );
}
