'use server';

import {
  matchBlackBoxPack,
  type BlackBoxInput,
  type BlackBoxPackResult,
} from '@/lib/presupuesto/blackbox-matcher';
import { searchProvidersServer } from '@/lib/providers/directory-search-server';
import { isProvinceMatch } from '@/lib/constants/spain-regions-and-categories';
import { getEntityCalendar } from '@/lib/calendar/entity-calendar-store';
import {
  buildEntityCalendarHref,
  getEntityDayAvailability,
} from '@/lib/calendar/entity-calendar-engine';
import { inferCalendarKindFromCategory } from '@/lib/calendar/entity-calendar-types';
import { checkDateAvailability } from '@/lib/availability/atomicDateLockEngine';

export interface BlackBoxMatchedProvider {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly category: string;
  readonly province: string;
  readonly affinityScore: number;
  readonly affinityTier: 'GUANTE_90' | 'ALTO_ENCAJE' | 'EXPLORAR';
  readonly calendarMode: 'LIVE_CALENDAR' | 'ON_REQUEST_24H';
  readonly calendarAvailable: boolean;
  readonly calendarLabel: string;
  readonly priceLabel: string;
  readonly reasons: readonly string[];
  readonly warnings: readonly string[];
  readonly calendarHref: string;
  readonly image: string | null;
}

export async function computeBlackBoxPackAction(
  input: BlackBoxInput,
): Promise<BlackBoxPackResult> {
  return matchBlackBoxPack(input);
}


function isValidMediaUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const t = url.trim();
  if (!t) return false;
  const low = t.toLowerCase();
  if (low.includes('.svg') || low.includes('default_avatar') || low.includes('gen_logoheader')) return false;
  return t.startsWith('http://') || t.startsWith('https://') || t.startsWith('/');
}

function firstFromList(val: unknown): string | null {
  if (!Array.isArray(val)) return null;
  for (const entry of val) {
    if (isValidMediaUrl(entry)) return entry.trim();
    if (entry && typeof entry === 'object') {
      const obj = entry as Record<string, unknown>;
      const cand = obj.local || obj.url || obj.src || obj.url_origin || obj.origin;
      if (isValidMediaUrl(cand)) return cand.trim();
    }
  }
  return null;
}

function extractRealProviderImage(rec: Record<string, unknown>): string | null {
  const direct = [rec.img, rec.image, rec.imageUrl, rec.coverImage, rec.photo];
  for (const d of direct) {
    if (isValidMediaUrl(d)) return d.trim();
  }
  const fromRoot = firstFromList(rec.gallery) || firstFromList(rec.media) || firstFromList(rec.multimedia);
  if (fromRoot) return fromRoot;
  if (rec.atomic_specs && typeof rec.atomic_specs === 'object') {
    const specs = rec.atomic_specs as Record<string, unknown>;
    return firstFromList(specs.media) || firstFromList(specs.gallery);
  }
  return null;
}

