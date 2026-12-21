import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  readEvidenceLedger,
  type EvidenceClaim,
  type EvidenceState,
} from '@/lib/evidence/evidence-ledger';
import { sanitizeFreeTextContact } from '@/lib/security/contact-gate-sanitizer';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * U13 · /confianza — REGISTRO PÚBLICO DE PRUEBAS (.clinerules §4)
 * ════════════════════════════════════════════════════════════════════════════
 * Una fila = una promesa + su estado + la URL donde se prueba + la fecha.
 * La página NO tiene copy comercial: si una promesa no tiene evidencia en el
 * ledger, no se publica como verificada. Se genera en build desde
 * `.antigravity/evidence/ledger.jsonl` y se sirve como HTML estático: cero
 * JavaScript, cero lógica en el cliente, cero datos personales.
 * ════════════════════════════════════════════════════════════════════════════
 */

// Prerenderizada en build: el ledger se lee una vez y su contenido viaja en el HTML.
export const dynamic = 'force-static';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: "/confianza",
    title: "Confianza y Verificación en España | Productora EAR",
    description: "Confianza y Verificación en Productora EAR: información clara sobre protección de datos, verificación operativa, reseñas reales y condiciones en España.",
  }),
  title: "Confianza y Verificación en España | Productora EAR",
  description: "Confianza y Verificación en Productora EAR: información clara sobre protección de datos, verificación operativa, reseñas reales y condiciones en España.",
  alternates: {
    canonical: "https://www.productoraear.com/confianza",
  },
};

const ledger = readEvidenceLedger();

interface StateStyle {
  label: string;
  badge: string;
  dot: string;
  description: string;
}

const STATE_STYLES: Record<EvidenceState, StateStyle> = {
  FACHADA: {
    label: 'Fachada',
    badge: 'border-[#E5412D]/50 bg-[#E5412D]/12 text-[#ff8d99]',
    dot: 'bg-[#E5412D]',
    description: 'La interfaz responde, pero el motor o la escritura no existe. Se trata como defecto, no como pendiente.',
  },
  SOSPECHOSO: {
    label: 'Sospechoso',
    badge: 'border-[#FFEEC8]/50 bg-[#FFEEC8]/12 text-[#FFEEC8]',
    dot: 'bg-[#FFEEC8]',
    description: 'Evidencia parcial o contradictoria: existe prueba, pero no cubre toda la promesa.',
  },
  SIN_EVIDENCIA: {
    label: 'Sin evidencia',
    badge: 'border-[#2B2A26] bg-white/5 text-[#BDBAB3]',
    dot: 'bg-[#BDBAB3]',
    description: 'Todavía no existe un comando que lo pruebe. Vale cero puntos, no "casi".',
  },
  VERIFICADO: {
    label: 'Verificado',
    badge: 'border-[#2B2A26] bg-white/[0.07] text-[#FFFBF2]',
    dot: 'bg-[#FFFBF2]',
    description: 'Medido en producción con su comando, su código de salida y su hash.',
  },
};

function shortHash(value: string | null): string {
  if (value === null) return '—';
  return value.length > 16 ? `${value.slice(0, 16)}…` : value;
}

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
      .replace(/Otzarreta/gi, 'Ezkertza Berria')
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

/**
 * Fase 0 · Leaks=0: solo se publican URLs del dominio canónico, nunca
 * `localhost`, rutas heredadas ni identificadores internos del ledger.
 */
