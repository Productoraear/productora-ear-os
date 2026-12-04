# CLAUDE.md — EAR OS v13.0 S-CLASS KERNEL (SDD-5)
# BASE: D:\EAR_OS_V2\EAR_OS_V2 | CENTRALITA SSOT: +34 693 693 048 (wa.me/34693693048)

@AGENTS.md
@.antigravity/CONSTITUTION.md

## CONSTITUTION & GOVERNANCE
- Role: Obrero (Cline/Claude). Tripartite: CEO (Edwin Agudelo) ↔ Arquitecto ↔ Obrero.
- `worker_may_self_approve: false` (.antigravity/ARCHITECT_APPROVAL.json).
- SSOT: `src/lib/ear-os-ssot.ts` SHA-256 lock (`npm run audit:ssot`). Edit forbidden.
- Gravitational Core: All funnels (Tunnel A/B, /cotizador, /seating-planner) -> Centralita (+34 693 693 048).

## FINANCIAL & LEGAL INVARIANTS (MONEY/LAW PATH)
- Zero-Float: Integer cents only -> `Math.round(totalCents * pct)`.
- Deposits: Edwin Agudelo = 50% total | Third-party roster = 100.00 €.
- Split 80/10/10: 80% talent, 10% EAR OS canon, 10% VIMUME fund.
- B2G Public Law: Art. 118 LCSP <= 14,250.00 € max. DIR3 + FACe mandatory.
- Acoustics: 12 W/pax, < 75 dB SPL (Ley 37/2003 Ruido).

## ARCHITECTURE & CRYPTOGRAPHIC GUARDS
- Proxy: `src/proxy.ts` (Next.js 16 standalone). RBAC 307 on `/admin/*`, 301 canonicals.
- n8n Bridge: `/api/webhooks/n8n/workflow-intake` & `/api/webhooks/n8n-dispatch`.
  * HMAC-SHA256(timestamp.body) required, window < 300s. Fail-closed: 401/503.
  * Env: `EAR_OS_API_URL`, `N8N_DISPATCH_SECRET`.
- CEO MCP (`scripts/mcp_ceo_server.ts`):
  * Read-only: `mcp_consultar_ventas_ledger`, `mcp_consultar_bloqueos_agenda`, `mcp_sonda_centralita`.
  * 8 mutation tools blocked. PII phone full mask (never leak '048').
- Local AI (`scripts/local_ai/`): Ollama (:11434), microservice (:11435), fallback <100ms.

## MANDATORY GATE BARRICADE (Exit Code 0 Required)
```bash
node ./node_modules/typescript/bin/tsc --noEmit   # G1: Strict Types (0 'any' in money path)
npm run audit:ssot                                # G2: SSOT Hash Lock (Zone Zero)
npm run verify:pricing                            # G3: Pricing Engine Integrity
node scripts/verify_commercial_deposit_suture.cjs # G4: Commercial Suture (50% vs 100€)
npm run verify:ceo-mcp                            # G5: MCP CEO Tool Guards & Masks
npm run verify:n8n-env && npm run probe:n8n-hmac  # G6: n8n Cryptographic Contract