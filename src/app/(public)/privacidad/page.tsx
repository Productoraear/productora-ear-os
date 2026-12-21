import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import type { Metadata } from 'next';
export const metadata = {
  ...buildCanonicalMetadata({
    path: "/privacidad",
    title: "Política de Privacidad RGPD en España | Productora EAR",
    description: "Política de Privacidad RGPD en Productora EAR: información clara sobre protección de datos, verificación operativa, reseñas reales y condiciones en España.",
  }),
  title: "Política de Privacidad RGPD en España | Productora EAR",
  description: "Política de Privacidad RGPD en Productora EAR: información clara sobre protección de datos, verificación operativa, reseñas reales y condiciones en España.",
  alternates: {
    canonical: "https://www.productoraear.com/privacidad",
  },
}

export default function PrivacidadPage() {
  return (
    <main
      style={{
        minHeight: '100vh',
        backgroundColor: '#080807',
        color: '#e5e5e5',
        padding: '48px 24px',
        fontFamily: 'system-ui, sans-serif',
      }}
    >
      <section style={{ maxWidth: 720, margin: '0 auto' }}>
        <h1 style={{ fontSize: 32, marginBottom: 16 }}>Política de Privacidad</h1>
        <p style={{ lineHeight: 1.6, marginBottom: 16 }}>
          En Productora EAR, nos comprometemos a proteger la información personal que compartes con nosotros.
        </p>
        <p style={{ lineHeight: 1.6, marginBottom: 16 }}>
          Esta página describe de forma general cómo recopilamos, usamos y protegemos tus datos en EAR OS v2.
        </p>
        <p style={{ lineHeight: 1.6 }}>
          Última actualización: 2026.
        </p>
      </section>
    </main>
  )
}