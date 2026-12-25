import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import {
  MapPin,
  Route,
  Hotel,
  BadgeEuro,
  ShieldCheck,
  Sparkles,
  Landmark,
  Brain,
  Building2,
} from 'lucide-react';
import { buildDynamicArtistSchema } from '@/lib/seo/schemaOrgGenerator';
import {
  resolveProvinceLogisticsFromHub,
  buildArtistTaxonomyNode,
  buildArtistBreadcrumbs,
  slugifyTaxonomySegment,
  ARTIST_SUBCATEGORIES,
  type ArtistCanonicalSubcategory,
} from '@/lib/taxonomy/universal-taxonomy-router';
import {
  calculateDispatchQuote,
  DISPATCH_ORIGIN,
  type DispatchQuote,
} from '@/lib/logistics/dispatch-calculator';
import {
  getSovereignArtistBySlug,
  type SovereignArtistItem,
} from '@/lib/constants/sovereign-artists-roster';
import { MARIACHI_FORMATS } from '@/lib/mariachi/mariachi-formats';
import {
  ARTIST_OCCASIONS,
  OCCASION_PROFILES,
  resolveOccasion,
  type ArtistOccasion,
} from '@/lib/artists/artist-occasions';
import {
  AJUSTE_PREVENTIVO_B2G_EUR,
  CENTRALITA_EAR_OS,
  SPLIT_SOBERANO,
  WATTS_PER_PAX,
  LIMITE_SPL_DB,
} from '@/lib/constants/ear-os-ssot';
import RepertoireBookingClient from './RepertoireBookingClient';

interface Props {
  params: Promise<{ vertical: string; nivel3: string; nivel4: string; slug: string }>;
}

/**
 * PLANTILLA DE ALTA FIDELIDAD MULTI-OCASIÓN — DIRECTORIO GLOBAL DE ARTISTAS.
 * La misma plantilla resuelve el storefront polimórfico de Edwin Agudelo en:
 *   /bodas/musica/{prov}/{genero}/edwin-agudelo
 *   /ayuntamientos/musica/{prov}/{genero}/edwin-agudelo  (B2G · Art. 118 LCSP · FACe)
 *   /aniversarios/musica/{prov}/{genero}/edwin-agudelo
 *   /cumpleanos/musica/{prov}/{genero}/edwin-agudelo
 *   /residencias-vimume/musica/{prov}/{genero}/edwin-agudelo  (Protocolo 40 Hz)
 * El copy de cabecera se adapta por ocasión (Directiva CEO §1.2 / §1.3).
 * El registro canónico de ocasiones vive en `@/lib/artists/artist-occasions`.
 */
const CATEGORIA = 'musica';
const CENTRALITA_CLEAN = CENTRALITA_EAR_OS.replace(/\D/g, '');

/**
 * Resuelve semánticamente los niveles 3 y 4 del directorio polimórfico.
 * Soporta AMBOS órdenes de segmento (Directiva provincia/genero y taxonómico
 * genero/provincia). Devuelve `null` (notFound) si no es canónico.
 */
function resolveDirectoryLevels(
  nivel3: string,
  nivel4: string,
): { province: string; genre: ArtistCanonicalSubcategory } | null {
  const g3 = slugifyTaxonomySegment(nivel3);
  const g4 = slugifyTaxonomySegment(nivel4);
  const isProv3 = resolveProvinceLogisticsFromHub(g3).slug === g3;
  const isProv4 = resolveProvinceLogisticsFromHub(g4).slug === g4;
  const isGenre3 = (ARTIST_SUBCATEGORIES as readonly string[]).includes(g3);
  const isGenre4 = (ARTIST_SUBCATEGORIES as readonly string[]).includes(g4);

  if (isProv3 && isGenre4) return { province: g3, genre: g4 as ArtistCanonicalSubcategory };
  if (isProv4 && isGenre3) return { province: g4, genre: g3 as ArtistCanonicalSubcategory };
  return null;
}

function resolveArtist(slug: string): SovereignArtistItem | null {
  const clean = slugifyTaxonomySegment(slug);
  return getSovereignArtistBySlug(clean) ?? null;
}

