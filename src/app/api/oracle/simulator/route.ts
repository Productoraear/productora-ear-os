import { NextResponse } from 'next/server';

import { requireUser } from '@/lib/security/adminGuard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * F-05 - CONTRATO DE DEGRADACION EXPLICITO (AF-1 / AF-2 / AF-5).
 *
 * Toda respuesta de este puente declara la quintupla de salud obligatoria:
 *   probed    - la sonda se ejecuto realmente contra el upstream.
 *   source    - 'live' si el dato viene del Oraculo; 'static' si no hay dato.
 *   mode      - 'REAL' con precio verificado; 'SIMULADO' cuando se degrada.
 *   checkedAt - ISO-8601 del instante de la sonda.
 *   disclaimer- por que NO hay precio (obligatorio en degradacion).
 *
 * Regla dura: `success: false` SIEMPRE que no haya precio verificado. Cero
 * cifras inventadas, cero `success: true` sin fuente (AF-5: prohibido el verde
 * por defecto; si la sonda no se ejecuto, es SIN_EVIDENCIA, jamas OK).
 */
interface DegradedPayload {
    success: false;
    mode: 'SIMULADO';
    probed: boolean;
    source: 'static';
    checkedAt: string;
    error: string;
    upstreamStatus?: number;
    disclaimer: string;
}

function degradedPayload(
    error: string,
    disclaimer: string,
    probed: boolean,
    upstreamStatus?: number,
): DegradedPayload {
    return {
        success: false,
        mode: 'SIMULADO',
        probed,
        source: 'static',
        checkedAt: new Date().toISOString(),
        error,
        ...(upstreamStatus === undefined ? {} : { upstreamStatus }),
        disclaimer,
    };
}


/**
 * ORACLE SIMULATOR BRIDGE (P-02 cerrado / F-05 contrato de degradacion)
 * Proxies requests to the WordPress endpoint to handle pricing logic server-side.
 *
 * SEC-1 (default-deny): el puente devuelve logica de PRECIOS. Exige sesion
 * firmada (`requireUser`) antes de salir a la red.
 *
 * AF-2: el «fallback offline» anterior fabricaba `base_price: 1500` y lo servia
 * con `success: true` — una cifra comercial inventada con apariencia de dato
 * real. Se elimina: sin puente se devuelve 502 declarado y NINGUN precio.
 */
export async function GET(req: Request) {
    const auth = await requireUser(req);
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(req.url);
    const query = searchParams.toString();
    const wpUrl = `https://productoraear.com/wp-json/oraculo/v1/simulator?${query}`;

    try {
        const response = await fetch(wpUrl, {
            headers: {
                Accept: 'application/json',
                'User-Agent': 'EAR-OS-S-Class-Bridge',
            },
            // INV-17 - timeout obligatorio en APIs externas.
            signal: AbortSignal.timeout(8000),
            cache: 'no-store',
        });

        // AF-1: la sonda SI se ejecuto (probed: true) pero el upstream fallo.
        if (!response.ok) {
            return NextResponse.json(
                degradedPayload(
                    'UPSTREAM_UNAVAILABLE',
                    'El simulador del Oraculo devolvio un estado no satisfactorio. No se emite ' +
                        'precio sin fuente verificada (AF-5: sin dato real no hay verde por defecto).',
                    true,
                    response.status,
                ),
                { status: 502, headers: { 'Cache-Control': 'no-store' } },
            );
        }

        const data: unknown = await response.json();

        // AF-2: si el upstream no declara precio, se degrada de forma honesta en
        // vez de reenviar un cuerpo mutilado que el cliente pueda leer como exito.
        const declaresPrice =
            typeof data === 'object' &&
            data !== null &&
            (('base_price' in data && (data as Record<string, unknown>).base_price !== null) ||
                ('total' in data && (data as Record<string, unknown>).total !== null));

        if (!declaresPrice) {
            return NextResponse.json(
                degradedPayload(
                    'UPSTREAM_WITHOUT_PRICE',
                    'El Oraculo respondio 200 pero sin importe verificable. No se reenvia un ' +
                        'cuerpo sin precio como si fuera una cotizacion valida.',
                    true,
                    response.status,
                ),
                { status: 502, headers: { 'Cache-Control': 'no-store' } },
            );
        }

        return NextResponse.json(
            {
                ...(typeof data === 'object' && data !== null ? data : {}),
                success: true,
                probed: true,
                source: 'live',
                mode: 'REAL',
                checkedAt: new Date().toISOString(),
            },
            { headers: { 'Cache-Control': 'no-store' } },
        );
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        // AF-4: cero PII en logs. Solo el motivo tecnico, jamas la query cruda.
        console.error('[ORACLE_SIMULATOR_BRIDGE] CONNECTION_FAILED:', message);

        // `probed: true` porque la tentativa de sonda se ejecuto y fallo por red.
        return NextResponse.json(
            degradedPayload(
                'CONNECTION_FAILED',
                'El puente con el Oraculo esta caido (timeout o error de red). No se devuelve ' +
                    'precio sin fuente verificada.',
                true,
            ),
            { status: 502, headers: { 'Cache-Control': 'no-store' } },
        );
    }
}

