import Link from 'next/link';
import { PROVINCIAS_52_GRAPH } from '@/lib/constants/seo-data-hydrated';
import { TARIFA_BASE_SOLISTA_EUR, DEPOSITO_STRIPE_EUR } from '@/lib/constants/ear-os-ssot';

const SERVICIOS: Record<string, { label: string; blurb: string }> = {
  dj: { label: 'DJ para bodas', blurb: 'Ceremonia, cóctel y fiesta con pista cuidada y sonido profesional.' },
  mariachi: { label: 'Mariachi', blurb: 'Serenata, entrada de novios y repertorio en directo.' },
  sonido: { label: 'Sonido e iluminación', blurb: 'Equipo calibrado para el aforo y la finca.' },
  fincas: { label: 'Fincas y espacios', blurb: 'Espacios para ceremonia y banquete con aforo verificado.' },
  catering: { label: 'Catering y showcooking', blurb: 'Brasas, paellas en directo y menús cerrados.' },
};

function fmt(n: number): string {
  return new Intl.NumberFormat('es-ES').format(n);
}

export default function BodasProvinciaLanding({ provincia, servicio }: { provincia: string; servicio?: string }) {
  const prov = PROVINCIAS_52_GRAPH[provincia];
  if (!prov) return null;
  const svc = servicio ? SERVICIOS[servicio] : undefined;
  const svcLabel = svc?.label ?? (servicio ? servicio.replace(/-/g, ' ') : null);
  const h1 = svcLabel ? `${svcLabel} para bodas en ${prov.name}` : `Bodas en ${prov.name}`;
  const faqs = [
    {
      q: `¿Cuánto cuesta el desplazamiento a ${prov.name}?`,
      a: `Desde Méntrida hay unos ${fmt(prov.distanceFromHubKm)} km hasta ${prov.capital}; el desplazamiento base orientativo es de ${fmt(prov.deliveryCostBase)} €.`,
    },
    {
      q: `¿Cómo reservo la fecha de mi boda en ${prov.name}?`,
      a: `Con un depósito de ${fmt(DEPOSITO_STRIPE_EUR)} € bloqueas la fecha y recibes el presupuesto cerrado.`,
    },
  ];
  return (
    <section className="mx-auto w-full max-w-5xl px-4 py-16 sm:px-6">
      <h1 className="text-3xl font-semibold text-white sm:text-5xl">{h1}</h1>
      <p className="mt-4 max-w-2xl text-white/70">
        Música en directo, sonido y proveedores para tu boda en {prov.name} ({prov.community}). Presupuesto cerrado y
        reserva online. Solista desde {fmt(TARIFA_BASE_SOLISTA_EUR)} €.
      </p>
      <section className="mt-10 grid gap-4 sm:grid-cols-2">
        {Object.entries(SERVICIOS).map(([k, v]) => (
          <Link
            key={k}
            href={`/bodas/${provincia}/${k}`}
            className="rounded-none border border-white/10 p-5 hover:border-white/30"
          >
            <h2 className="text-lg font-semibold text-white">{v.label} en {prov.name}</h2>
            <p className="mt-2 text-sm text-white/60">{v.blurb}</p>
          </Link>
        ))}
      </section>
      <section className="mt-10">
        <h2 className="text-xl font-semibold text-white">Precios orientativos en {prov.name}</h2>
        <ul className="mt-3 list-disc pl-5 text-white/70">
          <li>Solista: desde {fmt(TARIFA_BASE_SOLISTA_EUR)} €</li>
          <li>Desplazamiento base a {prov.capital}: {fmt(prov.deliveryCostBase)} €</li>
          <li>Depósito de reserva: {fmt(DEPOSITO_STRIPE_EUR)} €</li>
        </ul>
      </section>
      <section className="mt-10">
        <h2 className="text-xl font-semibold text-white">Preguntas frecuentes</h2>
        {faqs.map((f) => (
          <div key={f.q} className="mt-4">
            <h3 className="font-medium text-white">{f.q}</h3>
            <p className="text-white/70">{f.a}</p>
          </div>
        ))}
      </section>
      <div className="mt-12 flex flex-wrap gap-3">
        <Link href="/presupuesto" className="rounded-[2px] bg-white px-6 py-3 text-sm font-semibold text-black">
          Pedir presupuesto
        </Link>
        <Link href="/proveedores" className="rounded-[2px] border border-white/20 px-6 py-3 text-sm text-white">
          Ver proveedores
        </Link>
      </div>
    </section>
  );
}