/**
 * Copy de cabecera adaptado por ocasión (Directiva CEO §1.2 / §1.3):
 *  · ayuntamientos       -> Contratación Pública (Art. 118 LCSP, FACe, memoria acústica).
 *  · residencias-vimume  -> Protocolo de estimulación cognitiva neuroacústica 40 Hz.
 */
function buildOccasionHeroCopy(
  occasion: ArtistOccasion,
  provinceName: string,
  quote: DispatchQuote,
): string {
  switch (occasion) {
    case 'ayuntamientos':
      return `Concierto institucional desde ${quote.origin.name} (${quote.distanceKm} km) bajo expediente de Contrato Menor Art. 118 LCSP (< ${AJUSTE_PREVENTIVO_B2G_EUR.toLocaleString('es-ES')} €), ` +
        `facturación electrónica FACe / DIR3 y memoria acústica calibrada a sonido profesional calibrado (&lt; ${LIMITE_SPL_DB} dB SPL, Ley 37/2003), ` +
        `con bloqueo de fecha mediante fianza deducible de ${quote.depositEur} €.`;
    case 'residencias-vimume':
      return `Programa de estimulación cognitiva neuroacústica a 40 Hz (VIMUME) para residencias y centros de mayores en ${provinceName}, ` +
        `desde ${quote.origin.name} (${quote.distanceKm} km), con repertorio canónico de 35 temas, ` +
        `acústica calibrada a sonido profesional calibrado (&lt; ${LIMITE_SPL_DB} dB SPL) y fianza deducible de ${quote.depositEur} €. ` +
        `VIMUME es un programa de bienestar y estimulación, no un tratamiento médico.`;
    case 'aniversarios':
      return `Serenata de aniversario y homenaje en ${provinceName} con despacho geodésico desde ${quote.origin.name} (${quote.distanceKm} km), ` +
        `repertorio canónico de 35 temas, dedicatoria personalizada en vivo, acústica a sonido profesional calibrado (&lt; ${LIMITE_SPL_DB} dB SPL) ` +
        `y bloqueo de fecha con fianza deducible de ${quote.depositEur} €.`;
    case 'cumpleanos':
      return `Celebración privada de cumpleaños en ${provinceName} con despacho geodésico desde ${quote.origin.name} (${quote.distanceKm} km), ` +
        `repertorio canónico de 35 temas, photocall temático, acústica a sonido profesional calibrado (&lt; ${LIMITE_SPL_DB} dB SPL) ` +
        `y bloqueo de fecha con fianza deducible de ${quote.depositEur} €.`;
    case 'corporativo':
      return `Impacto escénico para eventos corporativos en ${provinceName} con despacho geodésico desde ${quote.origin.name} (${quote.distanceKm} km), ` +
        `repertorio canónico de 35 temas, acústica calibrada a sonido profesional calibrado (&lt; ${LIMITE_SPL_DB} dB SPL) ` +
        `y bloqueo de fecha con fianza deducible de ${quote.depositEur} €.`;
    case 'fiestas-patronales':
      return `Festejo popular bajo expediente de Contrato Menor Art. 118 LCSP (< ${AJUSTE_PREVENTIVO_B2G_EUR.toLocaleString('es-ES')} €) en ${provinceName}, ` +
        `con despacho geodésico desde ${quote.origin.name} (${quote.distanceKm} km), facturación electrónica FACe / DIR3, ` +
        `memoria acústica calibrada a sonido profesional calibrado (&lt; ${LIMITE_SPL_DB} dB SPL, Ley 37/2003) y bloqueo de fecha ` +
        `con fianza deducible de ${quote.depositEur} €.`;
    default:
      return `despacho geodésico desde ${quote.origin.name} (${quote.distanceKm} km), repertorio canónico de 35 temas, ` +
        `acústica calibrada a sonido profesional calibrado (&lt; ${LIMITE_SPL_DB} dB SPL, Ley 37/2003) y ` +
        `bloqueo de fecha con fianza deducible de ${quote.depositEur} €.`;
  }
}

