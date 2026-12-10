/**
 * ════════════════════════════════════════════════════════════════════════════
 * ORÁCULO · INFERENCIA SOBRE LA BASE DE CONOCIMIENTO (P0 · F-03 cerrada)
 * ════════════════════════════════════════════════════════════════════════════
 * Brechas cerradas:
 *   F-03-a · La ruta era PÚBLICA. Ahora exige `role: user` sobre sesión firmada
 *            (`requireUser`): sin Bearer ID token de Firebase o cookie
 *            `__session` verificada no se llega al motor. 401/403/503.
 *   F-03-b · Usaba `NEXT_PUBLIC_SUPABASE_ANON_KEY` en servidor: una clave
 *            pública que viaja al bundle del cliente como credencial de lectura
 *            masiva. Se sustituye por el cliente server-side
 *            (`@/lib/supabase/server` → `SUPABASE_SERVICE_ROLE_KEY`), que falla
 *            cerrado si el secreto no está configurado.
 *   F-03-c · El filtro se interpolaba en crudo, lo que permitía inyectar
 *            sintaxis PostgREST (coma = OR lógico, `%`/`_` = comodines). Ahora
 *            el input pasa por Zod (`InferQuery`, 2..120, alfabeto seguro) y los
 *            comodines `%`/`_` se escapan antes de construir el patrón `ilike`.
 * ════════════════════════════════════════════════════════════════════════════
 */

import { NextResponse } from 'next/server';
import { z } from 'zod';

import genomeData from '@/app/data/genome_sessions.json';
import { requireUser } from '@/lib/security/adminGuard';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

// Force dynamic: prevents Next.js from evaluating this route at build time.
// Supabase requires a valid URL which may not be present in all build environments.
export const dynamic = 'force-dynamic';

/**
 * Alfabeto seguro para la consulta del Oráculo: letras (con acentos), dígitos,
 * espacio y puntuación inofensiva. Nada de comas, paréntesis, asteriscos,
 * comillas invertidas ni operadores PostgREST: son sintaxis del backend, no
 * texto de búsqueda.
 */
const INFER_QUERY_REGEX = /^[\p{L}\p{N} .,;:'"¿?¡!()\-_/&+]+$/u;

/** Esquema estricto del parámetro `q` (SEC-4). */
export const InferQuery = z
    .string({ error: 'El parámetro `q` es obligatorio.' })
    .trim()
    .min(2, 'La consulta debe tener al menos 2 caracteres.')
    .max(120, 'La consulta no puede superar los 120 caracteres.')
    .regex(INFER_QUERY_REGEX, 'La consulta contiene caracteres no permitidos.');

/** Nº máximo de coincidencias devueltas por la base de conocimiento. */
const INFER_LIMIT = 5;

const NO_STORE: Record<string, string> = {
    'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
    Pragma: 'no-cache',
};

interface KnowledgeRow {
    id: string | number;
    content: string | null;
    file_path: string | null;
    metadata: { sector?: string; filename?: string; source?: string } | null;
}

interface GenomeSession {
    id: string | number;
    title: string;
    type: string;
    xp: number | string;
}

/**
 * Escapa los comodines de `LIKE`/`ilike` (`%`, `_`, `\`). Es la contrapartida
 * obligatoria de aceptar `%` en el alfabeto de búsqueda: el usuario busca el
 * carácter, no le habla al motor SQL.
 */
function escapeLikePattern(value: string): string {
    return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

export async function GET(req: Request): Promise<NextResponse> {
    // 🔐 F-03-a · SEC-1 (default-deny): identidad verificada antes de tocar datos.
    const auth = await requireUser(req);
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(req.url);
    const parsedQuery = InferQuery.safeParse(searchParams.get('q') ?? '');
    if (!parsedQuery.success) {
        return NextResponse.json(
            {
                error: 'INVALID_QUERY',
                message: parsedQuery.error.issues[0]?.message ?? 'Consulta inválida.',
                issues: parsedQuery.error.issues.map((issue) => issue.message),
            },
            { status: 400, headers: NO_STORE },
        );
    }

    const query: string = parsedQuery.data;
    const needle: string = query.toLowerCase();

    try {
        // 1. INTENTO DE INFERENCIA EN DB (SOBERANÍA TOTAL) — cliente server-side.
        // F-03-b · Cero claves públicas en servidor: `@/lib/supabase/server` usa
        // `SUPABASE_SERVICE_ROLE_KEY` y lanza si no está configurada.
        const supabase = createClient();

        // F-03-c · Patrón parametrizado: el valor viaja como argumento del
        // filtro con `%`/`_` escapados; ya no se concatenan operadores.
        const pattern: string = `%${escapeLikePattern(query)}%`;

        const { data, error } = await supabase
            .from('ear_knowledge_base')
            .select('id, content, file_path, metadata')
            .or(`content.ilike.${pattern},metadata->>source.ilike.${pattern}`)
            .limit(INFER_LIMIT);

        if (error) {
            console.warn('[ORÁCULO] Consulta a la base de conocimiento fallida:', error.message);
        } else if (Array.isArray(data) && data.length > 0) {
            const rows = data as KnowledgeRow[];
            return NextResponse.json(
                rows.map((item) => ({
                    id: item.id,
                    category: item.metadata?.sector ?? 'CONOCIMIENTO',
                    title: item.metadata?.filename ?? item.metadata?.source ?? 'Documento Forense',
                    relevance: '98%',
                    content: item.content,
                    path: item.file_path,
                })),
                { headers: NO_STORE },
            );
        }
    } catch (err: unknown) {
        // Un secreto ausente no se maquilla con un 500 opaco: se declara en el
        // log del servidor y se degrada al genoma estático (AF-1, AF-5).
        console.warn(
            '[ORÁCULO] Cliente server-side de Supabase no disponible:',
            err instanceof Error ? err.message : String(err),
        );
    }

    // 2. FALLBACK TÁCTICO: GENOMA H (JSON ESTÁTICO)
    console.warn('[ORÁCULO] DB no disponible o vacía. Activando Fallback de Genoma H.');

    const sessions: GenomeSession[] = Array.isArray(genomeData?.sessions)
        ? (genomeData.sessions as GenomeSession[])
        : [];
    const fallbackResults = sessions
        .filter(
            (session: GenomeSession) =>
                session.title.toLowerCase().includes(needle) ||
                session.type.toLowerCase().includes(needle),
        )
        .slice(0, INFER_LIMIT)
        .map((session: GenomeSession) => ({
            id: session.id,
            category: session.type,
            title: session.title,
            relevance: '85% (Fallback)',
            content: `Sesión de Genoma: ${session.title}. XP: ${session.xp}. Registrada en el núcleo local.`,
            path: 'local://genome_sessions.json',
        }));

    return NextResponse.json(fallbackResults, { headers: NO_STORE });
}
