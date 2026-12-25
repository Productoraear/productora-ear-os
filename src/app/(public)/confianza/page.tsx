import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  readEvidenceLedger,
  type EvidenceClaim,
  type EvidenceState,
} from '@/lib/evidence/evidence-ledger';
import { sanitizeFreeTextContact } from '@/lib/security/contact-gate-sanitizer';

export const dynamic = 'force-static';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: '/confianza',
    title: 'Confianza y Verificación en España | Productora EAR',
    description:
      'Confianza y Verificación en Productora EAR: contrato cerrado, factura oficial, puntualidad, seguro y pago seguro con señal deducible en España.',
  }),
  title: 'Confianza y Verificación en España | Productora EAR',
  description:
    'Confianza y Verificación en Productora EAR: contrato cerrado, factura oficial, puntualidad, seguro y pago seguro con señal deducible en España.',
  alternates: {
    canonical: 'https://www.productoraear.com/confianza',
  },
};

const ledger = readEvidenceLedger();

interface StateStyle {
  label: string;
  badge: string;
  dot: string;
}

const STATE_STYLES: Record<EvidenceState, StateStyle> = {
  FACHADA: {
    label: 'Fachada',
    badge: 'border-[#E5412D]/50 bg-[#E5412D]/12 text-[#ff8d99]',
    dot: 'bg-[#E5412D]',
  },
  SOSPECHOSO: {
    label: 'Sospechoso',
    badge: 'border-[#FFEEC8]/50 bg-[#FFEEC8]/12 text-[#FFEEC8]',
    dot: 'bg-[#FFEEC8]',
  },
  SIN_EVIDENCIA: {
    label: 'Sin evidencia',
    badge: 'border-[#2B2A26] bg-white/5 text-[#BDBAB3]',
    dot: 'bg-[#BDBAB3]',
  },
  VERIFICADO: {
    label: 'Verificado',
    badge: 'border-[#2B2A26] bg-white/[0.07] text-[#FFFBF2]',
    dot: 'bg-[#FFFBF2]',
  },
};

const CLIENT_GUARANTEES = [
  {
    title: 'Contrato y precio cerrado por escrito',
    detail:
      'Recibes el desglose oficial antes de reservar (actuación, desplazamiento y equipo técnico), sin suplementos imprevistos el día del evento.',
  },
  {
    title: 'Factura oficial y cobertura legal',
    detail:
      'Emitimos factura fiscal para particulares, empresas y expedientes de contratación pública con soporte administrativo completo.',
  },
  {
    title: 'Puntualidad y respaldo ante imprevistos',
    detail:
      'Confirmamos accesos, montaje y prueba de sonido con antelación, respaldados por protocolo de sustitución equivalente sin sobrecoste.',
  },
  {
    title: 'Seguro y sonido profesional calibrado',
    detail:
      'Trabajamos con seguro de responsabilidad civil y equipos calibrados para respetar al recinto, a los invitados y al entorno.',
  },
  {
    title: 'Pago seguro con señal 100 % deducible',
    detail:
      'La fecha se bloquea mediante pasarela cifrada Stripe y la señal abonada se descuenta íntegramente de la liquidación final.',
  },
] as const;

function shortDate(value: string | null): string {
  if (value === null) return '—';
  return value.replace('T', ' ').replace('Z', ' UTC');
}

function formatBytes(value: number | null): string {
  if (value === null) return '—';
  return `${value.toLocaleString('es-ES')} B`;
}

function sanitizePublicClaimText(value: string): string {
  return sanitizeFreeTextContact(
    value
      .replace(/Hub\s+M[eé]ntrida/gi, 'Base operativa central')
      .replace(/Split\s+80\/10\/10/gi, 'reparto directo transparente')
      .replace(/Otzarreta|Ezkertza(\s+Berria)?/gi, 'recinto asociado')
      .replace(/SHA-?256/gi, 'huella verificada')
      .replace(/S-?Class/gi, 'estándar profesional')
      .replace(/W\/pax/gi, 'potencia por invitado')
      .replace(/PENDING_ACK/gi, 'pendiente de confirmación')
      .replace(/Contrataci[oó]n\s+Menor/gi, 'contratación verificada')
      .replace(/Art\.?\s*118(\s+LCSP)?/gi, 'normativa vigente')
      .replace(/LCSP/gi, 'normativa vigente')
      .replace(/ssot/gi, 'tarifa oficial'),
  );
}

