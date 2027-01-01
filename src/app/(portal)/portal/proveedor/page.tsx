import { timingSafeEqual } from 'node:crypto';
import type { Metadata } from 'next';
import { revalidatePath } from 'next/cache';
import Link from 'next/link';
import { cookies, headers } from 'next/headers';
import EntityCalendarBoard from '@/components/calendar/EntityCalendarBoard';
import { ProviderUniversalCockpitGate } from '@/components/providers/ProviderUniversalCockpitGate';
import { ProviderPortalWave2Tabs } from '@/components/providers/ProviderPortalWave2Tabs';
import B2bQuoteSimulator from '@/components/vendor/B2bQuoteSimulator';
import {
  getEntityCalendar,
  setEntityExternalIcal,
  syncExternalIcalToEntity,
} from '@/lib/calendar/entity-calendar-store';
import { loadProviderProfile } from '@/lib/providers/provider-profile-store';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';
import {
  mapTrojanCategoryToCatalog,
  ProviderProfileCategoryEnum,
  type ProviderProfileCategory,
} from '@/lib/providers/trojan-horse-schema';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Portal del Proveedor | Productora EAR',
  description:
    'Gestión multicanal de ficha profesional, distribución de sala y agenda sincronizada iCal.',
  // Herramienta de proveedor: jamás se indexa ni se ofrece al cliente final.
  robots: { index: false, follow: false },
};

interface PortalProveedorPageProps {
  readonly searchParams?: Promise<{
    readonly slug?: string;
    readonly category?: string;
  }>;
}

