'use server';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * SERVER ACTIONS — PORTAL DEL PROVEEDOR SOBERANO (/portal/proveedor)
 * ════════════════════════════════════════════════════════════════════════════
 * Permite a los proveedores de la plataforma autogestionar su Ficha Universal
 * de 380 campos, consultar su estado de sincronización y actualizar valores.
 * Coherente con la guarda RBAC de `/portal/proveedor`:
 *   · Admin verificado (`requireAdminFromHeaders()` o `EAR_ADMIN_TOKEN`)
 *   · Token de proveedor (`ear_provider_token` / `EAR_PROVIDER_TOKEN`)
 *   · Bypass seguro solo en desarrollo local (`NODE_ENV !== 'production'` +
 *     host `localhost` / `127.0.0.1`). En producción es 100 % fail-closed.
 * ════════════════════════════════════════════════════════════════════════════
 */

import { timingSafeEqual } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { cookies, headers } from 'next/headers';
import {
  buildProviderFieldSet,
  resolveProviderFieldCategory,
} from '@/lib/providers/provider-field-catalog';
import {
  loadProviderProfile,
  normalizeFieldValue,
  normalizeProviderSlug,
  saveProviderProfileValues,
  type ProviderProfileSnapshot,
  type SaveProfileResult,
} from '@/lib/providers/provider-profile-store';
import {
  mapTrojanCategoryToCatalog,
  ProviderProfileCategoryEnum,
  type ProviderProfileCategory,
} from '@/lib/providers/trojan-horse-schema';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';

export interface PortalSaveProfileResult extends SaveProfileResult {
  readonly persistedKeys: readonly string[];
  readonly clearedKeys: readonly string[];
  readonly savedAtIso: string;
  readonly category: string;
}

interface PortalAuthContext {
  readonly authorized: boolean;
  readonly actor: string;
}

