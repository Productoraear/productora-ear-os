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
import { OCCASION_PROFILES, resolveOccasion } from '@/lib/artists/artist-occasions';
import { RESERVA_BLOQUEO_PCT } from '@/lib/constants/ear-os-ssot';

interface Props {
  params: Promise<{ vertical: string; nivel3: string }>;
}

/**
 * Índice regional multi-ocasión de nivel 3 (acepta ambos órdenes):
 *  - /{vertical}/musica/huesca      -> provincia (lista los géneros disponibles)
 *  - /{vertical}/musica/mariachis   -> género (lista las provincias de cobertura)
 */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { vertical: rawVertical, nivel3 } = await params;
  const occasion = resolveOccasion(rawVertical);
  const seg = slugifyTaxonomySegment(nivel3);
  const prov = resolveProvinceLogisticsFromHub(seg);
  const isProv = prov.slug === seg;
  if (occasion && isProv) {
    return {
      title: `Música para ${OCCASION_PROFILES[occasion].label} en ${prov.name} · Directorio de Artistas | Productora EAR`,
      description: `Artistas para ${OCCASION_PROFILES[occasion].label.toLowerCase()} en ${prov.name} (${prov.distanceFromHubKm} km desde Hub Méntrida): mariachis, solistas, orquestas, cuartetos y DJs con bloqueo de fecha del ${Math.round(RESERVA_BLOQUEO_PCT * 100)} % de reserva.`,
    };
  }
  if (occasion) {
    const isGenre = (ARTIST_SUBCATEGORIES as readonly string[]).includes(seg);
    if (isGenre) {
      const label = ARTIST_SUBCATEGORY_LABELS[seg as ArtistCanonicalSubcategory];
      return {
        title: `${label} para ${OCCASION_PROFILES[occasion].label} en Toda España | Productora EAR`,
        description: `Contratación de ${label.toLowerCase()} para ${OCCASION_PROFILES[occasion].label.toLowerCase()} con cobertura en las 52 provincias desde el Hub Central Méntrida.`,
      };
    }
  }
  return { title: 'Directorio de Música | Productora EAR' };
}

const ALL_PROVINCES = [
  'huesca', 'madrid', 'toledo', 'bizkaia', 'zaragoza', 'valencia',
  'sevilla', 'malaga', 'barcelona', 'gipuzkoa', 'araba', 'la-rioja',
];

export default async function OccasionMusicaNivel3IndexPage({ params }: Props) {
  const { vertical: rawVertical, nivel3 } = await params;
  const occasion = resolveOccasion(rawVertical);
  const seg = slugifyTaxonomySegment(nivel3);
  const prov = resolveProvinceLogisticsFromHub(seg);
  const isProv = prov.slug === seg;
  const isGenre = (ARTIST_SUBCATEGORIES as readonly string[]).includes(seg);

  if (!occasion || (!isProv && !isGenre)) {
    notFound();
  }
  const profile = OCCASION_PROFILES[occasion];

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
          <span className="text-[#ecb613] font-bold" aria-current="page">{isProv ? prov.name : ARTIST_SUBCATEGORY_LABELS[seg as ArtistCanonicalSubcategory]}</span>
        </nav>

        <header className="space-y-3">
          <h1 className="text-3xl sm:text-5xl font-black font-syne tracking-tight text-white uppercase leading-none">
            {isProv ? `Música para ${profile.label} en ${prov.name}` : ARTIST_SUBCATEGORY_LABELS[seg as ArtistCanonicalSubcategory]}
          </h1>
          <p className="text-zinc-400 font-light">
            {isProv
              ? `Directorio de géneros artísticos con cobertura en ${prov.name} (${prov.distanceFromHubKm} km desde Hub Méntrida).`
              : 'Cobertura provincial del género seleccionado desde el Hub Central Méntrida (Km 0 inmutable).'}
          </p>
        </header>

        {isProv ? (
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {(ARTIST_SUBCATEGORIES as readonly string[]).map((genre) => (
              <Link
                key={genre}
                href={`/${occasion}/musica/${prov.slug}/${genre}/edwin-agudelo`}
                className="p-5 rounded-2xl bg-white/[0.02] border border-white/5 hover:border-[#ecb613]/30 transition-all"
              >
                <h2 className="text-lg font-bold font-syne text-white">{ARTIST_SUBCATEGORY_LABELS[genre as ArtistCanonicalSubcategory]}</h2>
                <p className="text-[11px] font-mono text-zinc-500 mt-1">Ver Edwin Agudelo en {prov.name}</p>
              </Link>
            ))}
          </section>
        ) : (
          <section className="flex flex-wrap gap-2">
            {ALL_PROVINCES.map((p) => {
              const pResolved = resolveProvinceLogisticsFromHub(p);
              return (
                <Link
                  key={p}
                  href={`/${occasion}/musica/${seg}/${pResolved.slug}/edwin-agudelo`}
                  className="px-3.5 py-2 rounded-xl bg-white/[0.03] hover:bg-[#ecb613]/10 border border-white/10 hover:border-[#ecb613]/30 text-xs font-mono text-zinc-400 hover:text-[#ecb613] transition-all"
                >
                  {pResolved.name} · {pResolved.distanceFromHubKm} km
                </Link>
              );
            })}
          </section>
        )}
      </div>
    </main>
  );
}
