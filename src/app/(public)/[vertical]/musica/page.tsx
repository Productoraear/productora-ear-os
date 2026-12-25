import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import {
  ARTIST_SUBCATEGORIES,
  ARTIST_SUBCATEGORY_LABELS,
  resolveProvinceLogisticsFromHub,
} from '@/lib/taxonomy/universal-taxonomy-router';
import { DISPATCH_RULES } from '@/lib/logistics/dispatch-calculator';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';
import { OCCASION_PROFILES, resolveOccasion } from '@/lib/artists/artist-occasions';

interface Props {
  params: Promise<{ vertical: string }>;
}

/**
 * Índice multi-ocasión del directorio musical (`/[vertical]/musica`).
 * Misma plantilla para bodas, ayuntamientos, aniversarios, cumpleaños y
 * residencias VIMUME (Directiva CEO §1).
 */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { vertical: rawVertical } = await params;
  const occasion = resolveOccasion(rawVertical);
  if (!occasion) {
    return { title: 'Música en Directo | Productora EAR' };
  }
  const profile = OCCASION_PROFILES[occasion];
  return {
    title: `Música en Directo para ${profile.label} | Directorio Global de Artistas · Productora EAR`,
    description:
      `Directorio global de artistas para ${profile.label.toLowerCase()}: mariachis, solistas, orquestas, cuartetos de cuerda y DJs ` +
      `con despacho geodésico desde el Hub Central Méntrida (${DISPATCH_RULES.franchiseKm} km incluidos, ` +
      `${DISPATCH_RULES.kmRateEur.toFixed(2).replace('.', ',')} €/km) y bloqueo de fecha con el ${Math.round(DISPATCH_RULES.bloqueoPct * 100)} % de reserva.`,
    alternates: { canonical: `https://productoraear.com/${occasion}/musica` },
  };
}

const TOP_PROVINCES = ['huesca', 'madrid', 'toledo', 'bizkaia', 'zaragoza', 'valencia'];

export default async function OccasionMusicaIndexPage({ params }: Props) {
  const { vertical: rawVertical } = await params;
  const occasion = resolveOccasion(rawVertical);
  if (!occasion) {
    notFound();
  }
  const profile = OCCASION_PROFILES[occasion];

  return (
    <main className="min-h-screen bg-[#050505] text-white selection:bg-[#FFEEC8] selection:text-black font-sans pt-28 pb-36 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-14">
        <nav aria-label="Miga de pan" className="flex items-center flex-wrap gap-2 text-xs font-mono text-zinc-500">
          <Link href="/" className="hover:text-[#FFEEC8] transition-colors">Inicio</Link>
          <span aria-hidden>/</span>
          <span className="text-[#FFEEC8] font-bold" aria-current="page">{profile.label}</span>
          <span aria-hidden>/</span>
          <span className="text-zinc-300 font-bold">Música</span>
        </nav>

        <header className="space-y-4 max-w-4xl">
          <h1 className="text-4xl sm:text-5xl font-black font-syne tracking-tight text-white uppercase leading-none">
            Música en Directo para{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#FFEEC8] via-amber-200 to-amber-400">
              {profile.label}
            </span>
          </h1>
          <p className="text-lg text-zinc-300 font-light leading-relaxed">
            Directorio global de artistas con matriz de 5 dimensiones (ocasión / categoría / geografía /
            género / artista). Despacho geodésico desde el Hub Central Méntrida y bloqueo de fecha con
            el {Math.round(DISPATCH_RULES.bloqueoPct * 100)} % de reserva (Centralita {CENTRALITA_EAR_OS}).
          </p>
        </header>

        <section className="space-y-4">
          <span className="text-xs font-mono text-[#FFEEC8] uppercase tracking-[0.3em] font-bold">
            // Géneros Artísticos
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {(ARTIST_SUBCATEGORIES as readonly string[]).map((genre) => (
              <Link
                key={genre}
                href={`/${occasion}/musica/${genre}/madrid`}
                className="p-5 rounded-2xl bg-white/[0.02] border border-white/5 hover:border-[#FFEEC8]/30 transition-all"
              >
                <h2 className="text-lg font-bold font-syne text-white">{ARTIST_SUBCATEGORY_LABELS[genre as keyof typeof ARTIST_SUBCATEGORY_LABELS]}</h2>
                <p className="text-[11px] font-mono text-zinc-500 mt-1">/{occasion}/musica/{genre}/&lt;provincia&gt;</p>
              </Link>
            ))}
          </div>
        </section>

        <section className="space-y-4">
          <span className="text-xs font-mono text-[#FFEEC8] uppercase tracking-[0.3em] font-bold">
            // Cobertura Provincial (52 provincias)
          </span>
          <div className="flex flex-wrap gap-2">
            {TOP_PROVINCES.map((prov) => {
              const resolved = resolveProvinceLogisticsFromHub(prov);
              return (
                <Link
                  key={prov}
                  href={`/${occasion}/musica/${prov}/mariachis`}
                  className="px-3.5 py-2 rounded-xl bg-white/[0.03] hover:bg-[#FFEEC8]/10 border border-white/10 hover:border-[#FFEEC8]/30 text-xs font-mono text-zinc-400 hover:text-[#FFEEC8] transition-all"
                >
                  {resolved.name} · {resolved.distanceFromHubKm} km
                </Link>
              );
            })}
          </div>
          <p className="text-[11px] text-white/40 font-light">
            Regla tarifaria oficial: {DISPATCH_RULES.franchiseKm} km incluidos desde Méntrida ·
            {DISPATCH_RULES.kmRateEur.toFixed(2).replace('.', ',')} €/km adicionales · hotel
            +{DISPATCH_RULES.hotelEur} € si &gt; {DISPATCH_RULES.hotelThresholdKm} km o fin
            &gt;= {String(DISPATCH_RULES.hotelEndHour).padStart(2, '0')}:00.
          </p>
        </section>
      </div>
    </main>
  );
}