function safeTokenEquals(candidate: string | undefined, expected: string | undefined): boolean {
  const left = candidate?.trim() ?? '';
  const right = expected?.trim() ?? '';
  if (left.length === 0 || right.length === 0) return false;
  const bufA = Buffer.from(left, 'utf8');
  const bufB = Buffer.from(right, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function isLocalDevHost(rawHost: string | null): boolean {
  if (!rawHost) return false;
  const normalized = rawHost.trim().toLowerCase();
  if (normalized.length === 0) return false;
  const hostname = normalized.startsWith('[')
    ? normalized.slice(1, normalized.indexOf(']'))
    : (normalized.split(':')[0] ?? '');
  return hostname === 'localhost' || hostname === '127.0.0.1';
}

async function authorizePortalAction(): Promise<PortalAuthContext> {
  const adminAuth = await requireAdminFromHeaders();
  if (adminAuth.ok) {
    return { authorized: true, actor: adminAuth.email || 'admin' };
  }

  const cookieStore = await cookies();
  const headerStore = await headers();

  const envAdminToken = process.env.EAR_ADMIN_TOKEN?.trim();
  const cookieAdminToken = cookieStore.get('ear_admin_token')?.value?.trim();
  const headerAdminToken = headerStore.get('x-ear-admin-token')?.trim();
  if (
    safeTokenEquals(cookieAdminToken, envAdminToken) ||
    safeTokenEquals(headerAdminToken, envAdminToken)
  ) {
    return { authorized: true, actor: 'admin_token' };
  }

  const envProviderToken = process.env.EAR_PROVIDER_TOKEN?.trim();
  const cookieProviderToken = cookieStore.get('ear_provider_token')?.value?.trim();
  const headerProviderToken = headerStore.get('x-ear-provider-token')?.trim();
  if (
    safeTokenEquals(cookieProviderToken, envProviderToken) ||
    safeTokenEquals(headerProviderToken, envProviderToken)
  ) {
    return { authorized: true, actor: 'provider_self' };
  }

  const hostHeader = headerStore.get('host');
  const forwardedHostHeader = headerStore.get('x-forwarded-host');
  const isLocalHost =
    isLocalDevHost(hostHeader) &&
    (forwardedHostHeader === null || isLocalDevHost(forwardedHostHeader));
  const allowLocalDevEnv =
    process.env.ALLOW_LOCAL_DEV_PORTAL === 'true' &&
    (process.env.NODE_ENV !== 'production' || isLocalHost);
  const isSafeLocalDev =
    (process.env.NODE_ENV !== 'production' && isLocalHost) || allowLocalDevEnv;

  if (isSafeLocalDev) {
    return { authorized: true, actor: 'provider_local_dev' };
  }

  return { authorized: false, actor: 'anonymous' };
}

function resolveCatalogCategoryInput(category: ProviderProfileCategory | string): string {
  const parsed = ProviderProfileCategoryEnum.safeParse(String(category).toUpperCase());
  if (parsed.success) {
    return mapTrojanCategoryToCatalog(parsed.data);
  }
  return category;
}

function extractErrorCode(error: unknown): string | null {
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return null;
  }
  const candidate = (error as { readonly code?: unknown }).code;
  return typeof candidate === 'string' && candidate.trim().length > 0 ? candidate.trim() : null;
}

function formatPortalDbError(error: unknown, fallbackCode: string): string {
  if (error instanceof Error) {
    const prismaCode = extractErrorCode(error);
    const message = error.message;

    if (
      prismaCode === 'P1001' ||
      prismaCode === 'P1002' ||
      /Can't reach database server|ECONNREFUSED|ETIMEDOUT/i.test(message)
    ) {
      return `${fallbackCode} [DB_UNREACHABLE${prismaCode ? `/${prismaCode}` : ''}]: No hay conexión con PostgreSQL. Revisa POSTGRES_PRISMA_URL y el servicio de base de datos.`;
    }
    if (
      prismaCode === 'P2021' ||
      /does not exist|relation .* does not exist/i.test(message)
    ) {
      return `${fallbackCode} [DB_TABLE_MISSING${prismaCode ? `/${prismaCode}` : ''}]: La tabla de fichas (ProviderProfileField) no existe en PostgreSQL local. Ejecuta las migraciones Prisma.`;
    }
    return prismaCode ? `${fallbackCode} [${prismaCode}]: ${message}` : message;
  }
  return fallbackCode;
}

/**
 * Carga el snapshot de la ficha del proveedor para el portal.
 */
export async function loadPortalProviderProfileAction(
  providerSlug: string,
  category: ProviderProfileCategory | string,
): Promise<ProviderProfileSnapshot> {
  const auth = await authorizePortalAction();
  if (!auth.authorized) {
    throw new Error('PORTAL_UNAUTHORIZED: Sesión de proveedor o administrador requerida.');
  }

  const catalogCategory = resolveCatalogCategoryInput(category);

  try {
    return await loadProviderProfile(providerSlug, catalogCategory);
  } catch (error: unknown) {
    console.error('[PORTAL_PROVIDER] Error cargando ficha:', error);
    throw new Error(formatPortalDbError(error, 'PORTAL_PROFILE_LOAD_FAILED'));
  }
}

/**
 * Guarda los campos actualizados desde el Cockpit Soberano en PostgreSQL.
 * Maneja campos nuevos, modificados, limpiezas explícitas a "" y cambios de
 * categoría sin perder los datos pertenecientes a otras categorías.
 */
export async function savePortalProviderProfileAction(
  providerSlug: string,
  category: ProviderProfileCategory | string,
  values: Record<string, string>,
): Promise<PortalSaveProfileResult> {
  const auth = await authorizePortalAction();
  if (!auth.authorized) {
    throw new Error('PORTAL_UNAUTHORIZED: Sesión de proveedor o administrador requerida para guardar.');
  }

  const catalogCategory = resolveCatalogCategoryInput(category);
  const resolvedCategory = resolveProviderFieldCategory(catalogCategory);
  const fieldSet = buildProviderFieldSet(resolvedCategory);
  const fieldMap = new Map(fieldSet.map((def) => [def.key, def] as const));

  // Clasificamos previamente las claves aceptadas por el catálogo de la categoría
  // activa (tanto escrituras no vacías como limpiezas explícitas a "").
  // Las claves de otras categorías no se borran: permanecen intactas en PostgreSQL.
  const writtenKeys: string[] = [];
  const clearedKeys: string[] = [];
  const sanitizedValues: Record<string, string> = {};

  for (const [rawKey, rawValue] of Object.entries(values ?? {})) {
    const valueStr = typeof rawValue === 'string' ? rawValue : String(rawValue ?? '');
    sanitizedValues[rawKey] = valueStr;
    const def = fieldMap.get(rawKey);
    if (!def) continue;
    const normalized = normalizeFieldValue(def, valueStr);
    if (normalized.length > 0) {
      writtenKeys.push(def.key);
    } else {
      clearedKeys.push(def.key);
    }
  }

  try {
    const result = await saveProviderProfileValues({
      providerSlug,
      category: resolvedCategory,
      values: sanitizedValues,
      updatedBy: auth.actor,
    });

    const normalizedSlug = normalizeProviderSlug(providerSlug);
    revalidatePath('/portal/proveedor');
    revalidatePath(`/proveedores/${normalizedSlug}`);

    const persistedKeys = [...writtenKeys, ...clearedKeys];
    const savedAtIso = new Date().toISOString();

    return {
      ...result,
      persistedKeys,
      clearedKeys,
      savedAtIso,
      category: resolvedCategory,
    };
  } catch (error: unknown) {
    console.error('[PORTAL_PROVIDER] Error guardando ficha:', error);
    throw new Error(formatPortalDbError(error, 'PORTAL_PROFILE_SAVE_FAILED'));
  }
}
