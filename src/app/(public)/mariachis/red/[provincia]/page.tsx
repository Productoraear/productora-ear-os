import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
    ShieldCheck,
    Check,
    ArrowRight,
    MessageCircle,
    PhoneCall,
    Lock,
    Wallet,
    TrendingUp,
    Music,
    AlertCircle,
    ChevronRight,
} from 'lucide-react';
import { MARIACHI_MARKETS } from '@/lib/seo/centralita-mariachis-dominance-engine';
import { MARIACHI_FORMATS } from '@/lib/mariachi/mariachi-formats';
import {
    buildOwnerOffer,
    isInvitationCode,
    provinceSlug,
} from '@/lib/mariachi/network-outreach';
import { CENTRALITA_MARIACHIS_ENTITY } from '@/lib/constants/centralita-mariachis-entity';
import { SPLIT_SOBERANO } from '@/lib/constants/ear-os-ssot';
import { UNCOVERED_PROVINCES_COUNT } from '@/lib/constants/mariachi-market-intelligence';

const BASE_URL =
    process.env.NEXT_PUBLIC_BASE_URL ||
    CENTRALITA_MARIACHIS_ENTITY.canonicalBase;

/** Mercados españoles de la malla (24). Son los que generan plaza de red. */
const SPANISH_MARKETS = MARIACHI_MARKETS.filter((market) => market.inSpain);

type SpanishMarket = (typeof SPANISH_MARKETS)[number];

/**
 * Resuelve la plaza aceptando slug canónico, slug derivado del nombre o el
 * nombre tal cual. Así ningún enlace de captación cae en un 404 por acentos o
 * mayúsculas.
 */
function findMarket(raw: string): SpanishMarket | undefined {
    const key = provinceSlug(raw);
    return (
        SPANISH_MARKETS.find((market) => provinceSlug(market.slug) === key) ??
        SPANISH_MARKETS.find((market) => provinceSlug(market.name) === key)
    );
}

interface RedPageProps {
    params: Promise<{ provincia: string }>;
    searchParams: Promise<{ inv?: string }>;
}

/** Formato monetario español. */
function euro(amount: number): string {
    return `${amount.toLocaleString('es-ES', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })} €`;
}

/**
 * Render bajo demanda (ƒ Dynamic) a propósito: la plaza se personaliza con el
 * código de invitación de `searchParams`, y leerlo en servidor impide el
 * prerender. Por eso NO hay `generateStaticParams` (sería una promesa de SSG
 * que Next nunca cumple) y por eso la ruta queda fuera del sitemap. El coste es
 * una SSR sin base de datos (~decenas de ms) en una URL noindex que solo se
 * abre desde WhatsApp 1:1.
 */
export async function generateMetadata({
    params,
}: RedPageProps): Promise<Metadata> {
    const { provincia } = await params;
    const market = findMarket(provincia);
    if (!market) {
        return { title: 'Plaza de red no disponible | Centralita de Mariachis' };
    }
    const title = `Plaza para agrupaciones de mariachi en ${market.name} · 0 € de cuota fija`;
    const description = `Tu agrupación de mariachi en ${market.name}, sin cuota mensual ni coste por lead: solo ${Math.round(
        SPLIT_SOBERANO.earOs * 100,
    )} % de infraestructura sobre bolo cobrado, depósito deducible y bloqueo atómico de fecha.`;
    const canonical = `${BASE_URL}/mariachis/red/${market.slug}`;
    return {
        title,
        description,
        // Landings de captación B2B distribuidas 1:1 por WhatsApp: 24 URLs
        // casi idénticas serían doorway y diluirían el clúster comercial de
        // clientes (Jaccard ≤ 0,10). Se sirven sin indexar a propósito.
        robots: { index: false, follow: false },
        alternates: { canonical },
        openGraph: {
            type: 'website',
            locale: 'es_ES',
            url: canonical,
            siteName: 'Productora EAR',
            title,
            description,
        },
        twitter: { card: 'summary_large_image', title, description },
    };
}

