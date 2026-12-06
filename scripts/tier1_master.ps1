$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
Set-Location 'D:\EAR_OS_V2\EAR_OS_V2'

$UtcNow = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
$BaseUrl = 'https://www.productoraear.com'

Write-Host "`n==========================================================" -ForegroundColor Cyan
Write-Host ("  EAR OS - MEGA SCRIPT NIVEL 5 TIER-1 ({0})" -f $UtcNow) -ForegroundColor Cyan
Write-Host "  0 TOKENS · CERO CORCHETES · SELLO GIT + SONDA LIVE" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

$LocalRes = @()
$LiveRes = @()
$LocalFails = 0
$LiveFails = 0

function Add-Local($Name, $Ok, $Detail) {
    if (-not $Ok) { $script:LocalFails++ }
    $st = if ($Ok) { 'PASS' } else { 'FAIL' }
    $col = if ($Ok) { 'Green' } else { 'Red' }
    Write-Host ("{0,-4} | {1,-30} -> {2}" -f $st, $Name, $Detail) -ForegroundColor $col
    $obj = New-Object PSObject -Property @{ Bloque = $Name; Estado = $st; Detalle = $Detail }
    $script:LocalRes += $obj
    $script:LocalRes += (New-Object PSObject -Property @{ Bloque = $Name; Estado = $st; Detalle = $Detail })
}

function Add-Live($Name, $Ok, $Detail) {
    if (-not $Ok) { $script:LiveFails++ }
    $st = if ($Ok) { 'PASS' } else { 'FAIL' }
    $col = if ($Ok) { 'Green' } else { 'Red' }
    Write-Host ("{0,-4} | {1,-30} -> {2}" -f $st, $Name, $Detail) -ForegroundColor $col
    $obj = New-Object PSObject -Property @{ Sonda = $Name; Estado = $st; Detalle = $Detail }
    $script:LiveRes += $obj
    $script:LiveRes += (New-Object PSObject -Property @{ Sonda = $Name; Estado = $st; Detalle = $Detail })
}

function Run-Gate($Name, $Cmd) {
    Write-Host ("`n>>> {0}..." -f $Name) -ForegroundColor Cyan
    $out = cmd /c ("{0} 2>&1" -f $Cmd)
    $code = $LASTEXITCODE
    $tail = ($out | Select-Object -Last 1)
    Add-Local $Name ($code -eq 0) ("Exit={0} | {1}" -f $code, $tail)
    return $code
}

# 1. CENTINELA 300s + GOBERNANZA
$sentinelFile = 'scripts\enterprise_sentinel_daemon.cjs'
if (Test-Path $sentinelFile) {
    $running = Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
               Where-Object { $_.CommandLine -like '*enterprise_sentinel_daemon.cjs*' }
    if (-not $running) {
        Start-Process -FilePath 'node' -ArgumentList $sentinelFile -WorkingDirectory (Get-Location).Path -WindowStyle Hidden
        Add-Local 'AUTO_SENTINEL_DAEMON' $true 'Arrancado en segundo plano (300s)'
    } else {
        Add-Local 'AUTO_SENTINEL_DAEMON' $true ("Activo (PID {0})" -f $running.ProcessId)
    }
} else {
    Add-Local 'AUTO_SENTINEL_DAEMON' $false 'Falta scripts/enterprise_sentinel_daemon.cjs'
}
Write-Host "`n==========================================================" -ForegroundColor Cyan
Write-Host ("  EAR OS - MEGA SCRIPT NIVEL 5 TIER-1 ({0})" -f $UtcNow) -ForegroundColor Cyan
Write-Host "  SONDA COOLIFY 504 + 8 GATES LOCALES + SONDAS LIVE" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

# 1. GOBERNANZA + HOOKS + MAPA OBSIDIAN
$hooksPath = ((cmd /c 'git config core.hooksPath 2>nul') | Out-String).Trim()
$preLine1 = if (Test-Path '.githooks\pre-commit') { (Get-Content '.githooks\pre-commit' -TotalCount 1) } else { '' }
$hasConst = Test-Path 'docs\CONSTITUCION_SUPREMA_TIER1.md'
$preText = if (Test-Path '.githooks\pre-commit') { Get-Content '.githooks\pre-commit' -Raw } else { '' }
$shebangOk = $preText -match '^#!/bin/sh'
Add-Local 'GOV_CONSTITUCION_Y_HOOKS' ($hasConst -and $hooksPath -eq '.githooks' -and $shebangOk) ("Const={0} | hooks={1} | sh={2}" -f $hasConst, $hooksPath, $shebangOk)
$hasMap = Test-Path 'docs\EAR_OS_OBSIDIAN_MAP.html'
Add-Local 'GOV_HOOKS_SH_Y_MAPA' ($hasConst -and $hooksPath -eq '.githooks' -and $preLine1 -eq '#!/bin/sh' -and $hasMap) ("hooks={0} | sh={1} | mapa={2}" -f $hooksPath, ($preLine1 -eq '#!/bin/sh'), $hasMap)