function ClaimRow({ claim }: { claim: EvidenceClaim }) {
  const style = STATE_STYLES[claim.state];
  return (
    <tr className="border-t border-white/5 align-top">
      <td className="py-3 pr-4">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] ${style.badge}`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} aria-hidden="true" />
          {style.label}
        </span>
      </td>
      <td className="py-3 pr-4 text-[13px] leading-relaxed text-[#f5f5f7]">
        {claim.promise ? sanitizePublicClaimText(claim.promise).slice(0, 140) : 'Verificación registrada'}
      </td>
      <td className="py-3 whitespace-nowrap font-mono text-[11px] text-[#a1a1aa]">
        {shortDate(claim.ts)}
      </td>
    </tr>
  );
}

export default function ConfianzaPage() {
  const totalActive = ledger.activeClaims.length;
  const recentClaims = ledger.activeClaims.slice(0, 8);

  return (
    <main className="w-full overflow-x-hidden min-h-screen bg-[#080807] text-[#FFFBF2] px-6 py-12">
      <section className="mx-auto w-full max-w-5xl space-y-8">
        <header className="space-y-3">
          <p className="text-xs uppercase tracking-[0.26em] text-[#FFEEC8]">
            Productora EAR · Garantías verificables
          </p>
          <h1 className="m-0 text-[clamp(2rem,4.5vw,3.25rem)] leading-[1.08] tracking-[-0.03em] font-semibold">
            Qué garantizamos antes de reservar tu evento
          </h1>
          <p className="m-0 text-[#C9C4B8] text-base leading-relaxed max-w-2xl">
            Cinco compromisos claros por escrito para que contrates música en directo y producción
            con tranquilidad total, sin letra pequeña ni intermediarios opacos.
          </p>
        </header>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {CLIENT_GUARANTEES.map((item) => (
            <article
              key={item.title}
              className="rounded-2xl border border-white/10 bg-[#11110F] p-5 space-y-2"
            >
              <h2 className="m-0 text-base font-semibold text-[#FFFBF2]">{item.title}</h2>
              <p className="m-0 text-sm leading-relaxed text-[#C9C4B8]">{item.detail}</p>
            </article>
          ))}
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#11110F] p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="m-0 text-sm font-semibold text-[#FFFBF2]">
              Auditoría técnica activa: {ledger.counts.VERIFICADO} verificaciones · {ledger.counts.FACHADA} incidencias abiertas
            </p>
            <p className="m-0 text-xs text-[#A6A299]">
              Registro público actualizado el {shortDate(ledger.ledgerUpdatedAt)}.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/presupuesto"
              className="inline-flex items-center justify-center rounded-xl bg-[#FFEEC8] text-[#080807] px-5 py-2.5 text-sm font-semibold transition-colors hover:bg-[#FFFBF2]"
            >
              Calcular presupuesto
            </Link>
            <Link
              href="/reservar/solista"
              className="inline-flex items-center justify-center rounded-xl border border-white/20 px-5 py-2.5 text-sm font-semibold text-[#FFFBF2] transition-colors hover:border-[#FFEEC8]"
            >
              Reservar fecha
            </Link>
          </div>
        </div>

        <details className="rounded-2xl border border-white/10 bg-[#09090d]/80 p-6">
          <summary className="cursor-pointer text-sm font-semibold text-[#FFEEC8] select-none">
            Ver registro técnico de verificaciones ({totalActive} fila(s) vigente(s))
          </summary>

          <div className="mt-5 space-y-5">
            <dl className="m-0 grid gap-4 sm:grid-cols-3 text-xs">
              <div>
                <dt className="uppercase tracking-[0.16em] text-[#71717a]">Modo</dt>
                <dd className="m-0 mt-1 font-mono text-[#d4d4d8]">
                  Modo {ledger.mode} · probed={String(ledger.probed)} · source={ledger.source}
                </dd>
              </div>
              <div>
                <dt className="uppercase tracking-[0.16em] text-[#71717a]">Estados</dt>
                <dd className="m-0 mt-1 font-mono text-[#d4d4d8]">
                  VERIFICADO={ledger.counts.VERIFICADO} · FACHADA={ledger.counts.FACHADA}
                </dd>
              </div>
              <div>
                <dt className="uppercase tracking-[0.16em] text-[#71717a]">Tamaño registro</dt>
                <dd className="m-0 mt-1 font-mono text-[#d4d4d8]">{formatBytes(ledger.ledgerBytes)}</dd>
              </div>
            </dl>

            {recentClaims.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] border-collapse text-left">
                  <caption className="sr-only">
                    Muestra reciente del registro público de verificaciones de Productora EAR
                  </caption>
                  <thead>
                    <tr className="text-[10px] uppercase tracking-[0.18em] text-[#71717a]">
                      <th scope="col" className="pb-2 pr-4 font-medium">Estado</th>
                      <th scope="col" className="pb-2 pr-4 font-medium">Verificación</th>
                      <th scope="col" className="pb-2 font-medium">Fecha</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentClaims.map((claim) => (
                      <ClaimRow key={claim.id} claim={claim} />
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <p className="m-0 text-xs text-[#A6A299]">
              Se muestran las {recentClaims.length} comprobaciones más recientes de {totalActive} fila(s) vigente(s) auditadas en build.
            </p>
          </div>
        </details>
      </section>
    </main>
  );
}
