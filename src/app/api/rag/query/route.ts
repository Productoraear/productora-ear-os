import { NextResponse } from 'next/server';
import { z } from 'zod';
import { supabase } from '@/lib/services/auth_nexus';
import {
  gravitationalIngestor,
  DocumentNode,
} from '@/lib/services/rag/GravitationalIngestionEngine';
import { eternalMemory } from '@/lib/intelligence/EternalMemory';
import { searchCampusAssets } from '@/lib/campus/campus-catalog';
import fs from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

interface RagNodeResponse {
  id: string;
  title: string;
  path: string;
  adjustedScore: number;
  similarity: number;
  tags: string[];
  snippet: string;
}

interface RagSearchPayload {
  success: boolean;
  source: string;
  totalIndexed: number;
  totalFiltered: number;
  results: RagNodeResponse[];
  cached: boolean;
}

const RagPostBodySchema = z.object({
  query: z.string().trim().min(1).max(320).optional(),
  embedding: z.array(z.number().finite()).max(3072).optional(),
  limit: z.number().int().min(1).max(50).optional(),
});

function sanitizeRagNode(node: DocumentNode): RagNodeResponse {
  const text = node.texto || node.text || node.content || node.preview || '';
  const snippet = text.length > 250 ? text.slice(0, 250).trim() + '...' : text.trim();

  return {
    id: node.id || node.archivo || node.title || 'rag_node',
    title: node.title || node.archivo || 'Documento Productora EAR',
    path: node.path || node.ruta || node.archivo || 'campus-ear',
    adjustedScore: Number((node.adjustedScore || node.score || 0).toFixed(4)),
    similarity: Number((node.score || 0).toFixed(4)),
    tags: node.tags || [],
    snippet,
  };
}

function loadLocalRagFallback(): Array<DocumentNode & { title?: string; content?: string }> {
  try {
    const dbPath = path.join(process.cwd(), 'src', 'data', 'ear-rag-database.json');
    if (fs.existsSync(dbPath)) {
      const raw = fs.readFileSync(dbPath, 'utf-8');
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed)
        ? (parsed as Array<DocumentNode & { title?: string; content?: string }>)
        : [];
    }
  } catch (err) {
    console.warn('[RAG FALLBACK] No se pudo leer ear-rag-database.json desde disco:', err);
  }
  return [];
}

async function executeRagSearch(query: string, limit: number = 10): Promise<RagSearchPayload> {
  const cacheKey = `rag:query:${query.trim().toLowerCase()}:lim:${limit}`;
  const cached = eternalMemory.get<RagSearchPayload>(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  const searchResult = await gravitationalIngestor.search(query, limit);
  const campusMatches: RagNodeResponse[] = searchCampusAssets(query, Math.min(4, limit)).map(
    (asset) => ({
      id: `campus:${asset.id}`,
      title: asset.titulo,
      path: `/blog#${asset.slug}`,
      adjustedScore: Number(asset.score.toFixed(4)),
      similarity: Number(Math.min(1, asset.score / 4).toFixed(4)),
      tags: [asset.categoria, asset.targetAudience, 'campus'],
      snippet: asset.resumenEjecutivo.slice(0, 250),
    }),
  );

  let payload: RagSearchPayload;

  if (searchResult.results.length > 0) {
    const merged = [...campusMatches, ...searchResult.results.map(sanitizeRagNode)].slice(0, limit);
    payload = {
      success: true,
      source: campusMatches.length > 0 ? `${searchResult.source}+campus` : searchResult.source,
      totalIndexed: searchResult.totalIndexed + 61,
      totalFiltered: merged.length,
      results: merged,
      cached: false,
    };
  } else {
    const localDb = loadLocalRagFallback();
    const lowerQuery = query.toLowerCase();
    const terms = lowerQuery.split(/\s+/).filter((t) => t.length > 2);

    const scored = localDb
      .map((node) => {
        let score = 0;
        const text = `${node.title || ''} ${node.content || ''} ${node.tags?.join(' ') || ''}`.toLowerCase();
        terms.forEach((term) => {
          if (text.includes(term)) score += 1;
        });
        return { ...node, matchScore: score, adjustedScore: score };
      })
      .filter((node) => node.matchScore > 0)
      .sort((a, b) => b.matchScore - a.matchScore)
      .slice(0, limit)
      .map(sanitizeRagNode);

    const merged = [...campusMatches, ...scored].slice(0, limit);

    payload = {
      success: true,
      source: campusMatches.length > 0 ? 'campus+local_rag' : 'local_rag_database_direct',
      totalIndexed: localDb.length + 61,
      totalFiltered: merged.length,
      results: merged,
      cached: false,
    };
  }

  eternalMemory.set(cacheKey, payload, 600 * 1000, ['rag', 'search']);
  return payload;
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const query = searchParams.get('q') || searchParams.get('query') || '';
    const parsedLimit = Number.parseInt(searchParams.get('limit') || '10', 10);
    const limit = Number.isFinite(parsedLimit) && parsedLimit >= 1 && parsedLimit <= 50 ? parsedLimit : 10;

    if (!query || query.trim().length === 0) {
      return NextResponse.json(
        { ok: false, errorCode: 'INVALID_QUERY', error: 'Parámetro ?q= requerido para búsqueda semántica.' },
        { status: 400 },
      );
    }

    const start = performance.now();
    const result = await executeRagSearch(query, limit);
    const durationMs = Number((performance.now() - start).toFixed(2));

    return NextResponse.json(
      { ...result, latencyMs: durationMs },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
          'X-RAG-Latency': `${durationMs}ms`,
          'X-Memory-Hit': result.cached ? 'HIT' : 'MISS',
        },
      },
    );
  } catch (error: unknown) {
    console.error('[RAG GET ERROR]', error);
    return NextResponse.json(
      { ok: false, errorCode: 'RAG_SEARCH_ERROR', error: 'Fallo en la extracción RAG' },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  try {
    const rawBody: unknown = await req.json().catch(() => null);
    const parsed = RagPostBodySchema.safeParse(rawBody);
    if (!parsed.success || (!parsed.data.query && !parsed.data.embedding?.length)) {
      return NextResponse.json(
        {
          ok: false,
          errorCode: 'INVALID_PAYLOAD',
          error: 'Se requiere query o vector de embedding válido.',
        },
        { status: 400 },
      );
    }

    const { query, embedding, limit = 10 } = parsed.data;

    if (embedding && embedding.length > 0) {
      try {
        const { data, error } = await supabase.rpc('match_knowledge', {
          query_embedding: embedding,
          match_threshold: 0.75,
          match_count: limit,
        });

        if (!error && Array.isArray(data) && data.length > 0) {
          return NextResponse.json({
            success: true,
            source: 'pgvector',
            results: (data as DocumentNode[]).map(sanitizeRagNode),
          });
        }
      } catch {
        console.warn('[RAG PGVECTOR FALLBACK] Derivando a motor local.');
      }
    }

    if (query) {
      const start = performance.now();
      const result = await executeRagSearch(query, limit);
      const durationMs = Number((performance.now() - start).toFixed(2));

      return NextResponse.json({ ...result, latencyMs: durationMs });
    }

    return NextResponse.json(
      { ok: false, errorCode: 'INVALID_PAYLOAD', error: 'Se requiere query válido.' },
      { status: 400 },
    );
  } catch (error: unknown) {
    console.error('[RAG POST ERROR]', error);
    return NextResponse.json(
      { ok: false, errorCode: 'RAG_SEARCH_ERROR', error: 'Fallo en la extracción RAG' },
      { status: 500 },
    );
  }
}