function buildOccasionMetaDescription(
  occasion: ArtistOccasion,
  artistName: string,
  provinceName: string,
  quote: DispatchQuote,
): string {
  switch (occasion) {
    case 'ayuntamientos':
      return `${artistName} (Paciente Cero e78903) para contratación pública en ${provinceName}: expediente Art. 118 LCSP ` +
        `(< ${AJUSTE_PREVENTIVO_B2G_EUR.toLocaleString('es-ES')} €), facturación FACe / DIR3, memoria acústica < ${LIMITE_SPL_DB} dB SPL, ` +
        `${quote.distanceKm} km desde ${DISPATCH_ORIGIN.name} (${quote.logisticsEur.toFixed(2).replace('.', ',')} € logística + ${quote.hotelEur.toFixed(2).replace('.', ',')} € hotel si aplica) y fianza deducible de ${quote.depositEur} €.`;
    case 'residencias-vimume':
      return `${artistName} (Paciente Cero e78903) para residencias y centros de mayores en ${provinceName}: protocolo de estimulación ` +
        `cognitiva neuroacústica 40 Hz (VIMUME, programa de bienestar, no tratamiento médico), ${quote.distanceKm} km desde ${DISPATCH_ORIGIN.name} ` +
        `(${quote.logisticsEur.toFixed(2).replace('.', ',')} € logística) y fianza deducible de ${quote.depositEur} €.`;
    case 'aniversarios':
      return `${artistName} (Paciente Cero e78903) para aniversarios y bodas de oro/plata en ${provinceName}: serenata de homenaje con dedicatoria ` +
        `en vivo, ${quote.distanceKm} km desde ${DISPATCH_ORIGIN.name}, repertorio de 35 temas y fianza deducible de ${quote.depositEur} €.`;
    case 'cumpleanos':
      return `${artistName} (Paciente Cero e78903) para cumpleaños y celebraciones privadas en ${provinceName}: repertorio de 35 temas, ` +
        `photocall temático, ${quote.distanceKm} km desde ${DISPATCH_ORIGIN.name} y fianza deducible de ${quote.depositEur} €.`;
    case 'corporativo':
      return `${artistName} (Paciente Cero e78903) para eventos corporativos en ${provinceName}: repertorio de gala de 35 temas, ` +
        `${quote.distanceKm} km desde ${DISPATCH_ORIGIN.name} (${quote.logisticsEur.toFixed(2).replace('.', ',')} € logística) ` +
        `y fianza deducible de ${quote.depositEur} €.`;
    case 'fiestas-patronales':
      return `${artistName} (Paciente Cero e78903) para fiestas patronales y festejos populares en ${provinceName}: expediente Art. 118 LCSP ` +
        `(< ${AJUSTE_PREVENTIVO_B2G_EUR.toLocaleString('es-ES')} €), facturación FACe / DIR3, memoria acústica < ${LIMITE_SPL_DB} dB SPL, ` +
        `${quote.distanceKm} km desde ${DISPATCH_ORIGIN.name} y fianza deducible de ${quote.depositEur} €.`;
    default:
      return `${artistName} (Paciente Cero e78903) para bodas en ${provinceName}: ${quote.distanceKm} km desde ${DISPATCH_ORIGIN.name} ` +
        `(${quote.logisticsEur.toFixed(2).replace('.', ',')} € logística + ${quote.hotelEur.toFixed(2).replace('.', ',')} € hotel si aplica), repertorio de 35 temas, ` +
        `fianza deducible de ${quote.depositEur} € y pago directo transparente ${Math.round(SPLIT_SOBERANO.artista * 100)}/${Math.round(SPLIT_SOBERANO.earOs * 100)}/${Math.round(SPLIT_SOBERANO.vimume * 100)}.`;
  }
}


export const dynamicParams = true;

