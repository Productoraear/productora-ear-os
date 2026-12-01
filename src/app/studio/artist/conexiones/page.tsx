/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · HUB DE CONEXIONES / CENTRO DE INTEGRACIONES (W53_T16)
 * ════════════════════════════════════════════════════════════════════════════
 * Server Component por defecto con Server Actions como handlers reales.
 *
 * Contrato:
 *   1. SSOT DE PLATAFORMAS: el grid se construye ÚNICAMENTE desde `PLATFORMS`
 *      (platform-registry.ts). Prohibido inventar plataformas o syncModes.
 *   2. CADA BOTÓN TIENE HANDLER REAL (done_when):
 *      · Conectar (OAuth)      → GET /api/artist/career/connect/[platform]
 *      · Importar CSV          → POST /api/career/import (multipart real)
 *      · Entrada manual        → Server Action «ingestMetricPoints» (MISMA
 *                                validación zod que el webhook de W53_T13)
 *      · Desconectar           → Server Action upsert → not_connected
 *      · Sincronizar ahora     → Server Action con comprobaciones honestas;
 *                                sin conector registrado devuelve
 *                                CONNECTOR_NOT_REGISTERED (nunca falso verde)
 *   3. COLA DE ERRORES VISIBLE: conexiones con status `error` se listan al
 *      inicio con su mensaje. 0 errores se declara, no se oculta (AF-5).
 *   4. ESTADO HONESTO (AF-2): sin OAuth real no hay `live`; una conexión solo
 *      es `live` si `PlatformConnection` guarda credencial cifrada.
 *   5. Cero `any`, fondos #030305, un acento, cero emojis en la UI (INV-21).
 * ════════════════════════════════════════════════════════════════════════════
 */
import { Suspense } from 'react';
import { AlertTriangle } from 'lucide-react';

import { PLATFORMS, type PlatformCategory, type PlatformDef } from '@/lib/career/platform-registry';
import { ingestMetricPoints } from '@/lib/career/importers/manual';
import { resolveConnector } from '@/lib/career/connectors/types';
import { listConnections, upsertConnection, type CareerConnectionView } from '@/lib/career/db';
import { resolveOwnerArtistId } from '@/app/api/artist/career/metrics/route';

import ConnectionCard from './ConnectionCard';

export const dynamic = 'force-dynamic';

/** Etiquetas de categoría del grid (presentación pura; el SSOT manda en ids). */
const CATEGORY_LABELS: Readonly<Record<PlatformCategory, string>> = {
  streaming: 'Streaming',
  distribution: 'Distribución',
  video: 'Video',
  social: 'Social y comunidad',
  ticketing: 'Ticketing',
  publishing: 'Publishing y gestión',
  press: 'Prensa',
  merch: 'Merch',
};

/** Orden estable de categorías para el grid. */
const CATEGORY_ORDER: readonly PlatformCategory[] = [
  'streaming',
  'distribution',
  'video',
  'social',
  'ticketing',
  'publishing',
  'merch',
  'press',
];

/** Modelo de tarjeta: definición del SSOT + estado real de la conexión. */
export interface PlatformCardModel {
  readonly def: PlatformDef;
  readonly connection: CareerConnectionView | null;
}

/** Resultado tipado de una Server Action (vocabulario cerrado, sin secretos). */
export interface ConnectionActionResult {
  readonly ok: boolean;
  readonly code: string;
  readonly message?: string;
}

/** Resultado tipado de la entrada manual (misma validación que el webhook). */
export interface ManualMetricResult {
  readonly ok: boolean;
  readonly count?: number;
  readonly error?: string;
}

/** Mensaje de error SEGURO: nunca filtra trazas de BD al cliente (SEC-1). */
function safeMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.length > 0 && error.message.length <= 160) {
    return error.message;
  }
  return fallback;
}
// ── Server Actions: handlers reales de cada botón ──────────────────────────