function asStr(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

function asNum(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null;
}

function categorySharePct(cat: string): number {
  const c = cat.toLowerCase();
  if (c.includes('finca') || c.includes('catering')) return 0.5;
  if (c.includes('music') || c.includes('sonido') || c.includes('artista')) return 0.15;
  return 0.12;
}

export async function matchProvidersForPackAction(
  input: BlackBoxInput,
): Promise<BlackBoxMatchedProvider[]> {
  const dateIso = /^\d{4}-\d{2}-\d{2}/.test(input.date)
    ? input.date.slice(0, 10)
    : new Date().toISOString().slice(0, 10);

  const search = await searchProvidersServer({
    province: input.provinceOrLocation || null,
    page: 1,
    limit: 36,
  });

  const rawList = Array.isArray(search.providers) ? search.providers : [];
  const evaluated: BlackBoxMatchedProvider[] = [];

  for (const item of rawList.slice(0, 18)) {
    const rec = item as unknown as Record<string, unknown>;
    const id = asStr(rec.id) || asStr(rec.slug);
    const slug = asStr(rec.slug) || id;
    const name = asStr(rec.name) || 'Proveedor verificado';
    const category = asStr(rec.category) || 'servicios';
    const province = asStr(rec.province) || input.provinceOrLocation;
    const basePrice = asNum(rec.basePrice);
    const rating = asNum(rec.rating);
    const reviews = asNum(rec.reviewsCount) ?? asNum(rec.reviews);
    const maxPax = asNum(rec.capacidadMaxPax);
    const verified = rec.verified === true || rec.isPreferred === true;
    const image = extractRealProviderImage(rec);

    if (!slug) continue;

    let score = 0;
    const reasons: string[] = [];
    const warnings: string[] = [];

    if (isProvinceMatch(input.provinceOrLocation, province)) {
      score += 30;
      reasons.push(`Cobertura directa en ${province}`);
    } else {
      warnings.push(`Sede en ${province || 'otra provincia'}`);
    }

    if (maxPax !== null) {
      if (maxPax >= input.pax) {
        score += 20;
        reasons.push(`Aforo cubierto (hasta ${maxPax} pax)`);
      } else {
        warnings.push(`Aforo máximo (${maxPax} pax) inferior a ${input.pax} invitados`);
      }
    } else {
      score += 10;
    }

    const targetCatBudget = Math.max(350, input.targetBudgetEur * categorySharePct(category));
    if (basePrice !== null) {
      if (basePrice <= targetCatBudget) {
        score += 25;
        reasons.push(`Tarifa desde ${basePrice.toLocaleString('es-ES')} € dentro de partida`);
      } else if (basePrice <= targetCatBudget * 1.2) {
        score += 17;
        reasons.push(`Tarifa desde ${basePrice.toLocaleString('es-ES')} € (margen +20 %)`);
      } else {
        score += 5;
        warnings.push(`Tarifa desde ${basePrice.toLocaleString('es-ES')} € supera la partida estimada`);
      }
    } else {
      score += 12;
      warnings.push('Tarifa bajo presupuesto personalizado');
    }

    if (verified) {
      score += 8;
      reasons.push('Ficha verificada');
    }
    if (rating !== null && rating >= 4.2) {
      score += 7;
      reasons.push(`Valoración ${rating.toFixed(1)}/5${reviews ? ` (${reviews} opiniones)` : ''}`);
    }

    const isEdwin = slug === 'edwin-agudelo' || /edwin\s+agudelo/i.test(name);
    const kind = isEdwin ? 'artista' : inferCalendarKindFromCategory(category);
    const entitySlug = isEdwin ? 'edwin-agudelo' : slug;

    let calendarMode: 'LIVE_CALENDAR' | 'ON_REQUEST_24H' = 'ON_REQUEST_24H';
    let calendarAvailable = true;
    let calendarLabel = 'Confirmación de fecha en < 24 h';

    const calRecord = await getEntityCalendar(kind, entitySlug, name);
    const hasConnectedCalendar =
      isEdwin ||
      Boolean(calRecord.externalIcalUrl) ||
      calRecord.blockedDates.length > 0 ||
      calRecord.confirmedDates.length > 0;

    if (hasConnectedCalendar) {
      calendarMode = 'LIVE_CALENDAR';
      const dayAvail = getEntityDayAvailability(calRecord, dateIso);
      const lockCheck = await checkDateAvailability({
        eventDate: dateIso,
        entityKind: kind,
        entitySlug,
        artistProfileId: isEdwin ? 'edwin-agudelo' : undefined,
      });

      if (dayAvail.status === 'BLOQUEADO' || dayAvail.status === 'PASADO' || !lockCheck.available) {
        calendarAvailable = false;
        calendarLabel = dayAvail.reason || 'Fecha ocupada en calendario en vivo';
        warnings.push(`Agenda ocupada el ${dateIso}`);
      } else {
        calendarAvailable = true;
        calendarLabel = isEdwin
          ? 'Agenda en vivo libre (Paciente Cero)'
          : 'Agenda en vivo libre';
        score += 10;
        reasons.push(`Disponible el ${dateIso}`);
      }
    } else {
      score += 5;
    }

    const finalScore = Math.max(0, Math.min(100, Math.round(score)));
    const affinityTier: BlackBoxMatchedProvider['affinityTier'] =
      finalScore >= 85 ? 'GUANTE_90' : finalScore >= 65 ? 'ALTO_ENCAJE' : 'EXPLORAR';

    evaluated.push({
      id,
      slug: entitySlug,
      name,
      category,
      province: province || input.provinceOrLocation,
      affinityScore: finalScore,
      affinityTier,
      calendarMode,
      calendarAvailable,
      calendarLabel,
      priceLabel: basePrice !== null ? `Desde ${basePrice.toLocaleString('es-ES')} €` : 'Bajo consulta',
      reasons: reasons.slice(0, 3),
      warnings: warnings.slice(0, 2),
      calendarHref: buildEntityCalendarHref(kind, entitySlug, {
        date: dateIso,
        intent: 'bloquear',
      }),
      image,
    });
  }

  return evaluated
    .sort((a, b) => {
      if (a.calendarAvailable !== b.calendarAvailable) return a.calendarAvailable ? -1 : 1;
      if (b.affinityScore !== a.affinityScore) return b.affinityScore - a.affinityScore;
      return a.name.localeCompare(b.name, 'es');
    })
    .slice(0, 6);
}