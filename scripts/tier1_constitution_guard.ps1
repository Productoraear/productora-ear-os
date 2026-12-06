$ErrorActionPreference = 'Stop'
Write-Host "`n[TIER-1 GUARD] Validando Zona Cero + TypeScript + Precios + CLS..." -ForegroundColor Cyan

npm run audit:ssot
if ($LASTEXITCODE -ne 0) { throw "ABORTADO: Violacion de Zona Cero (audit:ssot)" }

node ./node_modules/typescript/bin/tsc --noEmit
if ($LASTEXITCODE -ne 0) { throw "ABORTADO: Errores de TypeScript (tsc --noEmit)" }

npm run verify:pricing
if ($LASTEXITCODE -ne 0) { throw "ABORTADO: Desajuste en formulas de pricing" }

npm run audit:cls-budget
if ($LASTEXITCODE -ne 0) { throw "ABORTADO: Violacion de presupuesto CLS" }

Write-Host "[TIER-1 GUARD] PASS (Exit 0) - Sistema alineado con la Constitucion Suprema." -ForegroundColor Green