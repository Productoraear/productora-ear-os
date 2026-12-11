FROM node:22-alpine AS base
RUN apk add --no-cache libc6-compat python3 make g++
WORKDIR /app

# Desactivar telemetría y descargas pesadas innecesarias en CI (Puppeteer/Playwright Chromium)
ENV NEXT_TELEMETRY_DISABLED=1 \
    PUPPETEER_SKIP_DOWNLOAD=true \
    PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 \
    NEXT_CPU_COUNT=1 \
    NODE_OPTIONS="--max-old-space-size=2048"

# 1. Builder con dependencias completas para compilar Next.js y Tailwind
FROM base AS builder
ENV NODE_ENV=development \
    NEXT_CPU_COUNT=1 \
    NODE_OPTIONS="--max-old-space-size=2048"

# ── BUILD-ARGS DE CLAVES PÚBLICAS (NEXT_PUBLIC_*) ────────────────────────────
# Next.js INLINEA los `NEXT_PUBLIC_*` en el bundle del cliente EN TIEMPO DE BUILD.
# Sin declararlos como build-arg, la imagen se compilaba con el CDN de Stripe y la
# URL canónica VACÍOS (aunque Coolify los tuviera como variables de runtime), y el
# checkout público fallaba en producción sirviendo una imagen "verde".
#
# NOTA DE SEGURIDAD (SEC-3 · INV-07): sólo viajan claves PÚBLICAS por diseño
# (`pk_live_…`, un payment link y la URL base). JAMÁS un `sk_…`, un `whsec_…`
# ni ningún secreto de servidor: este valor acaba en el JavaScript del navegador.
ARG NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=""
ARG NEXT_PUBLIC_STRIPE_SOLISTA_LINK=""
ARG NEXT_PUBLIC_BASE_URL="https://www.productoraear.com"

# Valores por defecto NO vacíos y sin secretos: si el CI no pasa el build-arg, la
# imagen conserva los valores canónicos históricos en vez de quedar a ciegas.
ENV NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=${NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY} \
    NEXT_PUBLIC_STRIPE_SOLISTA_LINK=${NEXT_PUBLIC_STRIPE_SOLISTA_LINK} \
    NEXT_PUBLIC_BASE_URL=${NEXT_PUBLIC_BASE_URL}

COPY package.json package-lock.json* ./
COPY prisma ./prisma
RUN --mount=type=cache,target=/root/.npm \
    npm install --include=dev --legacy-peer-deps --no-audit --no-fund --prefer-offline

COPY . .

ENV NODE_ENV=production
RUN --mount=type=cache,target=/app/.next/cache \
    node ./node_modules/next/dist/bin/next build

# 2. Production runner ultraligero
FROM node:22-alpine AS runner
WORKDIR /app

# Sello de procedencia: el CI pasa el SHA del commit como build-arg y /api/health
# lo devuelve. Es el unico dato que permite probar que produccion sirve el commit
# construido (un deploy que no se ejecuta ya no puede pasar por verde).
ARG EAR_BUILD_SHA=unknown
ARG EAR_BUILD_TIME=unknown

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME="0.0.0.0" \
    EAR_BUILD_SHA=${EAR_BUILD_SHA} \
    EAR_BUILD_TIME=${EAR_BUILD_TIME}

RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public

RUN mkdir .next && chown nextjs:nodejs .next

COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# Ω MIGRACIONES EN ARRANQUE: schema + migraciones + CLI de Prisma.
# Sin esto el runner standalone no puede aplicar `_add_outreach_models` y el
# puente Harvey -> EAR OS devuelve 503 'table does not exist' para siempre.
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/prisma ./node_modules/prisma

# Ω ÁRBOL DE DEPENDENCIAS DEL CLI DE PRISMA (cierre transitivo medido, no supuesto).
# Copiar `node_modules/@prisma` a secas dejaba el runner con un CLI MUDO:
#   node node_modules/prisma/build/index.js migrate deploy
#   -> MODULE_NOT_FOUND .../node_modules/@prisma/config/dist/index.js:22981
# La línea que revienta es `require("jiti")` dentro de
# `loadConfigFromFile()` (@prisma/config 6.12.0), y `jiti` vive en el nivel
# superior de node_modules, NO dentro de @prisma. El standalone de Next sólo
# rastrea lo que importa el BUNDLE de la app, así que no lleva ni `prisma` ni
# `jiti`: se copian explícitamente los 6 paquetes de @prisma y `jiti`.
# Cierre verificado sobre package-lock.json (9 nodos, 0 huérfanos):
#   prisma                    -> @prisma/config, @prisma/engines
#   @prisma/config            -> jiti
#   @prisma/engines           -> @prisma/debug, @prisma/engines-version,
#                                @prisma/fetch-engine, @prisma/get-platform
#   @prisma/fetch-engine      -> @prisma/debug, @prisma/engines-version, @prisma/get-platform
#   @prisma/get-platform      -> @prisma/debug
#   @prisma/debug, @prisma/engines-version, jiti -> sin dependencias
# (`typescript` es peer OPCIONAL: el runner ya lo trae desde el standalone;
#  sin `prisma.config.ts` en la imagen, jiti ni siquiera llega a compilar TS.)
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/@prisma/config ./node_modules/@prisma/config
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/@prisma/debug ./node_modules/@prisma/debug
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/@prisma/engines ./node_modules/@prisma/engines
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/@prisma/engines-version ./node_modules/@prisma/engines-version
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/@prisma/fetch-engine ./node_modules/@prisma/fetch-engine
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/@prisma/get-platform ./node_modules/@prisma/get-platform
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/jiti ./node_modules/jiti

# `@prisma/client` lo aporta el standalone (lo importa la app en runtime), pero si
# el tracer lo dejase fuera el healthcheck no podría leer las tablas. Se copia
# desde el builder para que el runner nunca dependa de esa suposición.
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/@prisma/client ./node_modules/@prisma/client

# Ω BÓVEDA B2G: /api/b2g/generate-offer lee placsp_harvested_tenders.json con `fs`
# en tiempo de petición. `outputFileTracingExcludes` (next.config.ts) excluye
# ./src/data/**/* del trazado standalone por anti-bloat, así que el fichero NO
# entra por el bundle: se copia explícitamente o el endpoint responde 404
# TENDERS_VAULT_MISSING en producción con el árbol local perfecto.
COPY --from=builder --chown=nextjs:nodejs /app/src/data/b2g ./src/data/b2g

# Ω DESPLIEGUE DE MIGRACIONES EXPLÍCITO (fail-closed).
# `npm run db:migrate:production` debe ser ejecutable desde la terminal de
# Coolify para aplicar `20261211180000_add_audit_event_consent_dsar`. Sólo viaja
# este script y su única dependencia (lib/migration-signatures.cjs): el resto de
# scripts/ sigue fuera de la imagen.
COPY --from=builder --chown=nextjs:nodejs /app/scripts/deploy_production_migrations.cjs ./scripts/deploy_production_migrations.cjs
COPY --from=builder --chown=nextjs:nodejs /app/scripts/lib/migration-signatures.cjs ./scripts/lib/migration-signatures.cjs

COPY --chown=nextjs:nodejs docker-entrypoint.cjs ./docker-entrypoint.cjs

USER nextjs

EXPOSE 3000

CMD ["node", "docker-entrypoint.cjs"]

