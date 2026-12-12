import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import {
  ARTIST_SUBCATEGORIES,
  ARTIST_SUBCATEGORY_LABELS,
  slugifyTaxonomySegment,
  resolveProvinceLogisticsFromHub,
  type ArtistCanonicalSubcategory,
} from '@/lib/taxonomy/universal-taxonomy-router';
import { calculateDispatchQuote } from '@/lib/logistics/dispatch-calculator';
import { OCCASION_PROFILES, resolveOccasion } from '@/lib/artists/artist-occasions';

interface Props {
  params: Promise<{ vertical: string; nivel3: string; nivel4: string }>;
}

/**
 * Índice regional multi-ocasión de nivel 4 (acepta ambos órdenes de segmento):
 *  - /{vertical}/musica/huesca/mariachis     (provincia/genero — orden Directiva)
 *  - /{vertical}/musica/mariachis/huesca     (genero/provincia — orden taxonómico)
 */
function resolveLevels(nivel3: string, nivel4: string): { province: string; genre: ArtistCanonicalSubcategory } | null {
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

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { vertical: rawVertical, nivel3, nivel4 } = await params;
  const occasion = resolveOccasion(rawVertical);
  const levels = resolveLevels(nivel3, nivel4);
  if (!occasion || !levels) {
    return { title: 'Directorio de Música | Productora EAR' };
  }
  const prov = resolveProvinceLogisticsFromHub(levels.province);
  const label = ARTIST_SUBCATEGORY_LABELS[levels.genre];
  const quote = calculateDispatchQuote({ destination: levels.province });
  return {
    title: `${label} para ${OCCASION_PROFILES[occasion].label} en ${prov.name} · Desde ${quote.baseEur} € + Logística | Productora EAR`,
    description: `${label} en ${prov.name} (${quote.distanceKm} km desde Hub Méntrida): cotización oficial ${quote.totalEur.toFixed(2).replace('.', ',')} €, fianza deducible de ${quote.depositEur} € y pago directo transparente.`,
  };
}

export default async function OccasionMusicaNivel4IndexPage({ params }: Props) {
  const { vertical: rawVertical, nivel3, nivel4 } = await params;
  const occasion = resolveOccasion(rawVertical);
  const levels = resolveLevels(nivel3, nivel4);
  if (!occasion || !levels) {
    notFound();
  }
  const profile = OCCASION_PROFILES[occasion];
  const prov = resolveProvinceLogisticsFromHub(levels.province);
  const label = ARTIST_SUBCATEGORY_LABELS[levels.genre];
  const quote = calculateDispatchQuote({ destination: levels.province });

  return (
    <main className="min-h-screen bg-[#050505] text-white selection:bg-[#ecb613] selection:text-black font-sans pt-28 pb-36 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-10">
        <nav aria-label="Miga de pan" className="flex items-center flex-wrap gap-2 text-xs font-mono text-zinc-500">
          <Link href="/" className="hover:text-[#ecb613] transition-colors">Inicio</Link>
          <span aria-hidden>/</span>
          <Link href={`/${occasion}`} className="hover:text-[#ecb613] transition-colors">{profile.label}</Link>
          <span aria-hidden>/</span>
          <Link href={`/${occasion}/musica`} className="hover:text-[#ecb613] transition-colors">Música</Link>
          <span aria-hidden>/</span>
          <span className="text-[#ecb613] font-bold" aria-current="page">{label} en {prov.name}</span>
        </nav>

        <header className="space-y-3">
          <h1 className="text-3xl sm:text-5xl font-black font-syne tracking-tight text-white uppercase leading-none">
            {label} en{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#ecb613] via-amber-200 to-amber-400">
              {prov.name}
            </span>
          </h1>
          <p className="text-zinc-400 font-light">
            {quote.distanceKm} km desde Hub Méntrida · cotización desde {quote.totalEur.toFixed(2).replace('.', ',')} €
            (base {quote.baseEur} € + logística {quote.logisticsEur.toFixed(2).replace('.', ',')} €) ·
            fianza {quote.depositEur} € · contratación directa transparente.
          </p>
        </header>

        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <Link
            href={`/${occasion}/musica/${levels.genre}/${levels.province}/edwin-agudelo`}
            className="p-6 rounded-2xl bg-white/[0.02] border border-white/5 hover:border-[#ecb613]/30 transition-all"
          >
            <h2 className="text-xl font-bold font-syne text-white">Edwin Agudelo</h2>
            <p className="text-[11px] font-mono text-zinc-500 mt-1">
              Paciente Cero e78903 · {label} · {prov.name}
            </p>
            <p className="text-2xl font-black font-syne text-[#ecb613] mt-3">Desde {quote.baseEur} €</p>
            <p className="text-[11px] text-zinc-500 mt-1">Ver perfil con repertorio de 35 temas y reserva Stripe →</p>
          </Link>
        </section>
      </div>
    </main>
  );
}
