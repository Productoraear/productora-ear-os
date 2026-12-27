'use client';

import React from 'react';
import { ShoppingBag, Check } from 'lucide-react';
import { useCart, type ExtendedServiceCategory } from '@/components/checkout/CartContext';

interface ProviderAddToEventButtonProps {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly category: string;
  readonly unitPriceEur: number;
  readonly depositPct: number;
  readonly locationLabel: string;
  readonly availabilityStatus?: 'CONFIRMED' | 'PENDING_PROVIDER';
}

function mapCategory(raw: string): ExtendedServiceCategory {
  const c = raw.toLowerCase();
  if (c.includes('finca') || c.includes('espacio') || c.includes('hotel')) return 'finca';
  if (c.includes('foto') || c.includes('video') || c.includes('vídeo')) return 'fotografia_video';
  if (c.includes('catering') || c.includes('banquet')) return 'catering_gastronomia';
  if (c.includes('sonido') || c.includes('dj') || c.includes('ilumin')) return 'sonido_audiovisual';
  if (c.includes('music') || c.includes('mariachi') || c.includes('artista')) return 'artista';
  if (c.includes('wedding') || c.includes('coordin')) return 'coordinador_boda';
  return 'evento';
}

export function ProviderAddToEventButton({
  id,
  slug,
  name,
  category,
  unitPriceEur,
  depositPct,
  locationLabel,
  availabilityStatus = 'PENDING_PROVIDER',
}: ProviderAddToEventButtonProps): React.JSX.Element {
  const { addItem, items } = useCart();
  const itemId = `prov-${slug}`;
  const isInCart = items.some((i) => i.id === itemId);

  const handleAdd = () => {
    addItem({
      id: itemId,
      name,
      category: mapCategory(category),
      providerId: id,
      providerSlug: slug,
      providerName: name,
      unitPriceEur: unitPriceEur > 0 ? unitPriceEur : 450,
      depositPct,
      availabilityStatus,
      description: `${category} · ${locationLabel}`,
    });
  };

  return (
    <button
      type="button"
      onClick={handleAdd}
      data-testid="provider-detail-add-to-event"
      className="inline-flex items-center justify-center gap-2 rounded-[2px] border border-[#FFEEC8]/60 bg-[#FFEEC8]/15 px-5 py-3 text-xs font-bold uppercase tracking-wider text-[#FFEEC8] transition hover:bg-[#FFEEC8] hover:text-[#080807] cursor-pointer"
    >
      {isInCart ? (
        <Check className="h-4 w-4" aria-hidden="true" />
      ) : (
        <ShoppingBag className="h-4 w-4" aria-hidden="true" />
      )}
      <span>{isInCart ? 'Añadido · Ver Tu Evento' : 'Añadir a mi evento'}</span>
    </button>
  );
}
