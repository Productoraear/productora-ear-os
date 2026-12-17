import { prisma } from '@/lib/prisma';
import { generateDeterministicQrSvgDataUri } from '@/lib/portal/provider-workspace-store';
import {
  buildAdaptiveChecklist,
  type AlbumPhotoEntry,
  type BuyBoxCartLine,
  type ChecklistMilestone,
  type ComparatorFavoriteItem,
  type EventGuestRow,
  type EventSuiteMode,
  type MiEventoStatePayload,
  type RsvpMenuChoice,
} from '@/lib/mi-evento/mi-evento-shared';
export {
  addFavoriteWithTierRule,
  buildAdaptiveChecklist,
  parseGuestsClipboardImport,
  type AlbumPhotoEntry,
  type BuyBoxCartLine,
  type ChecklistMilestone,
  type ComparatorFavoriteItem,
  type EventGuestRow,
  type EventSuiteMode,
  type MiEventoStatePayload,
  type RsvpMenuChoice,
} from '@/lib/mi-evento/mi-evento-shared';

export function buildDefaultMiEventoState(
  eventToken: string,
  mode: EventSuiteMode = 'BODA',
): MiEventoStatePayload {
  const cleanToken = eventToken.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-') || 'mi-boda-ear';
  const eventSlug = cleanToken.startsWith('ev-') ? cleanToken : `ev-${cleanToken}`;
  const siteBase = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.productoraear.com').replace(/\/$/, '');
  const publicEventUrl = `${siteBase}/evento/${encodeURIComponent(eventSlug)}`;
  return {
    eventToken: cleanToken,
    eventSlug,
    mode,
    title: mode === 'AYUNTAMIENTO_B2G' ? 'Expediente Municipal' : mode === 'EMPRESA_B2B' ? 'Evento Corporativo' : 'Nuestra Celebración',
    eventDate: '2027-06-19',
    province: 'Madrid',
    venueProviderSlug: 'restaurante-ezkertza-berria',
    checklist: buildAdaptiveChecklist(mode),
    favoritesComparator: [],
    guests: [],
    seatingPlanHash: null,
    buyBoxCart: [],
    albumPhotos: [],
    budgetSummary: {
      budgetId: null,
      totalBudgetEur: 0,
      paidAmountEur: 0,
      pendingAmountEur: 0,
      expensesCount: 0,
    },
    shareUrls: {
      publicEventUrl,
      rsvpUrl: `${publicEventUrl}#rsvp`,
      albumQrSvgDataUri: generateDeterministicQrSvgDataUri(`${publicEventUrl}#album`),
    },
    updatedAt: new Date().toISOString(),
  };
}

export function promoteBuyBoxFallbackLine(
  cart: ReadonlyArray<BuyBoxCartLine>,
  lineId: string,
): { readonly ok: boolean; readonly next: ReadonlyArray<BuyBoxCartLine>; readonly promotedName: string | null } {
  let promotedName: string | null = null;
  const next = cart.map((line) => {
    if (line.lineId !== lineId || !line.fallbackSlug) return line;
    promotedName = line.fallbackName || line.fallbackSlug;
    return {
      ...line,
      primarySlug: line.fallbackSlug,
      primaryName: promotedName,
      fallbackSlug: null,
      fallbackName: null,
      status: 'PROMOTED_CANDIDATE_2' as const,
    };
  });
  return { ok: promotedName !== null, next, promotedName };
}

function fieldKeyForEvent(eventToken: string): string {
  return `mi_evento:${eventToken.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-')}`;
}

