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
      className="fixed bottom-[calc(var(--ear-dock-h,5rem)+0.5rem)] lg:bottom-3 left-3 right-3 z-[85] mx-auto max-w-xl rounded-[2px] border border-white/15 bg-[#11110F] px-3.5 py-2.5 text-[#F4F1EA] flex flex-wrap items-center justify-between gap-2"
    >
      <p className="text-[11px] leading-snug text-[#C9C4B8]">
        Usamos cookies técnicas y analítica opcional.{' '}
        <Link href="/privacidad" className="text-[#FFEEC8] underline underline-offset-2">
          Privacidad
        </Link>{' '}
        ·{' '}
        <Link href="/cookies" className="text-[#FFEEC8] underline underline-offset-2">
          Cookies
        </Link>
      </p>
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => handleDecision(false)}
          className="rounded-[2px] border border-white/20 px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider text-[#C9C4B8] transition-colors hover:border-white/40 hover:text-white"
        >
          Rechazar
        </button>
        <button
          type="button"
          onClick={() => handleDecision(true)}
          className="rounded-[2px] bg-[#FFEEC8] px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#080807] transition-colors hover:bg-[#FFFBF2]"
        >
          Aceptar
        </button>
      </div>
    </aside>
  );
}