export default async function MariachiNetworkPlazaPage({
    params,
    searchParams,
}: RedPageProps) {
    const { provincia } = await params;
    const { inv } = await searchParams;

    const market = findMarket(provincia);
    if (!market) {
        notFound();
    }

    const offer = buildOwnerOffer(MARIACHI_FORMATS);
    const invitationCode =
        inv && isInvitationCode(inv) ? inv.toUpperCase() : null;
    const artistPct = Math.round(offer.artistPayoutRate * 100);
    const infraPct = Math.round(offer.successFeeRate * 100);
    const centralitaDigits =
        CENTRALITA_MARIACHIS_ENTITY.officialLineRaw.replace(/\D/g, '');
    const whatsappHref = `https://wa.me/${centralitaDigits}?text=${encodeURIComponent(
        `Hola ${CENTRALITA_MARIACHIS_ENTITY.operator}, tengo un grupo de mariachi en ${market.name} y quiero la plaza${
            invitationCode ? ` (invitación ${invitationCode})` : ''
        }.`,
    )}`;
    // El alta hereda la plaza y la invitación: sin esto el código sería decorativo.
    const joinHref = `/mariachis/unirse?prov=${encodeURIComponent(market.name)}${
        invitationCode ? `&inv=${invitationCode}` : ''
    }`;

    const jsonLd = {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'Service',
                '@id': `${BASE_URL}/mariachis/red/${market.slug}/#oferta-red`,
                name: `Plaza de agrupación de mariachi en ${market.name}`,
                description: `Alta de agrupaciones de mariachi en ${market.name} sin cuota fija: ${infraPct} % de infraestructura solo sobre bolo cobrado.`,
                areaServed: {
                    '@type': 'AdministrativeArea',
                    name: market.name,
                },
                provider: {
                    '@type': 'Organization',
                    '@id': `${BASE_URL}/#organization`,
                    name: CENTRALITA_MARIACHIS_ENTITY.legalName,
                    url: BASE_URL,
                    telephone: CENTRALITA_MARIACHIS_ENTITY.officialLineRaw,
                },
                offers: {
                    '@type': 'Offer',
                    priceCurrency: 'EUR',
                    price: '0',
                    description:
                        'Sin cuota de alta, sin mensualidad y sin permanencia. Comisión solo sobre bolo cobrado.',
                    availability: 'https://schema.org/InStock',
                },
            },
            {
                '@type': 'BreadcrumbList',
                itemListElement: [
                    {
                        '@type': 'ListItem',
                        position: 1,
                        name: 'Centralita de Mariachis',
                        item: `${BASE_URL}/mariachis`,
                    },
                    {
                        '@type': 'ListItem',
                        position: 2,
                        name: `Red de agrupaciones · ${market.name}`,
                        item: `${BASE_URL}/mariachis/red/${market.slug}`,
                    },
                ],
            },
        ],
    };

    return (
        <main className="spector-root pt-20 w-full overflow-x-hidden bg-[#FFFFFF] text-[#050609] selection:bg-[#FFEEC8] selection:text-[#050609]">
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
            />

            {/* Barra contextual */}
            <div className="w-full border-b border-black/10 bg-[#FFFFFF]/95 px-6 py-2.5 sticky top-0 z-40 backdrop-blur-md">
                <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 font-mono text-xs">
                    <Link
                        href="/mariachis"
                        className="inline-flex items-center gap-1.5 text-[#52565E] transition-colors duration-300 ease-out hover:text-[#E5412D]"
                    >
                        <ChevronRight
                            size={12}
                            className="rotate-180"
                            aria-hidden="true"
                        />
                        Centralita de Mariachis
                    </Link>
                    <div className="flex items-center gap-3">
                        <span className="text-[#52565E]">Red de agrupaciones</span>
                        <span className="font-semibold text-[#050609]">
                            {market.name}
                        </span>
                    </div>
                </div>
            </div>

            <div className="mx-auto max-w-5xl px-6 py-16 sm:py-24">
                {/* HERO */}
                <header className="mb-16">
                    <p className="inline-flex items-center gap-2 rounded-[2px] border border-[#E5412D]/30 bg-[#F9F9F9] px-4 py-1.5 font-mono text-[11px] uppercase tracking-[0.18em] text-[#E5412D]">
                        <Music size={13} aria-hidden="true" />
                        Plaza de red · {market.name}
                    </p>
                    <h1 className="mt-6 font-sans text-4xl font-semibold leading-[1.05] tracking-[-0.035em] text-[#050609] sm:text-5xl">
                        Tu grupo en {market.name},
                        <span className="block text-[#E5412D]">
                            sin pagar por adelantado.
                        </span>
                    </h1>
                    <p className="mt-6 max-w-2xl text-base leading-relaxed text-[#52565E] sm:text-lg">
                        Ni alta, ni cuota mensual, ni coste por contacto. Entras en
                        la Centralita, recibes el evento con los datos completos y
                        solo compartes infraestructura cuando el bolo se cobra.
                        Mercado local: {market.demand} — acceso por{' '}
                        {market.corridor} hacia {market.landmark}.
                    </p>
                    {invitationCode ? (
                        <p className="mt-6 inline-flex items-center gap-2 rounded-[2px] border border-black/15 bg-[#F9F9F9] px-4 py-2 font-mono text-xs text-[#52565E]">
                            <Lock
                                size={13}
                                className="text-[#E5412D]"
                                aria-hidden="true"
                            />
                            Invitación verificada ·{' '}
                            <strong className="tracking-[0.2em] text-[#050609]">
                                {invitationCode}
                            </strong>
                        </p>
                    ) : null}
                </header>

                {/* LA CUENTA QUE NADIE TE HACE */}
                <section aria-labelledby="cuenta" className="mb-16">
                    <h2
                        id="cuenta"
                        className="mb-6 font-sans text-2xl font-semibold tracking-[-0.02em] text-[#050609] sm:text-3xl"
                    >
                        La cuenta que nadie te hace
                    </h2>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="rounded-none border border-black/10 bg-[#F9F9F9] p-6">
                            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#52565E]">
                                Modelo de cuota fija
                            </p>
                            <p className="mt-3 font-sans text-3xl font-semibold text-[#52565E] tabular-nums">
                                {euro(offer.observedAnnualCostEur)}
                            </p>
                            <p className="mt-2 text-sm leading-relaxed text-[#52565E]">
                                Al año, cierres o no cierres. Y encima pagas{' '}
                                <strong className="text-[#050609]">
                                    4 € por cada lead aceptado
                                </strong>
                                , a ciegas: sin precio publicado, todo es
                                «consultar».
                            </p>
                        </div>
                        <div className="rounded-none border border-[#E5412D] border-t-2 bg-[#FFFFFF] p-6">
                            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#E5412D]">
                                Centralita de Mariachis
                            </p>
                            <p className="mt-3 font-sans text-3xl font-semibold text-[#050609] tabular-nums">
                                {euro(offer.fixedAnnualCostEur)} fijos
                            </p>
                            <p className="mt-2 text-sm leading-relaxed text-[#52565E]">
                                Pagas {infraPct} % de infraestructura solo cuando
                                el bolo está cobrado. Tú te quedas el{' '}
                                <strong className="text-[#050609]">
                                    {artistPct} %
                                </strong>
                                . Sin permanencia: sales cuando quieras.
                            </p>
                        </div>
                    </div>
                    <div className="mt-4 flex items-start gap-3 rounded-none border border-black/10 bg-[#F9F9F9] p-4 text-xs leading-relaxed text-[#52565E]">
                        <AlertCircle
                            size={15}
                            className="mt-0.5 shrink-0 text-[#E5412D]"
                            aria-hidden="true"
                        />
                        <p>
                            Transparencia total: con un bolo medio de{' '}
                            {euro(offer.averageBookingValueEur)}, nuestro modelo
                            solo cuesta más que su cuota fija a partir de{' '}
                            <strong className="text-[#050609]">
                                {offer.breakEvenBookings} bolos al año
                            </strong>{' '}
                            ({euro(offer.breakEvenGrossRevenueEur)} facturados).
                            Por debajo de esa cifra, el riesgo es nuestro.
                        </p>
                    </div>
                </section>

                {/* QUÉ RECIBES */}
                <section aria-labelledby="recibes" className="mb-16">
                    <h2
                        id="recibes"
                        className="mb-6 font-sans text-2xl font-semibold tracking-[-0.02em] text-[#050609] sm:text-3xl"
                    >
                        Qué recibes desde el minuto uno
                    </h2>
                    <ul className="grid gap-3 sm:grid-cols-2">
                        {offer.valueLines.map((line) => (
                            <li
                                key={line.label}
                                className="flex items-start gap-3 rounded-none border border-black/10 bg-[#FFFFFF] p-5 transition-colors hover:border-[#E5412D]/60"
                            >
                                <Check
                                    size={16}
                                    className="mt-0.5 shrink-0 text-[#E5412D]"
                                    aria-hidden="true"
                                />
                                <div>
                                    <p className="font-sans text-sm font-semibold text-[#050609]">
                                        {line.label}
                                        {line.valueEur !== null ? (
                                            <span className="ml-2 font-mono text-[11px] font-normal text-[#52565E]">
                                                {euro(line.valueEur)}
                                            </span>
                                        ) : null}
                                    </p>
                                    <p className="mt-1 text-xs leading-relaxed text-[#52565E]">
                                        {line.detail}
                                    </p>
                                </div>
                            </li>
                        ))}
                    </ul>
                </section>

                {/* FORMATOS */}
                <section aria-labelledby="formatos" className="mb-16">
                    <h2
                        id="formatos"
                        className="mb-2 font-sans text-2xl font-semibold tracking-[-0.02em] text-[#050609] sm:text-3xl"
                    >
                        Lo que cobra el cliente en {market.name}
                    </h2>
                    <p className="mb-6 text-sm text-[#52565E]">
                        Precio cerrado, publicado y sin «consultar». Tu neto es el{' '}
                        {artistPct} % de cada línea.
                    </p>
                    <div className="overflow-x-auto rounded-none border border-black/10 bg-[#FFFFFF]">
                        <table className="w-full text-left text-sm">
                            <thead>
                                <tr className="border-b border-black/10 bg-[#F9F9F9] font-mono text-[10px] uppercase tracking-[0.16em] text-[#52565E]">
                                    <th scope="col" className="px-5 py-3">
                                        Formación
                                    </th>
                                    <th scope="col" className="px-5 py-3">
                                        Músicos
                                    </th>
                                    <th scope="col" className="px-5 py-3 text-right">
                                        Tarifa
                                    </th>
                                    <th scope="col" className="px-5 py-3 text-right">
                                        Tu neto
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {MARIACHI_FORMATS.map((format) => (
                                    <tr
                                        key={format.id}
                                        className="border-b border-black/10 last:border-0 hover:bg-[#F9F9F9]"
                                    >
                                        <td className="px-5 py-3 font-medium text-[#050609]">
                                            {format.name}
                                        </td>
                                        <td className="px-5 py-3 font-mono text-[#52565E]">
                                            {format.members}
                                        </td>
                                        <td className="px-5 py-3 text-right font-mono text-[#050609] tabular-nums">
                                            {euro(format.basePrice)}
                                        </td>
                                        <td className="px-5 py-3 text-right font-mono font-semibold text-[#E5412D] tabular-nums">
                                            {euro(
                                                Math.round(
                                                    format.basePrice *
                                                        offer.artistPayoutRate,
                                                ),
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <p className="mt-3 text-[11px] leading-relaxed text-[#52565E]">
                        Tarifas base sin logística variable (0,50 €/km desde el km
                        50 y 120 € de hotel cuando procede).{' '}
                        {UNCOVERED_PROVINCES_COUNT} provincias del país siguen sin
                        plaza real: llegar antes es ocupar el mapa.
                    </p>
                </section>

                {/* CTA */}
                <section className="rounded-none border border-[#E5412D]/40 bg-[#F9F9F9] p-8 sm:p-10">
                    <h2 className="font-sans text-2xl font-semibold tracking-[-0.02em] text-[#050609] sm:text-3xl">
                        Dos formas de entrar. Elige la tuya.
                    </h2>
                    <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#52565E]">
                        Sin formularios eternos ni llamadas de insistencia. Si te
                        interesa, hablas con {CENTRALITA_MARIACHIS_ENTITY.operator}{' '}
                        directamente.
                    </p>
                    <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                        <Link
                            href={joinHref}
                            className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-[2px] bg-[#E5412D] px-6 py-4 text-sm font-semibold uppercase tracking-wider text-[#FFFFFF] transition-colors hover:bg-[#c83422]"
                        >
                            <ShieldCheck size={16} aria-hidden="true" />
                            Activar mi perfil
                            <ArrowRight size={16} aria-hidden="true" />
                        </Link>
                        <a
                            href={whatsappHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-[2px] border border-black/20 bg-[#FFFFFF] px-6 py-4 text-sm font-semibold uppercase tracking-wider text-[#050609] transition-colors hover:border-[#E5412D] hover:text-[#E5412D]"
                        >
                            <MessageCircle size={16} aria-hidden="true" />
                            Hablar por WhatsApp
                        </a>
                    </div>
                    <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-black/10 pt-5 font-mono text-[11px] text-[#52565E]">
                        <a
                            href={`tel:${CENTRALITA_MARIACHIS_ENTITY.officialLineRaw}`}
                            className="inline-flex items-center gap-1.5 transition-colors hover:text-[#050609]"
                        >
                            <PhoneCall size={12} className="text-[#E5412D]" />
                            {CENTRALITA_MARIACHIS_ENTITY.officialLine}
                        </a>
                        <span className="inline-flex items-center gap-1.5">
                            <Wallet size={12} className="text-[#E5412D]" />
                            {euro(offer.depositEur)} deducible al cliente
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                            <TrendingUp size={12} className="text-[#E5412D]" />
                            {artistPct} % neto al grupo
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                            <Lock size={12} className="text-[#E5412D]" />
                            Fecha bloqueada de forma atómica
                        </span>
                    </div>
                </section>

                <p className="mt-10 text-[11px] leading-relaxed text-[#52565E]">
                    Datos de mercado observados el 2026-10-28 sobre páginas públicas
                    de intermediación en España. No reproducimos catálogos, textos
                    ni marcas de terceros: este documento describe únicamente
                    condiciones de nuestra propia oferta. Comunicación comercial
                    con baja inmediata a un solo mensaje (RGPD, art. 21).
                </p>
            </div>
        </main>
    );
}