export async function loadMiEventoState(eventTokenOrSlug: string): Promise<MiEventoStatePayload> {
  const clean = eventTokenOrSlug.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-') || 'mi-boda-ear';
  const base = buildDefaultMiEventoState(clean);
  const candidateKeys = [fieldKeyForEvent(clean), fieldKeyForEvent(clean.replace(/^ev-/, ''))];

  try {
    const [field, budget] = await Promise.all([
      prisma.providerProfileField.findFirst({
        where: { providerSlug: 'mi-evento-suite', fieldKey: { in: candidateKeys } },
      }),
      prisma.budget.findFirst({
        include: { _count: { select: { expenses: true } } },
        orderBy: { updatedAt: 'desc' },
      }),
    ]);

    let state = base;
    if (field?.valueText) {
      const parsed = JSON.parse(field.valueText) as Partial<MiEventoStatePayload>;
      state = {
        ...base,
        ...parsed,
        checklist: Array.isArray(parsed.checklist) && parsed.checklist.length > 0 ? parsed.checklist : base.checklist,
        favoritesComparator: Array.isArray(parsed.favoritesComparator) ? parsed.favoritesComparator.slice(0, 3) : [],
        guests: Array.isArray(parsed.guests) ? parsed.guests : [],
        buyBoxCart: Array.isArray(parsed.buyBoxCart) ? parsed.buyBoxCart : [],
        albumPhotos: Array.isArray(parsed.albumPhotos) ? parsed.albumPhotos : [],
        shareUrls: base.shareUrls,
      };
    }

    if (budget) {
      state = {
        ...state,
        budgetSummary: {
          budgetId: budget.id,
          totalBudgetEur: budget.totalBudget,
          paidAmountEur: budget.paidAmount,
          pendingAmountEur: budget.pendingAmount,
          expensesCount: budget._count.expenses,
        },
      };
    }
    return state;
  } catch {
    return base;
  }
}

export async function saveMiEventoState(state: MiEventoStatePayload): Promise<MiEventoStatePayload> {
  const cleanToken = state.eventToken.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-') || 'mi-boda-ear';
  const siteBase = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.productoraear.com').replace(/\/$/, '');
  const eventSlug = state.eventSlug || (cleanToken.startsWith('ev-') ? cleanToken : `ev-${cleanToken}`);
  const publicEventUrl = `${siteBase}/evento/${encodeURIComponent(eventSlug)}`;
  const normalized: MiEventoStatePayload = {
    ...state,
    eventToken: cleanToken,
    eventSlug,
    favoritesComparator: state.favoritesComparator.slice(0, 3),
    shareUrls: {
      publicEventUrl,
      rsvpUrl: `${publicEventUrl}#rsvp`,
      albumQrSvgDataUri: generateDeterministicQrSvgDataUri(`${publicEventUrl}#album`),
    },
    updatedAt: new Date().toISOString(),
  };

  await prisma.$transaction(async (tx) => {
    await tx.providerProfileField.upsert({
      where: {
        uniq_provider_field: {
          providerSlug: 'mi-evento-suite',
          fieldKey: fieldKeyForEvent(cleanToken),
        },
      },
      create: {
        providerSlug: 'mi-evento-suite',
        fieldKey: fieldKeyForEvent(cleanToken),
        valueText: JSON.stringify(normalized),
        category: 'MI_EVENTO',
        updatedBy: 'client',
      },
      update: {
        valueText: JSON.stringify(normalized),
        updatedBy: 'client',
      },
    });

    if (normalized.venueProviderSlug) {
      await tx.providerProfileField.upsert({
        where: {
          uniq_provider_field: {
            providerSlug: normalized.venueProviderSlug.toLowerCase(),
            fieldKey: `seating_sync:${eventSlug}`,
          },
        },
        create: {
          providerSlug: normalized.venueProviderSlug.toLowerCase(),
          fieldKey: `seating_sync:${eventSlug}`,
          valueText: JSON.stringify({
            eventSlug,
            eventDate: normalized.eventDate,
            seatingPlanHash: normalized.seatingPlanHash,
            totalGuests: normalized.guests.length,
            confirmedGuests: normalized.guests.filter((g) => g.rsvpStatus === 'CONFIRMADO').length,
            allergensSummary: normalized.guests.flatMap((g) => g.allergens),
            updatedAt: normalized.updatedAt,
          }),
          category: 'SEATING_SYNC',
          updatedBy: 'mi_evento',
        },
        update: {
          valueText: JSON.stringify({
            eventSlug,
            eventDate: normalized.eventDate,
            seatingPlanHash: normalized.seatingPlanHash,
            totalGuests: normalized.guests.length,
            confirmedGuests: normalized.guests.filter((g) => g.rsvpStatus === 'CONFIRMADO').length,
            allergensSummary: normalized.guests.flatMap((g) => g.allergens),
            updatedAt: normalized.updatedAt,
          }),
          updatedBy: 'mi_evento',
        },
      });
    }
  });

  return normalized;
}