export function generateStaticParams() {
  const topProvinces = ['huesca', 'madrid', 'toledo'];
  const topGenres = ['mariachis', 'solistas'];
  const params: Array<{ vertical: string; nivel3: string; nivel4: string; slug: string }> = [];
  for (const occasion of ARTIST_OCCASIONS) {
    for (const prov of topProvinces) {
      for (const genre of topGenres) {
        // Orden taxonómico (canónico del taxonomy router)
        params.push({ vertical: occasion, nivel3: genre, nivel4: prov, slug: 'edwin-agudelo' });
        // Orden Directiva (provincia/genero) — URL de comprobación del megaprompt
        params.push({ vertical: occasion, nivel3: prov, nivel4: genre, slug: 'edwin-agudelo' });
      }
    }
  }
  return params;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { vertical: rawVertical, nivel3, nivel4, slug } = await params;
  const occasion = resolveOccasion(rawVertical);
  const levels = resolveDirectoryLevels(nivel3, nivel4);
  const artist = resolveArtist(slug);
  if (!occasion || !levels || !artist) {
    return { title: 'Artista no disponible | Productora EAR' };
  }

  const profile = OCCASION_PROFILES[occasion];
  const node = buildArtistTaxonomyNode({
    vertical: profile.vertical,
    subcategory: levels.genre,
    province: levels.province,
    artistSlug: slug,
    artistName: artist.name,
  });
  const quote = calculateDispatchQuote({ destination: levels.province });
  const provinceName = quote.destination.name;
  const canonicalPath = `/${occasion}/${CATEGORIA}/${levels.genre}/${levels.province}/${slug}`;
  const canonicalUrl = `https://productoraear.com${canonicalPath}`;

  const title = `${artist.name} · ${node.level3Subcategory.label} ${profile.titlePreposition} ${provinceName} | Desde ${quote.baseEur} €`;
  const description = buildOccasionMetaDescription(occasion, artist.name, provinceName, quote);

  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: {
      title,
      description,
      type: 'website',
      url: canonicalUrl,
      images: [{ url: 'https://productoraear.com/images/brand/ear_logo_official_diamond.png', alt: `${artist.name} · Productora EAR` }],
    },
  };
}


