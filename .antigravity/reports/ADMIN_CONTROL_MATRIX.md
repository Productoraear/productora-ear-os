# MATRIZ DE TRAZABILIDAD — /admin/control

> Emitido por `scripts/audit_admin_control_forensics.cjs` (modo estricto).

## UI /admin/control → Endpoint

| UI | Endpoint | Verbo | Guard | Bearer cliente | Veredicto |
| --- | --- | --- | --- | --- | --- |
| src/app/(admin)/admin/control/ControlDashboard.tsx | /api/admin/affiliates | GET+PATCH+POST+DELETE | requireAdmin | SÍ | ✅ VERIFICADO |
| src/app/(admin)/admin/control/ControlDashboard.tsx | /api/admin/artists | GET+PATCH | requireAdmin | SÍ | ✅ VERIFICADO |
| src/app/(admin)/admin/control/ControlDashboard.tsx | /api/admin/automation-config | GET+PATCH | requireAdmin | SÍ | ✅ VERIFICADO |
| src/app/(admin)/admin/control/ControlDashboard.tsx | /api/admin/fleet | GET+PATCH+POST | requireAdmin | SÍ | ✅ VERIFICADO |
| src/app/(admin)/admin/control/ControlDashboard.tsx | /api/admin/providers | GET | requireAdmin | SÍ | ✅ VERIFICADO |
| src/app/(admin)/admin/control/ControlDashboard.tsx | /api/admin/therapists | GET+PATCH+POST | requireAdmin | SÍ | ✅ VERIFICADO |
| src/app/(admin)/admin/control/ControlDashboard.tsx | /api/admin/treasury | GET+POST | requireAdmin | SÍ | ✅ VERIFICADO |
| src/app/(admin)/admin/control/tabs/AfiliadosTab.tsx | /api/admin/affiliates | GET+PATCH+POST+DELETE | requireAdmin | SÍ | ✅ VERIFICADO |
| src/app/(admin)/admin/control/tabs/ArtistasTab.tsx | /api/admin/artists | GET+PATCH | requireAdmin | SÍ | ✅ VERIFICADO |
| src/app/(admin)/admin/control/tabs/FlotaTab.tsx | /api/admin/fleet | GET+PATCH+POST | requireAdmin | SÍ | ✅ VERIFICADO |
| src/app/(admin)/admin/control/tabs/ProveedoresTab.tsx | /api/admin/providers | GET | requireAdmin | SÍ | ✅ VERIFICADO |
| src/app/(admin)/admin/control/tabs/TerapeutasTab.tsx | /api/admin/therapists | GET+PATCH+POST | requireAdmin | SÍ | ✅ VERIFICADO |
| src/app/(admin)/admin/control/tabs/TesoreriaTab.tsx | /api/admin/treasury | GET+POST | requireAdmin | SÍ | ✅ VERIFICADO |

## API /api/admin/*