$HeadSha = ((cmd /c 'git rev-parse HEAD') | Out-String).Trim()
$OrigSha = ((cmd /c 'git rev-parse origin/main') | Out-String).Trim()
$headShort = if ($HeadSha.Length -ge 8) { $HeadSha.Substring(0,8) } else { $HeadSha }
$origShort = if ($OrigSha.Length -ge 8) { $OrigSha.Substring(0,8) } else { $OrigSha }
Add-Local 'GIT_REMOTO_SIN_COLISION' ($HeadSha -eq $OrigSha) ("HEAD={0} vs origin={1}" -f $headShort, $origShort)

# 2. LAS 8 COMPUERTAS DURAS TIER-1
Run-Gate 'LOCAL_AUDIT_SSOT' 'npm run audit:ssot' | Out-Null
Run-Gate 'LOCAL_TSC_NOEMIT' 'node ./node_modules/typescript/bin/tsc --noEmit' | Out-Null
Run-Gate 'LOCAL_VERIFY_PRICING' 'npm run verify:pricing' | Out-Null
Run-Gate 'LOCAL_VERIFY_CALCULADORA' 'npm run verify:calculadora' | Out-Null
Run-Gate 'LOCAL_CLS_BUDGET' 'npm run audit:cls-budget' | Out-Null
Run-Gate 'LOCAL_OMEGA_ROJO' 'npm run audit:omega-rojo' | Out-Null
Run-Gate 'LOCAL_ADMIN_BACKEND_STRICT' 'node ./node_modules/tsx/dist/cli.mjs scripts/audit_admin_backend_map.ts --strict' | Out-Null
Run-Gate 'LOCAL_CTA_TRACE_MATRIX' 'node ./node_modules/tsx/dist/cli.mjs scripts/audit_cta_trace_matrix.ts' | Out-Null
Run-Gate 'LOCAL_AUDIT_SSOT' 'npm run audit:ssot'
Run-Gate 'LOCAL_TSC_NOEMIT' 'node ./node_modules/typescript/bin/tsc --noEmit'
Run-Gate 'LOCAL_VERIFY_PRICING' 'npm run verify:pricing'
Run-Gate 'LOCAL_VERIFY_CALCULADORA' 'npm run verify:calculadora'
Run-Gate 'LOCAL_CLS_BUDGET' 'npm run audit:cls-budget'
Run-Gate 'LOCAL_OMEGA_ROJO' 'npm run audit:omega-rojo'
Run-Gate 'LOCAL_ADMIN_BACKEND_STRICT' 'node ./node_modules/tsx/dist/cli.mjs scripts/audit_admin_backend_map.ts --strict'
Run-Gate 'LOCAL_CTA_TRACE_MATRIX' 'node ./node_modules/tsx/dist/cli.mjs scripts/audit_cta_trace_matrix.ts'