export default async function ArtistPolymorphicStorefrontPage({ params }: Props) {
  const { vertical: rawVertical, nivel3, nivel4, slug } = await params;
  const occasion = resolveOccasion(rawVertical);
  const levels = resolveDirectoryLevels(nivel3, nivel4);
  const artist = resolveArtist(slug);
  if (!occasion || !levels || !artist) {
    notFound();
  }

  const profile = OCCASION_PROFILES[occasion];
  const node = buildArtistTaxonomyNode({
    vertical: profile.vertical,
    subcategory: levels.genre,
    province: levels.province,
    artistSlug: slug,
    artistName: artist.name,
  });

  const quote: DispatchQuote = calculateDispatchQuote({ destination: levels.province, endHour: 23 });
  const provinceName = quote.destination.name;
  const breadcrumbs = buildArtistBreadcrumbs(node, { baseUrl: 'https://productoraear.com' });
  const canonicalPath = `/${occasion}/${CATEGORIA}/${levels.genre}/${levels.province}/${slug}`;
  const schemaGraph = buildDynamicArtistSchema('edwin-agudelo', profile.vertical, levels.province, {
    baseUrl: 'https://productoraear.com',
    canonicalPathOverride: canonicalPath,
  });
  const formatos = MARIACHI_FORMATS;
  const heroCopy = buildOccasionHeroCopy(occasion, provinceName, quote);

  return (
    <main className="min-h-screen bg-[#050505] text-white selection:bg-[#FFEEC8] selection:text-black font-sans pt-28 pb-36 px-4 sm:px-6 lg:px-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schemaGraph) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }} />

      <div className="max-w-7xl mx-auto space-y-16">
        {/* Breadcrumb 5 niveles */}
        <nav aria-label="Miga de pan" className="flex items-center flex-wrap gap-2 text-xs font-mono text-zinc-500">
          <Link href="/" className="hover:text-[#FFEEC8] transition-colors">Inicio</Link>
          <span aria-hidden>/</span>
          <Link href={node.level1Vertical.href} className="hover:text-[#FFEEC8] transition-colors">{node.level1Vertical.label}</Link>
          <span aria-hidden>/</span>
          <Link href={node.level2MacroGremio.href} className="hover:text-[#FFEEC8] transition-colors">{node.level2MacroGremio.label}</Link>
          <span aria-hidden>/</span>
          <Link href={node.level3Subcategory.href} className="hover:text-[#FFEEC8] transition-colors">{node.level3Subcategory.label}</Link>
          <span aria-hidden>/</span>
          <Link href={node.level4Territory.href} className="hover:text-[#FFEEC8] transition-colors">{provinceName}</Link>
          <span aria-hidden>/</span>
          <span className="text-[#FFEEC8] font-bold" aria-current="page">{artist.name}</span>
        </nav>

        {/* HERO */}
        <header className="space-y-6 max-w-4xl">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-[#FFEEC8]/10 border border-[#FFEEC8]/30 text-[#FFEEC8] rounded-full text-xs font-mono uppercase font-bold tracking-wider">
            {occasion === 'ayuntamientos' || occasion === 'fiestas-patronales' ? (
              <Landmark size={14} aria-hidden="true" />
            ) : occasion === 'residencias-vimume' ? (
              <Brain size={14} aria-hidden="true" />
            ) : occasion === 'corporativo' ? (
              <Building2 size={14} aria-hidden="true" />
            ) : (
              <Sparkles size={14} aria-hidden="true" />
            )}
            <span>{profile.badge}</span>
          </div>

          <h1 className="text-4xl sm:text-6xl font-black font-syne tracking-tight text-white uppercase leading-none">
            {artist.name}{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#FFEEC8] via-amber-200 to-amber-400">
              en {provinceName}
            </span>
          </h1>

          <p className="text-lg sm:text-xl text-zinc-300 font-light leading-relaxed">
            {node.level3Subcategory.label} {profile.titlePreposition.toLowerCase()} {provinceName} con {heroCopy}
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-6 border-t border-white/10">
            <div className="bg-white/[0.02] border border-white/5 rounded-2xl p-4">
              <span className="text-xs font-mono text-zinc-500 uppercase block">Tarifa Base</span>
              <span className="text-2xl font-black font-syne text-[#FFEEC8]">Desde {quote.baseEur} €</span>
            </div>
            <div className="bg-white/[0.02] border border-white/5 rounded-2xl p-4">
              <span className="text-xs font-mono text-zinc-500 uppercase block">Desplazamiento</span>
              <span className="text-2xl font-black font-syne text-white">{quote.distanceKm} km</span>
            </div>
            <div className="bg-white/[0.02] border border-white/5 rounded-2xl p-4">
              <span className="text-xs font-mono text-zinc-500 uppercase block">pago directo transparente</span>
              <span className="text-2xl font-black font-syne text-emerald-400">80 / 10 / 10</span>
            </div>
            <div className="bg-white/[0.02] border border-white/5 rounded-2xl p-4">
              <span className="text-xs font-mono text-zinc-500 uppercase block">Acústica</span>
              <span className="text-2xl font-black font-syne text-white">sonido profesional calibrado</span>
            </div>
          </div>
        </header>


        {/* COTIZACIÓN DE DESPLAZAMIENTO DESDE MÉNTRIDA */}
        <section className="rounded-3xl bg-gradient-to-br from-amber-500/10 via-black to-[#09090d] border border-[#FFEEC8]/30 p-8 sm:p-12 space-y-8 shadow-2xl shadow-amber-500/10">
          <div className="space-y-2">
            <span className="text-xs font-mono text-[#FFEEC8] uppercase tracking-widest font-bold">
              // Motor Geodésico de Desplazamiento
            </span>
            <h2 className="text-3xl sm:text-4xl font-black font-syne text-white uppercase">
              Cotización oficial · {quote.origin.name}
            </h2>
            <p className="text-zinc-400 text-sm font-light">
              Cálculo determinista desde el Km 0 inmutable del Hub (Méntrida, Toledo) hacia {provinceName}.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/5 space-y-1">
              <div className="flex items-center gap-2 text-xs font-mono text-zinc-500 uppercase">
                <MapPin size={13} className="text-[#FFEEC8]" aria-hidden="true" /> Distancia geodésica
              </div>
              <p className="text-3xl font-black font-syne text-white">{quote.distanceKm} km</p>
              <p className="text-[11px] text-zinc-500">franquicia de {quote.franchiseKm} km incluidos · {quote.billableKm} km facturables a {quote.kmRateEur.toFixed(2).replace('.', ',')} €/km</p>
            </div>
            <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/5 space-y-1">
              <div className="flex items-center gap-2 text-xs font-mono text-zinc-500 uppercase">
                <Route size={13} className="text-[#FFEEC8]" aria-hidden="true" /> Logística + Hotel
              </div>
              <p className="text-3xl font-black font-syne text-white">{quote.logisticsEur.toFixed(2).replace('.', ',')} €</p>
              <p className="text-[11px] text-zinc-500">
                {quote.requiresHotel ? `suplemento hotelero ${quote.hotelEur} € aplicado` : `sin suplemento hotelero (${quote.hotelEur} €)`}
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/5 space-y-1">
              <div className="flex items-center gap-2 text-xs font-mono text-zinc-500 uppercase">
                <BadgeEuro size={13} className="text-[#FFEEC8]" aria-hidden="true" /> Total evento
              </div>
              <p className="text-3xl font-black font-syne text-[#FFEEC8]">{quote.totalEur.toFixed(2).replace('.', ',')} €</p>
              <p className="text-[11px] text-zinc-500">{quote.baseEur} € base + {quote.travelEur.toFixed(2).replace('.', ',')} € viaje + {quote.hotelEur.toFixed(2).replace('.', ',')} € hotel</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-zinc-400">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.03] border border-white/10">
              <ShieldCheck size={12} className="text-emerald-400" aria-hidden="true" />
              Bloqueo con {quote.depositEur} € · resto {quote.pendingEur.toFixed(2).replace('.', ',')} €
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.03] border border-white/10">
              <Hotel size={12} className="text-[#FFEEC8]" aria-hidden="true" />
              Split {quote.split80.toFixed(2).replace('.', ',')} € / {quote.splitEarOs10.toFixed(2).replace('.', ',')} € / {quote.splitVimume10.toFixed(2).replace('.', ',')} €
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.03] border border-white/10">
              {quote.acoustic.equipment}
            </span>
          </div>
        </section>


        {/* REPERTORIO + RESERVA */}
        <RepertoireBookingClient
          provinceName={provinceName}
          artistName={artist.name}
          depositEur={quote.depositEur}
          totalEstimadoEur={quote.totalEur}
          centralita={quote.centralita}
          centralitaClean={CENTRALITA_CLEAN}
          ocasion={occasion}
        />

        {/* FORMATOS CANÓNICOS */}
        <section className="space-y-4">
          <span className="text-xs font-mono text-[#FFEEC8] uppercase tracking-[0.3em] font-bold">
            // Formatos Canónicos de Contratación
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {formatos.map((format) => (
              <div key={format.id} className="p-5 rounded-2xl bg-white/[0.02] border border-white/5 space-y-2">
                <p className="text-xs font-mono text-zinc-500 uppercase">{format.members} músico{format.members === 1 ? '' : 's'}</p>
                <h3 className="text-base font-bold font-syne text-white">{format.name}</h3>
                <p className="text-2xl font-black font-syne text-[#FFEEC8]">{format.basePrice} €</p>
                <p className="text-[11px] text-zinc-500 leading-relaxed">{format.recommendedFor}</p>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-white/40 font-light">
            Precios canónicos del oficial (sin IVA). Fianza Stripe (reserva segura) de {quote.depositEur} € 100 % deducible y pago directo transparente
            {Math.round(SPLIT_SOBERANO.artista * 100)}/{Math.round(SPLIT_SOBERANO.earOs * 100)}/{Math.round(SPLIT_SOBERANO.vimume * 100)} en toda contratación.
          </p>
        </section>

        {/* CANONICAL */}
        <p className="text-[10px] font-mono text-zinc-600">
          URL canónica: <span className="text-zinc-500">{canonicalPath}</span>
        </p>
      </div>
    </main>
  );
}