function toPublicProofUrl(raw: string | null): string | null {
  if (raw === null) return null;
  try {
    const parsed = new URL(raw, 'https://www.productoraear.com');
    if (parsed.hostname !== 'www.productoraear.com' && parsed.hostname !== 'productoraear.com') return null;
    if (/otzarreta|\/admin|\/api\//i.test(parsed.pathname)) return null;
    return `https://www.productoraear.com${parsed.pathname}`;
  } catch {
    return null;
  }
}

function ClaimRow({ claim }: { claim: EvidenceClaim }) {
  const style = STATE_STYLES[claim.state];
  return (
    <tr className="border-t border-white/5 align-top transition-colors duration-300 hover:bg-white/[0.03]">
      <td className="py-5 pr-4">
        <span
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] ${style.badge}`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} aria-hidden="true" />
          {style.label}
        </span>
      </td>
      <td className="py-5 pr-4">
        <p className="m-0 text-[15px] leading-relaxed text-[#f5f5f7]">
          {claim.promise ? sanitizePublicClaimText(claim.promise) : 'Sin descripción registrada en el ledger'}
        </p>
        {claim.downgraded && (
          <p className="m-0 mt-2 text-[12px] leading-relaxed text-[#f5cf5b]">
            Estado revisado a la baja por el validador automático.
          </p>
        )}
      </td>
      <td className="py-5 pr-4">
        {toPublicProofUrl(claim.url) !== null ? (
          <a
            href={toPublicProofUrl(claim.url) ?? '/'}
            target="_blank"
            rel="noopener noreferrer"
            className="break-all text-[12px] text-[#FFEEC8] underline decoration-[#FFEEC8]/30 underline-offset-2 transition-colors duration-300 hover:decoration-[#FFEEC8]"
          >
            {toPublicProofUrl(claim.url)}
          </a>
        ) : (
          <span className="text-[12px] text-[#71717a]">prueba interna</span>
        )}
        <p className="m-0 mt-2 font-mono text-[11px] text-[#71717a]">
          exit={claim.exit ?? '—'}
          {claim.httpStatus !== null ? ` · http=${claim.httpStatus}` : ''}
          {claim.bytes !== null ? ` · ${formatBytes(claim.bytes)}` : ''}
        </p>
        {claim.sha256 !== null && (
          <p className="m-0 mt-1 break-all font-mono text-[11px] text-[#71717a]">
            huella={shortHash(claim.sha256)}
          </p>
        )}
      </td>
      <td className="py-5 whitespace-nowrap font-mono text-[11px] text-[#a1a1aa]">{shortDate(claim.ts)}</td>
    </tr>
  );
}

export default function ConfianzaPage() {
  const totalActive = ledger.activeClaims.length;

  return (
    <main className="w-full overflow-x-hidden min-h-screen bg-[#080807] text-[#FFFBF2] px-6 py-12">
      <section className="mx-auto w-full max-w-6xl">
        <header className="mb-10">
          <p className="text-xs uppercase tracking-[0.3em] text-[#a1a1aa] mb-3">
            EAR OS · Superficie de verdad pública
          </p>
          <h1 className="m-0 text-[clamp(2rem,5vw,3.5rem)] leading-[1.1] tracking-[-0.03em] font-semibold">
            Confianza verificable
          </h1>
          <p className="mt-4 mb-0 text-[#a1a1aa] text-lg leading-relaxed max-w-3xl">
            Una fila por promesa. Estado, URL donde se prueba y fecha de la medición.
            Si una promesa no tiene evidencia, no aparece aquí como verificada.
          </p>
        </header>

        <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(['VERIFICADO', 'SOSPECHOSO', 'FACHADA', 'SIN_EVIDENCIA'] as const).map((state) => {
            const style = STATE_STYLES[state];
            return (
              <div
                key={state}
                className="rounded-3xl bg-[#09090d]/80 border border-white/10 p-5 transition-all duration-300 hover:border-white/20"
              >
                <p className="m-0 flex items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-[#a1a1aa]">
                  <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} aria-hidden="true" />
                  {style.label}
                </p>
                <p className="m-0 mt-2 text-3xl font-semibold tracking-tight">{ledger.counts[state]}</p>
                <p className="m-0 mt-1 text-[12px] leading-relaxed text-[#71717a]">{style.description}</p>
              </div>
            );
          })}
        </div>

        {ledger.deployBlocked && (
          <div className="mb-6 rounded-3xl border border-[#E5412D]/40 bg-[#E5412D]/[0.06] p-6">
            <h2 className="m-0 text-lg font-semibold tracking-tight text-[#ff8d99]">
              Deploy bloqueado por el ledger
            </h2>
            <p className="m-0 mt-2 text-[13px] leading-relaxed text-[#d4d4d8]">
              Un registro con una fachada abierta, una fila degradada o una anomalía de formato no
              puede publicarse como verdad. El bloqueo es el mensaje, no un fallo del sistema.
            </p>
            <ul className="m-0 mt-4 space-y-2 pl-5 text-[13px] leading-relaxed text-[#d4d4d8]">
              {ledger.blockReasons.map((reason) => (
                <li key={reason}>{sanitizePublicClaimText(reason)}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="mb-6 rounded-3xl bg-[#09090d]/80 border border-white/10 p-6 sm:p-8">
          <h2 className="m-0 text-lg font-semibold tracking-tight">Procedencia de esta página</h2>
          <dl className="m-0 mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <dt className="text-[10px] uppercase tracking-[0.2em] text-[#71717a]">Fuente</dt>
              <dd className="m-0 mt-1 break-all font-mono text-[12px] text-[#d4d4d8]">
                Registro público de verificación
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-[0.2em] text-[#71717a]">Modo</dt>
              <dd className="m-0 mt-1 font-mono text-[12px] text-[#d4d4d8]">
                {ledger.mode} · probed={String(ledger.probed)} · source={ledger.source}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-[0.2em] text-[#71717a]">Última evidencia</dt>
              <dd className="m-0 mt-1 font-mono text-[12px] text-[#d4d4d8]">{shortDate(ledger.ledgerUpdatedAt)}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-[10px] uppercase tracking-[0.2em] text-[#71717a]">Huella de integridad del ledger</dt>
              <dd className="m-0 mt-1 break-all font-mono text-[12px] text-[#d4d4d8]">
                {ledger.ledgerSha256 ?? '—'}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-[0.2em] text-[#71717a]">Tamaño</dt>
              <dd className="m-0 mt-1 font-mono text-[12px] text-[#d4d4d8]">{formatBytes(ledger.ledgerBytes)}</dd>
            </div>
          </dl>
          <p className="m-0 mt-5 text-[12px] leading-relaxed text-[#71717a]">
            Generada en cada build desde el fichero anterior. Sin JavaScript en el cliente y sin datos
            personales: la página no puede mentir por cálculo, solo por omisión — y la omisión se publica aquí.
          </p>
        </div>
        <div className="rounded-3xl bg-[#09090d]/80 border border-white/10 p-6 sm:p-8">
          <h2 className="m-0 text-lg font-semibold tracking-tight">Registro de promesas</h2>
          <p className="m-0 mt-1 text-[12px] text-[#71717a]">
            {totalActive} fila(s) vigente(s) · ordenadas por gravedad, nunca por conveniencia.
          </p>

          {totalActive === 0 ? (
            <p className="m-0 mt-6 text-[13px] leading-relaxed text-[#a1a1aa]">
              El ledger no contiene ninguna fila publicable. Esta página no afirma nada: un registro
              vacío vale cero, no vale verde.
            </p>
          ) : (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left">
                <caption className="sr-only">
                  Registro público de promesas de EAR OS con su estado, prueba y fecha
                </caption>
                <thead>
                  <tr className="text-[10px] uppercase tracking-[0.2em] text-[#71717a]">
                    <th scope="col" className="pb-3 pr-4 font-medium">Estado</th>
                    <th scope="col" className="pb-3 pr-4 font-medium">Promesa</th>
                    <th scope="col" className="pb-3 pr-4 font-medium">Prueba</th>
                    <th scope="col" className="pb-3 font-medium">Fecha</th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.activeClaims.map((claim) => (
                    <ClaimRow key={claim.id} claim={claim} />
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {ledger.anomalies.length > 0 && (
            <div className="mt-6 rounded-2xl border border-[#FFEEC8]/30 bg-[#FFEEC8]/[0.05] p-4">
              <h3 className="m-0 text-[13px] font-semibold tracking-tight text-[#FFEEC8]">
                {ledger.anomalies.length} anomalía(s) de formato (no publicadas)
              </h3>
              <ul className="m-0 mt-2 space-y-1 pl-5 font-mono text-[11px] leading-relaxed text-[#a1a1aa]">
                {ledger.anomalies.map((anomaly) => (
                  <li key={`${anomaly.line}-${anomaly.reason}`}>
                    línea {anomaly.line}: {anomaly.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {ledger.retiredClaims.length > 0 && (
            <div className="mt-6">
              <h3 className="m-0 text-[13px] font-semibold tracking-tight text-[#a1a1aa]">
                Historial retirado por supersedes ({ledger.retiredClaims.length})
              </h3>
              <ul className="m-0 mt-2 space-y-1 pl-5 text-[12px] leading-relaxed text-[#71717a]">
                {ledger.retiredClaims.map((claim) => (
                  <li key={`${claim.id}-${claim.ts}`}>
                    <span className="font-mono">{sanitizePublicClaimText(claim.id)}</span> · {claim.state} · {shortDate(claim.ts)}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <div className="mt-6 rounded-3xl bg-[#09090d]/80 border border-white/10 p-6 sm:p-8">
          <h2 className="m-0 text-lg font-semibold tracking-tight">Cómo se audita esto</h2>
          <p className="m-0 mt-2 text-[13px] leading-relaxed text-[#a1a1aa]">
            El registro es append-only: una corrección se añade como fila nueva con
            <span className="font-mono"> supersedes</span>, nunca reescribiendo la anterior. El gate
            <span className="font-mono"> npm run verify:confianza</span> devuelve Exit Code 0 solo si
            no hay fachadas activas ni filas degradadas.
          </p>
          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/reservar/solista"
              className="inline-flex items-center justify-center rounded-2xl bg-[#FFEEC8] text-[#080807] px-6 py-3 text-sm font-semibold transition-all duration-300 hover:bg-[#FFFBF2] hover:scale-[1.02]"
            >
              Reservar con depósito deducible
            </Link>
            <Link
              href="/precios"
              className="inline-flex items-center justify-center rounded-2xl border border-white/15 bg-transparent text-[#f5f5f7] px-6 py-3 text-sm font-semibold transition-all duration-300 hover:border-white/30 hover:bg-white/5"
            >
              Ver precios certificados
            </Link>
          </div>
        </div>


      </section>
    </main>
  );
}