function safeTokenEquals(candidate: string | undefined, expected: string | undefined): boolean {
  const left = candidate?.trim() ?? '';
  const right = expected?.trim() ?? '';
  if (left.length === 0 || right.length === 0) return false;
  const bufA = Buffer.from(left, 'utf8');
  const bufB = Buffer.from(right, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function isLocalDevHost(rawHost: string | null): boolean {
  if (!rawHost) return false;
  const normalized = rawHost.trim().toLowerCase();
  if (normalized.length === 0) return false;
  const hostname = normalized.startsWith('[')
    ? normalized.slice(1, normalized.indexOf(']'))
    : (normalized.split(':')[0] ?? '');
  return hostname === 'localhost' || hostname === '127.0.0.1';
}

/**
 * ── GUARDA ESTRICTA DE SUPERFICIE (RBAC ZERO-LEAKAGE · R4) ──────────────────
 * Este cockpit expone la Ficha Universal de 380 campos y herramientas de
 * captación. Poda estricta en servidor (100 % fail-closed en producción):
 *   · ADMIN/EDITOR verificado (`requireAdminFromHeaders()` o coincidencia exacta
 *     en tiempo constante con `EAR_ADMIN_TOKEN`).
 *   · Proveedor autenticado (`ear_provider_token` / `x-ear-provider-token`
 *     coincidente con `EAR_PROVIDER_TOKEN`).
 *   · En desarrollo local (`NODE_ENV !== 'production'`) exclusivamente sobre
 *     `localhost` / `127.0.0.1` verificado desde `headers()`.
 *   · Nadie más → pantalla «Acceso restringido a proveedores», sin cargar perfil
 *     ni instanciar `ProviderUniversalCockpitGate`.
 */
export default async function PortalProveedorPage({ searchParams }: PortalProveedorPageProps) {
  const adminAuth = await requireAdminFromHeaders();
  const cookieStore = await cookies();
  const headerStore = await headers();

  const envAdminToken = process.env.EAR_ADMIN_TOKEN?.trim();
  const cookieAdminToken = cookieStore.get('ear_admin_token')?.value?.trim();
  const headerAdminToken = headerStore.get('x-ear-admin-token')?.trim();

  const envProviderToken = process.env.EAR_PROVIDER_TOKEN?.trim();
  const cookieProviderToken = cookieStore.get('ear_provider_token')?.value?.trim();
  const headerProviderToken = headerStore.get('x-ear-provider-token')?.trim();

  const hostHeader = headerStore.get('host');
  const forwardedHostHeader = headerStore.get('x-forwarded-host');
  const isLocalHost =
    isLocalDevHost(hostHeader) &&
    (forwardedHostHeader === null || isLocalDevHost(forwardedHostHeader));
  const allowLocalDevEnv =
    process.env.ALLOW_LOCAL_DEV_PORTAL === 'true' &&
    (process.env.NODE_ENV !== 'production' || isLocalHost);
  const isSafeLocalDev =
    (process.env.NODE_ENV !== 'production' && isLocalHost) || allowLocalDevEnv;

  const authorized =
    adminAuth.ok ||
    safeTokenEquals(cookieAdminToken, envAdminToken) ||
    safeTokenEquals(headerAdminToken, envAdminToken) ||
    safeTokenEquals(cookieProviderToken, envProviderToken) ||
    safeTokenEquals(headerProviderToken, envProviderToken) ||
    isSafeLocalDev;

  if (!authorized) {
    return (
      <main className="flex min-h-screen w-full items-center justify-center bg-[#080807] px-4 text-white">
        <section className="w-full max-w-md space-y-4 rounded-3xl border border-white/10 bg-[#09090D] p-6 text-center">
          <h1 className="text-lg font-bold text-[#F4F1EA]">Acceso restringido a proveedores</h1>
          <p className="text-sm leading-relaxed text-[#8E8A80]">
            El Centro de Mando del Proveedor contiene la ficha interna de 380 campos y las
            herramientas de captación. Inicia sesión con tu cuenta verificada para editarla.
          </p>
          <Link
            href={`/login?from=${encodeURIComponent('/portal/proveedor')}`}
            className="inline-flex items-center justify-center rounded-xl bg-[#FFEEC8] px-4 py-2 text-sm font-bold text-black transition-colors hover:bg-[#f7cb45]"
          >
            Iniciar sesión como proveedor
          </Link>
          <p className="text-[11px] text-[#6F6B62]">
            ¿Aún no tienes ficha? La Centralita oficial gestiona el alta: {CENTRALITA_EAR_OS}.
          </p>
        </section>
      </main>
    );
  }

  const resolvedParams = searchParams ? await searchParams : {};
  const slug = resolvedParams.slug || 'eduardo-martinez';

  // Validación y resolución segura de la categoría
  const rawCat = resolvedParams.category?.toUpperCase() || 'FINCA_ALQUILER';
  const categoryParsed = ProviderProfileCategoryEnum.safeParse(rawCat);
  const category: ProviderProfileCategory = categoryParsed.success
    ? categoryParsed.data
    : 'FINCA_ALQUILER';

  const catalogCategory = mapTrojanCategoryToCatalog(category);

  let initialValues: Record<string, string> = {};
  try {
    const profile = await loadProviderProfile(slug, catalogCategory);
    initialValues = { ...profile.values };
  } catch {
    // Si aún no existen registros persistidos, se arranca con el esquema limpio
    initialValues = {};
  }

  const businessName =
    slug === 'eduardo-martinez'
      ? 'Asador Tradicional de Gala en Derio (Txorierri)'
      : slug
          .split('-')
          .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
          .join(' ');

  // Unificación estricta de slug para la agenda soberana de Eduardo:
  // siempre `finca` + `restaurante-ezkertza-berria` para sincronizar con /api/agents/chat.
  const CALENDAR_KIND = 'finca' as const;
  const CALENDAR_SLUG = 'restaurante-ezkertza-berria';
  const CALENDAR_DISPLAY_NAME = 'Restaurante Ezkertza Berria';

  const calendarRecord = await getEntityCalendar(
    CALENDAR_KIND,
    CALENDAR_SLUG,
    CALENDAR_DISPLAY_NAME,
  );

  async function saveExternalIcalAction(formData: FormData): Promise<void> {
    'use server';
    const rawUrl = formData.get('externalIcalUrl');
    const icalUrl = typeof rawUrl === 'string' ? rawUrl.trim() : '';
    const updated = await setEntityExternalIcal(
      CALENDAR_KIND,
      CALENDAR_SLUG,
      icalUrl.length > 0 ? icalUrl : null,
      CALENDAR_DISPLAY_NAME,
    );
    if (updated.externalIcalUrl) {
      await syncExternalIcalToEntity(CALENDAR_KIND, CALENDAR_SLUG, {
        force: true,
        displayName: CALENDAR_DISPLAY_NAME,
      });
    }
    revalidatePath('/portal/proveedor');
  }

  return (
    <main className="w-full overflow-x-hidden min-h-screen bg-[#080807]">
      <section className="mx-auto w-full max-w-7xl px-4 pt-6 pb-8 sm:px-6 lg:px-8 space-y-6">
        <div className="rounded-3xl border border-[#FFEEC8]/25 bg-[#09090D] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-[11px] font-mono uppercase tracking-widest text-[#FFEEC8]">
                Agenda Soberana &amp; Sincronización iCal Universal · {CALENDAR_SLUG}
              </p>
              <h2 className="text-lg sm:text-xl font-bold text-[#F4F1EA]">
                Sincronizar calendario externo — {CALENDAR_DISPLAY_NAME}
              </h2>
              <p className="text-xs text-[#8E8A80] max-w-2xl">
                Pega tu enlace secreto en formato <code className="text-[#FFEEC8]">https://</code> o{' '}
                <code className="text-[#FFEEC8]">webcal://</code> de{' '}
                <strong className="text-[#F4F1EA]">
                  Google Calendar, Apple iCloud, Outlook, Calendly o TPV (.ics)
                </strong>
                . Las fechas ocupadas se importan automáticamente cada 5 minutos sin borrar tus
                bloqueos manuales ni reservas pagadas.
              </p>
            </div>
            <span className="rounded-full border border-white/10 bg-black/50 px-3 py-1 text-[11px] font-mono text-[#8E8A80]">
              {calendarRecord.externalIcalUrl ? 'Feed externo conectado' : 'Sin feed externo'}
            </span>
          </div>

          <form action={saveExternalIcalAction} className="flex flex-col sm:flex-row gap-3">
            <label htmlFor="externalIcalUrl" className="sr-only">
              URL secreta iCal de Google Calendar, Apple iCloud, Outlook, Calendly o TPV (.ics)
            </label>
            <input
              id="externalIcalUrl"
              name="externalIcalUrl"
              type="text"
              defaultValue={calendarRecord.externalIcalUrl ?? ''}
              placeholder="https://calendar.google.com/calendar/ical/.../basic.ics o webcal://p12-caldav.icloud.com/..."
              maxLength={500}
              className="flex-1 rounded-xl border border-white/15 bg-black/60 px-4 py-2.5 text-xs font-mono text-[#F4F1EA] placeholder:text-[#6F6B62] focus:border-[#FFEEC8] focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-xl bg-[#FFEEC8] px-5 py-2.5 text-xs font-mono font-bold uppercase tracking-wider text-black transition-colors hover:bg-[#f7cb45] shrink-0"
            >
              Guardar y sincronizar
            </button>
          </form>
        </div>

        <EntityCalendarBoard
          kind={CALENDAR_KIND}
          slug={CALENDAR_SLUG}
          canMutate={true}
        />
      </section>

      <ProviderUniversalCockpitGate
        initialSlug={slug}
        initialBusinessName={businessName}
        initialCategory={category}
        initialTier="CLAIMED_PRO"
        initialValues={initialValues}
      />

      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 space-y-6">
        <ProviderPortalWave2Tabs providerSlug={slug} mode="embudo" />
        <div className="rounded-3xl border border-white/10 bg-[#09090D] p-4 sm:p-6">
          <B2bQuoteSimulator />
        </div>
      </section>
    </main>
  );
}