| Ruta | Verbos | Guard | Zod | Escribe |
| --- | --- | --- | --- | --- |
| affiliates/attribution/route.ts | POST | requireAdmin | no | no |
| affiliates/broadcast/route.ts | POST | requireAdmin | sí | sí |
| affiliates/clawbacks/route.ts | GET+POST | requireAdmin | no | no |
| affiliates/copilot/route.ts | POST | requireAdmin | sí | sí |
| affiliates/deals/route.ts | GET+POST | requireAdmin | no | sí |
| affiliates/export/route.ts | GET | requireAdmin | sí | no |
| affiliates/import/route.ts | POST | requireAdmin | sí | no |
| affiliates/lifecycle/route.ts | POST | requireAdmin | sí | no |
| affiliates/payout-batches/route.ts | GET+POST | requireAdmin | no | no |
| affiliates/pro/route.ts | GET+POST | requireAdmin | no | no |
| affiliates/route.ts | GET+PATCH+POST+DELETE | requireAdmin | sí | sí |
| affiliates/vendors/route.ts | GET+POST | requireAdmin | no | no |
| agents/capability-override/route.ts | GET+POST | requireAdmin | sí | no |
| artists/route.ts | GET+PATCH | requireAdmin | sí | sí |
| automation-config/route.ts | GET+PATCH | requireAdmin | sí | no |
| cockpit/route.ts | GET | requireAdmin | no | no |
| compile-intent/route.ts | POST+GET | requireAdmin | sí | no |
| compiler/connectors/route.ts | GET+POST | requireAdmin | sí | no |
| compiler/fsm/route.ts | GET+POST | requireAdmin | sí | no |
| compiler/seal/route.ts | GET+POST | requireAdmin | sí | no |
| demand-map/route.ts | GET | requireAdmin | sí | no |
| diagnostics/route.ts | GET | requireAdmin | no | no |
| dispatch/lock/route.ts | POST+DELETE | requireAdmin | sí | no |
| dispatch/route.ts | GET | requireAdmin | no | no |
| editorial/route.ts | GET+POST+PATCH+DELETE | requireAdmin | no | no |
| edwin-galeria/route.ts | GET+POST | requireAdmin | sí | no |
| fleet/route.ts | GET+PATCH+POST | requireAdmin | sí | sí |
| gpu-status/route.ts | GET+POST | requireAdmin | sí | no |
| home-acts/route.ts | GET+PATCH | requireAdmin | sí | no |
| infrastructure/dual-engine/route.ts | GET | requireAdmin | sí | no |
| legal/route.ts | GET+POST | requireAdmin | sí | no |
| managed-vendors/route.ts | GET+POST | requireAdmin | sí | sí |
| media/route.ts | GET+POST+DELETE | requireAdmin | sí | no |
| mobile-studio/config/route.ts | GET+POST | requireAdmin | sí | no |
| ollama-shield/route.ts | GET+POST | requireAdmin | sí | no |
| oracle/dispatch-n8n/route.ts | POST | requireAdmin | sí | no |
| oraculo/approve/route.ts | POST | requireAdmin | sí | no |
| proveedores/[slug]/fields/route.ts | GET+PUT | requireAdmin | sí | no |
| providers/route.ts | GET | requireAdmin | sí | no |
| providers/toggle-visibility/route.ts | GET+POST | requireAdmin | sí | no |
| route-governance/route.ts | GET+POST | requireAdmin | sí | no |
| sentinel/route.ts | GET+POST | requireAdmin | sí | no |
| session/route.ts | POST+DELETE+GET | requireAdmin | no | no |
| skills/route.ts | GET+POST | requireAdmin | sí | no |
| sysinfo/route.ts | GET | requireAdmin | sí | no |
| system/run-script/route.ts | POST | requireAdmin | sí | no |
| tasks/inject/route.ts | GET+POST | requireAdmin | sí | no |
| telemetry/route.ts | GET | requireAdmin | sí | no |
| therapists/route.ts | GET+PATCH+POST | requireAdmin | sí | sí |
| treasury/route.ts | GET+POST | requireAdmin | sí | sí |
| trojan-progress/route.ts | GET | requireAdmin | no | no |
| vampire-telemetry/route.ts | GET | requireAdmin | sí | no |
| vareno-config/route.ts | GET+PATCH | requireAdmin | no | no |
| video-factory/fasth3/generate/route.ts | POST+GET | requireAdmin | sí | no |
| video-factory/fasth3/outputs/route.ts | GET | SIN GUARD | no | no |
| video-factory/generate/route.ts | POST | requireAdmin | sí | no |
| video-factory/local-audio/route.ts | GET | requireAdmin | sí | no |
| video-factory/media/presets/route.ts | GET | requireAdmin | sí | no |
| video-factory/media/stream/route.ts | GET | requireAdmin | no | no |

## Server Actions

| Acción | Guard | Escribe |
| --- | --- | --- |
| admin-provider-profile.ts | requireAdmin | no |
| admin-providers.ts | requireAdmin | sí |
| affiliateActions.ts | SIN GUARD | sí |
| affiliateV2Actions.ts | requireAdmin | sí |
| artistStudioActions.ts | SIN GUARD | sí |
| contractSignActions.ts | SIN GUARD | sí |
| mariachiNetworkActions.ts | SIN GUARD | sí |
| portal-provider-actions.ts | requireAdmin | no |
| smartLockActions.ts | SIN GUARD | sí |
| spaceActions.ts | SIN GUARD | sí |
| stripeConnectActions.ts | SIN GUARD | sí |
| vendorAuthActions.ts | SIN GUARD | sí |

**RESUMEN**: 13 enlaces UI→API en /admin/control · 0 fachadas/401 · 59 endpoints mapeados.