/**
 * Desconecta una plataforma: la conexión pasa a `not_connected` y se ELIMINA
 * la credencial cifrada guardada. Sin credencial no se puede fingir `live`.
 */
async function disconnectConnection(platformId: string): Promise<ConnectionActionResult> {
  'use server';
  try {
    const artistId = resolveOwnerArtistId();
    if (artistId === null) return { ok: false, code: 'ARTIST_ID_NOT_CONFIGURED' };
    await upsertConnection({
      artistId,
      platformId,
      status: 'not_connected',
      encryptedToken: null,
      error: null,
    });
    return { ok: true, code: 'DISCONNECTED' };
  } catch (error) {
    return { ok: false, code: 'ACTION_FAILED', message: safeMessage(error, 'No se pudo desconectar.') };
  }
}

/**
 * Sincroniza una plataforma ahora. Respuestas SIEMPRE honestas:
 * · sin identidad de artista → ARTIST_ID_NOT_CONFIGURED
 * · sin conexión `live` con credencial → CONNECTION_NOT_LIVE (AF-2)
 * · sin conector registrado para el SSOT → CONNECTOR_NOT_REGISTERED
 * · la rama de ejecución real se cablea con la onda de conectores (W53_T07..T11);
 *   hoy es inalcanzable porque el registro de conectores está vacío a propósito.
 */
async function syncPlatformNow(platformId: string): Promise<ConnectionActionResult> {
  'use server';
  const artistId = resolveOwnerArtistId();
  if (artistId === null) return { ok: false, code: 'ARTIST_ID_NOT_CONFIGURED' };

  const connection = (await listConnections(artistId)).find((item) => item.platformId === platformId);
  if (connection === undefined) return { ok: false, code: 'CONNECTION_NOT_FOUND' };
  if (connection.status !== 'live' || !connection.hasCredential) {
    return {
      ok: false,
      code: 'CONNECTION_NOT_LIVE',
      message:
        'La plataforma no está conectada con credencial cifrada: no hay nada real que sincronizar.',
    };
  }
  if (resolveConnector(platformId) === null) {
    return {
      ok: false,
      code: 'CONNECTOR_NOT_REGISTERED',
      message:
        'El conector de esta plataforma aún no está registrado; la sincronización real llega con él (W53_T07..T11).',
    };
  }
  // Inalcanzable hoy (registro de conectores vacío a propósito). Punto de
  // cableado del orquestador (W53_T03) cuando exista conector: jamás se
  // declara un verde sin ejecutar una sincronización real.
  return { ok: false, code: 'SYNC_NOT_WIRED' };
}

/** Entrada manual: MISMA validación que el webhook (ingestMetricPoints, zod). */
async function submitManualMetric(
  platformId: string,
  metric: string,
  value: number,
  capturedAt: string,
): Promise<ManualMetricResult> {
  'use server';
  const artistId = resolveOwnerArtistId();
  if (artistId === null) return { ok: false, error: 'ARTIST_ID_NOT_CONFIGURED' };

  if (!Number.isFinite(value) || value < 0) return { ok: false, error: 'VALUE_INVALID' };

  const result = await ingestMetricPoints(
    [{ artistId, platformId, metric, value, capturedAt, source: 'manual' }],
    { defaultSource: 'manual', platformId },
  );
  if (!result.ok) return { ok: false, error: result.error ?? 'PAYLOAD_INVALID' };
  return { ok: true, count: result.count };
}
// ── Vista principal ─────────────────────────────────────────────────────────

