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
    window.dispatchEvent(new CustomEvent('ear:rgpd-consent-decided', { detail: { accepted } }));
    setVisible(false);
  };

  return (
    <aside
      aria-label="Preferencias de privacidad y cookies"
      data-testid="rgpd-cookie-banner"
      className="fixed bottom-[var(--ear-dock-h,0px)] lg:bottom-3 left-0 right-0 lg:left-3 lg:right-3 z-[85] mx-auto max-w-xl rounded-none lg:rounded-[2px] border-t lg:border border-black/15 bg-[#FFFFFF] px-4 py-2.5 text-[#050609] flex items-center justify-between gap-3"
    >
      <p className="min-w-0 truncate text-[11px] leading-snug text-[#52565E] sm:whitespace-normal">
        Cookies técnicas y analítica opcional.{' '}
        <Link href="/privacidad" className="font-medium text-[#050609] underline underline-offset-2 hover:text-[#E5412D]">
          Privacidad
        </Link>{' '}
        ·{' '}
        <Link href="/cookies" className="font-medium text-[#050609] underline underline-offset-2 hover:text-[#E5412D]">
          Cookies
        </Link>
      </p>
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => handleDecision(false)}
          className="rounded-[2px] border border-black/20 bg-[#F9F9F9] px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-[#050609] transition-colors hover:border-[#050609] cursor-pointer"
        >
          Rechazar
        </button>
        <button
          type="button"
          onClick={() => handleDecision(true)}
          className="rounded-[2px] bg-[#E5412D] px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#FFFFFF] transition-colors hover:bg-[#c93523] cursor-pointer"
        >
          Aceptar
        </button>
      </div>
    </aside>
  );
}
