import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import {
  MCP_TOOLS_177,
  REST_V1_OPERATIONS_177,
  WorkflowsApiDomainError,
  buildProblemJson,
  checkOrStoreIdempotency,
  checkSlidingRateLimit,
  getCrmOverview,
  getOrdersOverview,
  getProjectsOverview,
  getRentalAnalyticsOverview,
  listContactsOverview,
  listFilesOverview,
  listInventoryWithMetrics,
  listServicesOverview,
  listTasksOverview,
  listWorkflowsOverview,
  verifyApiKeyBearer,
} from '@/modules/rental-erp';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function problem(status: number, title: string, detail: string, requestId: string, extraHeaders?: Record<string, string>): NextResponse {
  return NextResponse.json(buildProblemJson(status, title, detail, requestId), {
    status,
    headers: { 'Content-Type': 'application/problem+json', 'X-Request-Id': requestId, ...(extraHeaders ?? {}) },
  });
}

async function resolveResourceData(resourceKey: string, tenantId: string): Promise<unknown> {
  if (resourceKey === 'projects') return getProjectsOverview(tenantId);
  if (resourceKey === 'orders') return getOrdersOverview(tenantId);
  if (resourceKey === 'items' || resourceKey === 'availability') return listInventoryWithMetrics(tenantId);
  if (resourceKey === 'services') return listServicesOverview(tenantId);
  if (resourceKey === 'tasks') return listTasksOverview(tenantId);
  if (resourceKey === 'contacts') return listContactsOverview(tenantId);
  if (resourceKey === 'opportunities' || resourceKey === 'pipelines') return getCrmOverview(tenantId);
  if (resourceKey === 'files') return listFilesOverview(tenantId);
  if (resourceKey === 'workflows') return listWorkflowsOverview(tenantId);
  if (resourceKey === 'analytics') return getRentalAnalyticsOverview(tenantId);
  if (resourceKey === 'mcp/tools') return MCP_TOOLS_177;
  return { resource: resourceKey, tenantId, items: [] };
}

export async function GET(
  request: Request,
  context: { params: Promise<{ resource: string[] }> },
): Promise<NextResponse> {
  const requestId = randomUUID();
  const key = await verifyApiKeyBearer(request.headers.get('authorization'));
  if (!key) return problem(401, 'Unauthorized', 'Bearer fk_live_* inválido o ausente.', requestId);

  const { resource } = await context.params;
  const resourceKey = (resource ?? []).join('/');
  const isAvailability = resourceKey === 'availability';
  const limit = isAvailability ? 30 : key.rateLimitPerMin;
  const rl = checkSlidingRateLimit(`api:${key.id}:${isAvailability ? 'avail' : 'global'}`, limit);
  if (!rl.allowed) {
    return problem(429, 'Too Many Requests', 'Rate limit excedido.', requestId, {
      'Retry-After': String(rl.retryAfterSec),
      'RateLimit-Limit': String(limit),
      'RateLimit-Remaining': '0',
    });
  }

  const data = await resolveResourceData(resourceKey, key.tenantId);
  const items = Array.isArray(data) ? data : null;
  return NextResponse.json(
    {
      data,
      pagination: { cursor: null, hasMore: false, total: items ? items.length : 1 },
    },
    {
      headers: {
        'X-Request-Id': requestId,
        'RateLimit-Limit': String(limit),
        'RateLimit-Remaining': String(rl.remaining),
        'RateLimit-Reset': String(rl.resetSec),
      },
    },
  );
}

export async function POST(
  request: Request,
  context: { params: Promise<{ resource: string[] }> },
): Promise<NextResponse> {
  const requestId = randomUUID();
  const key = await verifyApiKeyBearer(request.headers.get('authorization'));
  if (!key) return problem(401, 'Unauthorized', 'Bearer fk_live_* inválido o ausente.', requestId);

  const { resource } = await context.params;
  const resourceKey = (resource ?? []).join('/');

  let body: unknown = {};
  try { body = await request.json(); } catch { return problem(400, 'Bad Request', 'JSON inválido.', requestId); }

  try {
    const idemKey = request.headers.get('idempotency-key');
    const runOp = async (): Promise<{ status: number; body: Record<string, unknown> }> => {
      if (resourceKey === 'mcp/call') {
        const toolName = String((body as Record<string, unknown>)?.tool ?? '');
        const tool = MCP_TOOLS_177.find((t) => t.name === toolName);
        if (!tool) {
          return { status: 404, body: buildProblemJson(404, 'Not Found', `Herramienta MCP no encontrada: ${toolName}`, requestId) };
        }
        const data = await resolveResourceData(tool.resource, key.tenantId);
        return { status: 200, body: { data: { tool: tool.name, result: data }, pagination: { cursor: null, hasMore: false } } };
      }
      const matched = REST_V1_OPERATIONS_177.find((op) => op.resource === resourceKey && op.method === 'POST');
      if (!matched) {
        return { status: 404, body: buildProblemJson(404, 'Not Found', `Operación no encontrada para /${resourceKey}`, requestId) };
      }
      return {
        status: 202,
        body: { data: { accepted: true, operationId: matched.id, tenantId: key.tenantId }, pagination: { cursor: null, hasMore: false } },
      };
    };

    if (idemKey) {
      const idem = await checkOrStoreIdempotency(key.tenantId, idemKey, body, runOp);
      return NextResponse.json(idem.body, {
        status: idem.status,
        headers: { 'X-Request-Id': requestId, 'X-Idempotent-Replay': String(idem.replay) },
      });
    }
    const result = await runOp();
    return NextResponse.json(result.body, { status: result.status, headers: { 'X-Request-Id': requestId } });
  } catch (err) {
    if (err instanceof WorkflowsApiDomainError) {
      return problem(err.status, err.code, err.message, requestId);
    }
    return problem(500, 'Internal Error', err instanceof Error ? err.message : 'ERROR', requestId);
  }
}