async function ConexionesSection() {
  const artistId = resolveOwnerArtistId();

  if (artistId === null) {
    return (
      <div className="rounded-3xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-8">
        <h1 className="text-2xl font-black uppercase italic tracking-tighter">
          Hub de Conexiones
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/50">
          CAREER_OWNER_ARTIST_ID no está configurada: sin identidad de artista
          no se declara ninguna conexión. No se simula un grid de integraciones
          (source=unavailable).
        </p>
      </div>
    );
  }

  const connections = await listConnections(artistId);
  const byPlatform = new Map<string, CareerConnectionView>(
    connections.map((connection) => [connection.platformId, connection]),
  );
  const errorQueue = connections.filter((connection) => connection.status === 'error');

  const models: PlatformCardModel[] = PLATFORMS.map((def) => ({
    def,
    connection: byPlatform.get(def.id) ?? null,
  }));

  const grouped = CATEGORY_ORDER.map((category) => ({
    category,
    entries: models.filter((model) => model.def.category === category),
  })).filter((group) => group.entries.length > 0);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-black uppercase italic tracking-tighter">
          Hub de Conexiones
        </h1>
        <p className="mt-1 text-xs text-white/40">
          Integraciones del Career OS · fuente de verdad: platform-registry.ts
          ({PLATFORMS.length} plataformas declaradas)
        </p>
      </div>

      {/* Cola de errores visible: 0 errores se declara, no se oculta. */}
      <section
        aria-label="Cola de errores de conexión"
        className="rounded-3xl border border-white/5 bg-white/[0.02] p-5"
      >
        <h2 className="text-xs font-black uppercase tracking-wider text-white/50">
          Cola de errores
        </h2>
        {errorQueue.length === 0 ? (
          <p className="mt-3 text-xs leading-relaxed text-white/35">
            Sin errores declarados. Estado honesto: sin OAuth real no hay
            conexiones `live` ni fallos inventados.
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {errorQueue.map((connection) => (
              <li
                key={connection.id}
                className="flex items-start gap-3 rounded-2xl border border-red-500/20 bg-red-500/5 p-4"
              >
                <AlertTriangle
                  size={16}
                  className="mt-0.5 shrink-0 text-red-400"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-xs font-black uppercase tracking-wider">
                    {connection.platformLabel}
                  </p>
                  <p className="mt-1 break-words text-[10px] leading-relaxed text-red-300/80">
                    {connection.error ?? 'Error de conexión sin detalle'}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Grid por categoría desde el SSOT de plataformas. */}
      <div className="space-y-10">
        {grouped.map((group) => (
          <section key={group.category} aria-label={CATEGORY_LABELS[group.category]}>
            <h2 className="mb-4 text-xs font-black uppercase tracking-widest text-white/40">
              {CATEGORY_LABELS[group.category]}
            </h2>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {group.entries.map((model) => (
                <ConnectionCard
                  key={model.def.id}
                  model={model}
                  artistId={artistId}
                  onDisconnect={disconnectConnection}
                  onSyncNow={syncPlatformNow}
                  onSubmitManual={submitManualMetric}
                />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
// ── Página con skeleton (geometría fija, INV-18) ───────────────────────────

export default function ConexionesPage() {
  return (
    <Suspense fallback={<ConexionesSkeleton />}>
      <ConexionesSection />
    </Suspense>
  );
}

function ConexionesSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Cargando conexiones">
      <div className="animate-pulse space-y-2">
        <div className="h-8 w-64 rounded-lg bg-white/[0.06]" />
        <div className="h-3 w-96 rounded-lg bg-white/[0.06]" />
      </div>
      <div className="rounded-3xl border border-white/5 bg-white/[0.02] p-5">
        <div className="h-3 w-32 animate-pulse rounded-lg bg-white/[0.06]" />
        <div className="mt-4 h-4 w-full animate-pulse rounded-lg bg-white/[0.06]" />
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((index) => (
          <div
            key={index}
            className="animate-pulse rounded-3xl border border-white/5 bg-white/[0.02] p-5"
          >
            <div className="mb-4 h-10 w-10 rounded-xl bg-white/[0.06]" />
            <div className="h-4 w-40 rounded-lg bg-white/[0.06]" />
            <div className="mt-3 h-3 w-56 rounded-lg bg-white/[0.06]" />
            <div className="mt-4 h-9 w-full rounded-xl bg-white/[0.06]" />
          </div>
        ))}
      </div>
    </div>
  );
}