# 3. SELLO Y PUSH REAL SOLO SI LOCAL = 0 FAIL
if ($LocalFails -eq 0) {
    $dirty = @(cmd /c 'git status --porcelain 2>nul')
    if ($dirty.Count -gt 0) {
        Write-Host ("`n>>> {0} cambio(s) locales detectados. Sellando en Git..." -f $dirty.Count) -ForegroundColor Cyan
        cmd /c 'git add docs/CONSTITUCION_SUPREMA_TIER1.md docs/ACTA_DUAL_TIER1.md AGENTS.md .clinerules .githooks/ scripts/tier1_constitution_guard.ps1 scripts/tier1_master.ps1 src/app/page.tsx 2>nul' | Out-Null
        $staged = @(cmd /c 'git diff --cached --name-only')
        if ($staged.Count -gt 0) {
            $cOut = cmd /c 'git commit -m "chore(tier1): seal constitution, sh hooks and clean master audit" 2>&1'
            $cExit = $LASTEXITCODE
            Add-Local 'GIT_AUTO_COMMIT' ($cExit -eq 0) ("Exit={0} | {1}" -f $cExit, ($cOut | Select-Object -Last 1))
        } else {
            Add-Local 'GIT_AUTO_COMMIT' $true ("Sin archivos pendientes en lista blanca ({0} fuera de lista)" -f $dirty.Count)
        }
    }

    $HeadPost = ((cmd /c 'git rev-parse HEAD') | Out-String).Trim()
    $OrigPost = ((cmd /c 'git rev-parse origin/main') | Out-String).Trim()
    if ($HeadPost -ne $OrigPost) {
        Write-Host "`n>>> Subiendo a origin/main..." -ForegroundColor Cyan
        $pOut = cmd /c 'git push origin main 2>&1'
        $pExit = $LASTEXITCODE
        Add-Local 'GIT_AUTO_PUSH' ($pExit -eq 0) ("Exit={0} | {1}" -f $pExit, ($pOut | Select-Object -Last 1))
    } else {
        Add-Local 'GIT_HEAD_VS_ORIGIN' $true ("Sincronizado ({0})" -f $HeadPost.Substring(0,8))
    }
} else {
    Add-Local 'GIT_SYNC_GATE' $false ("Bloqueado por {0} FAIL local(es)" -f $LocalFails)
# 3. SONDA COOLIFY VPS (82.29.179.172:8000) + HEALTH LIVE
Write-Host "`n>>> Sondas VPS Coolify y Produccion..." -ForegroundColor Cyan
try {
    $tcp = Test-NetConnection -ComputerName '82.29.179.172' -Port 8000 -WarningAction SilentlyContinue
    Add-Live 'VPS_COOLIFY_PORT_8000' ($tcp.TcpTestSucceeded) ("Puerto 8000={0}" -f $tcp.TcpTestSucceeded)
} catch {
    Add-Live 'VPS_COOLIFY_PORT_8000' $false 'Sin respuesta TCP'
}

# 4. SONDAS LIVE EN PRODUCCION
$HeadSha = ((cmd /c 'git rev-parse HEAD') | Out-String).Trim()
$headShort = if ($HeadSha.Length -ge 8) { $HeadSha.Substring(0, 8) } else { $HeadSha }

Write-Host ("`n>>> Sondas LIVE sobre {0}..." -f $BaseUrl) -ForegroundColor Cyan
$prodSha = ''
for ($try = 1; $try -le 3; $try++) {
    try {
        $health = Invoke-RestMethod -Uri ("{0}/api/health" -f $BaseUrl) -TimeoutSec 12
        $prodSha = "{0}" -f $health.buildSha
        if ($prodSha -eq $HeadSha) { break }
    } catch { }
    if ($try -lt 3) { Start-Sleep -Seconds 5 }
}
$prodShort = if ($prodSha.Length -ge 8) { $prodSha.Substring(0, 8) } else { $prodSha }
$freshNote = if ($prodSha -eq $HeadSha) { 'Sincronizado' } else { 'Rebuild pendiente/en curso en Coolify' }
Add-Live 'LIVE_FRESHNESS' ($prodSha -eq $HeadSha) ("Prod={0} vs HEAD={1} ({2})" -f $prodShort, $headShort, $freshNote)
$healthOk = $false
try {
    $h = Invoke-RestMethod -Uri ("{0}/api/health" -f $BaseUrl) -TimeoutSec 12
    $prodSha = "{0}" -f $h.buildSha
    $healthOk = $true
} catch { }

foreach ($route in @('/', '/afiliados', '/profesionales', '/mariachis', '/vimume', '/seating-planner', '/cotizador')) {
$prodShort = if ($prodSha.Length -ge 8) { $prodSha.Substring(0,8) } else { $prodSha }
$fresh = ($healthOk -and $prodSha -eq $HeadSha)
$note = if (-not $healthOk) { 'Timeout/Error /api/health' } elseif ($fresh) { 'Desplegado y sincronizado' } else { 'Sigue en build previo (revisar Coolify)' }
Add-Live 'LIVE_FRESHNESS' $fresh ("Prod={0} vs HEAD={1} ({2})" -f $prodShort, $headShort, $note)

foreach ($route in @('/', '/mariachis', '/artistas', '/vimume', '/academia', '/cotizador', '/seating-planner', '/afiliados', '/profesionales')) {
    try {
        $r = Invoke-WebRequest -Uri ("{0}{1}" -f $BaseUrl, $route) -UseBasicParsing -TimeoutSec 15
        $soft404 = $r.Content -match '<title[^>]*>[^<]*\b404\b'
        Add-Live ("HTTP {0}" -f $route) (($r.StatusCode -eq 200) -and (-not $soft404)) ("HTTP {0} | Bytes={1}" -f $r.StatusCode, $r.Content.Length)
    } catch {
        Add-Live ("HTTP {0}" -f $route) $false 'Error HTTP'
        Add-Live ("HTTP {0}" -f $route) $false 'Error HTTP o Timeout'
    }
}

try {
    $cb = Invoke-WebRequest -Uri ("{0}/api/legal/contrato-blindado" -f $BaseUrl) -UseBasicParsing -TimeoutSec 15
    Add-Live 'LIVE /api/legal/contrato-blindado' ($cb.StatusCode -eq 200) ("HTTP {0} | Bytes={1}" -f $cb.StatusCode, $cb.Content.Length)
} catch {
    Add-Live 'LIVE /api/legal/contrato-blindado' $false 'No disponible en produccion'
}

foreach ($ep in @('/api/admin/media', '/api/admin/legal', '/api/admin/affiliates', '/api/admin/system/run-script')) {
    try {
        $resp = Invoke-WebRequest -Uri ("{0}{1}" -f $BaseUrl, $ep) -UseBasicParsing -TimeoutSec 10
        Add-Live ("SEC {0}" -f $ep) $false ("EXPUESTO HTTP {0}" -f $resp.StatusCode)
    } catch {
        $sc = 0
        if ($_.Exception.Response) { $sc = $_.Exception.Response.StatusCode.value__ }
        Add-Live ("SEC {0}" -f $ep) ($sc -in @(401, 403, 405)) ("Bloqueado HTTP {0}" -f $sc)
    }
}

# 5. ACTA DUAL + PORTAPAPELES
# 4. ACTA DUAL + PORTAPAPELES
$VLoc = if ($LocalFails -eq 0) { 'VERDE (0 FAIL)' } else { "ROJO ({0} FAIL)" -f $LocalFails }
$VLiv = if ($LiveFails -eq 0) { 'VERDE (0 FAIL)' } else { "ROJO ({0} FAIL)" -f $LiveFails }

$lines = @(
    '# ACTA DUAL NIVEL 5 - TIER-1 (MAESTRO)',
    '# ACTA DUAL NIVEL 5 - TIER-1 (DIAGNOSTICO COOLIFY + FASE 4)',
    ("- **Fecha UTC:** {0}" -f $UtcNow),
    ("- **HEAD:** ``{0}``" -f $HeadSha),
    ("- **Veredicto LOCAL:** {0}" -f $VLoc),
    ("- **Veredicto LIVE:** {0}" -f $VLiv),
    '',
    '## 1. Compuertas Locales',
    '| Bloque | Estado | Detalle |',
    '| --- | --- | --- |'
)
foreach ($x in $LocalRes) { $lines += ("| ``{0}`` | **{1}** | {2} |" -f $x.Bloque, $x.Estado, $x.Detalle) }
$lines += @('', '## 2. Sondas Live', '| Sonda | Estado | Detalle |', '| --- | --- | --- |')
$lines += @('', '## 2. Sondas Live y Coolify', '| Sonda | Estado | Detalle |', '| --- | --- | --- |')
foreach ($x in $LiveRes) { $lines += ("| ``{0}`` | **{1}** | {2} |" -f $x.Sonda, $x.Estado, $x.Detalle) }

$md = $lines -join "`n"
$md | Set-Content -Path 'docs\ACTA_DUAL_TIER1.md' -Encoding UTF8
$md | Set-Clipboard

Write-Host "`n==========================================================" -ForegroundColor Yellow
Write-Host ("  RESUMEN MAESTRO: LOCAL={0} | LIVE={1}" -f $VLoc, $VLiv) -ForegroundColor Yellow
Write-Host "  Acta guardada en docs\ACTA_DUAL_TIER1.md y copiada (Ctrl + V)." -ForegroundColor Green
Write-Host ("  RESUMEN: LOCAL={0} | LIVE={1}" -f $VLoc, $VLiv) -ForegroundColor Yellow
Write-Host "  Acta copiada al portapapeles (pulsa Ctrl + V aqui)." -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Yellow
