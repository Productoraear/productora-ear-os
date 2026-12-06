$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
Set-Location 'D:\EAR_OS_V2\EAR_OS_V2'

$UtcNow = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
$utf8NoBom = [System.Text.UTF8Encoding]::new($false)
$BaseUrl = 'https://www.productoraear.com'

Write-Host "`n==========================================================" -ForegroundColor Cyan
Write-Host ("  EAR OS - MEGA SCRIPT NIVEL 5 - TIER-1 v13 ({0})" -f $UtcNow) -ForegroundColor Cyan
Write-Host "  MODO AUTOCURACION G05 + SELLO GIT + SONDA LIVE (0 TOKENS)" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

$LocalRes = @()
$LiveRes = @()
$CtaAutopsy = @()
$LocalFails = 0
$LiveFails = 0

function Add-Local($Name, $Ok, $Detail) {
    if (-not $Ok) { $script:LocalFails++ }
    $st = if ($Ok) { 'PASS' } else { 'FAIL' }
    $col = if ($Ok) { 'Green' } else { 'Red' }
    Write-Host ("[{0}] {1,-30} -> {2}" -f $st, $Name, $Detail) -ForegroundColor $col
    $script:LocalRes += [PSCustomObject]@{ Bloque = $Name; Estado = $st; Detalle = $Detail }
}

function Add-Live($Name, $Ok, $Detail) {
    if (-not $Ok) { $script:LiveFails++ }
    $st = if ($Ok) { 'PASS' } else { 'FAIL' }
    $col = if ($Ok) { 'Green' } else { 'Red' }
    Write-Host ("[{0}] {1,-30} -> {2}" -f $st, $Name, $Detail) -ForegroundColor $col
    $script:LiveRes += [PSCustomObject]@{ Sonda = $Name; Estado = $st; Detalle = $Detail }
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

$hooksPath = (git config core.hooksPath 2>$null).Trim()
$govOk = (Test-Path 'docs\CONSTITUCION_SUPREMA_TIER1.md') -and ($hooksPath -eq '.githooks')
Add-Local 'GOV_CONSTITUCION_Y_HOOKS' $govOk ("Constitucion={0} | hooksPath={1}" -f (Test-Path 'docs\CONSTITUCION_SUPREMA_TIER1.md'), $hooksPath)

# 2. AUTOCURACION QUIRURGICA DE G05_HERO_TOP_PADDING
Write-Host "`n>>> Comprobando despeje G05_HERO_TOP_PADDING en src/app/page.tsx..." -ForegroundColor Cyan
$healOut = node scripts\_heal_g05_padding.cjs 2>&1
foreach ($hl in $healOut) { Write-Host ("   {0}" -f $hl) -ForegroundColor Yellow }

# 3. COMPUERTAS DURAS LOCALES
Run-Gate 'LOCAL_AUDIT_SSOT' 'npm run audit:ssot' | Out-Null
Run-Gate 'LOCAL_TSC_NOEMIT' 'node ./node_modules/typescript/bin/tsc --noEmit' | Out-Null
Run-Gate 'LOCAL_VERIFY_PRICING' 'npm run verify:pricing' | Out-Null
Run-Gate 'LOCAL_VERIFY_CALCULADORA' 'npm run verify:calculadora' | Out-Null
Run-Gate 'LOCAL_CLS_BUDGET' 'npm run audit:cls-budget' | Out-Null
Run-Gate 'LOCAL_OMEGA_ROJO' 'npm run audit:omega-rojo' | Out-Null
Run-Gate 'LOCAL_ADMIN_BACKEND_STRICT' 'node ./node_modules/tsx/dist/cli.mjs scripts/audit_admin_backend_map.ts --strict' | Out-Null
$ctaCode = Run-Gate 'LOCAL_CTA_TRACE_MATRIX' 'node ./node_modules/tsx/dist/cli.mjs scripts/audit_cta_trace_matrix.ts'

if ($ctaCode -ne 0 -and (Test-Path 'scripts\_autopsia_cta.cjs')) {
    $jsonReport = node scripts\_autopsia_cta.cjs 2>&1
    foreach ($ln in $jsonReport) {
        Write-Host ("   {0}" -f $ln) -ForegroundColor DarkYellow
        $CtaAutopsy += "$ln"
    }
}

# 4. AUTO-COMMIT Y AUTO-PUSH SI LOCAL = 0 FAIL (ACTIVA .githooks)
$dirty = @(git status --porcelain 2>$null)
if ($LocalFails -eq 0 -and $dirty.Count -gt 0) {
    Write-Host ("`n>>> LOCAL=VERDE (0 FAIL). Sellando {0} archivo(s) en Git..." -f $dirty.Count) -ForegroundColor Cyan
    git add docs/ AGENTS.md .clinerules .githooks/ scripts/ src/app/page.tsx 2>$null
    $staged = git diff --cached --name-only
    if ($staged) {
        git commit -m "fix(home): restore G05 hero top padding and seal Tier-1 governance"
        if ($LASTEXITCODE -eq 0) {
            git push origin main
            if ($LASTEXITCODE -eq 0) {
                Write-Host "[OK] Commit y push a origin/main completados con hooks activos." -ForegroundColor Green
            }
        }
    }
} elseif ($LocalFails -gt 0) {
    Write-Host ("[HOLD] Push detenido por {0} FAIL local(es)." -f $LocalFails) -ForegroundColor Yellow
}

# 5. SONDAS LIVE EN PRODUCCION
$HeadSha = (git rev-parse HEAD 2>$null).Trim()
$headShort = if ($HeadSha.Length -ge 8) { $HeadSha.Substring(0, 8) } else { $HeadSha }

Write-Host ("`n>>> Sondas LIVE sobre {0}..." -f $BaseUrl) -ForegroundColor Cyan
try {
    $health = Invoke-RestMethod -Uri ("{0}/api/health" -f $BaseUrl) -TimeoutSec 12
    $prodSha = "{0}" -f $health.buildSha
    $prodShort = if ($prodSha.Length -ge 8) { $prodSha.Substring(0, 8) } else { $prodSha }
    $freshNote = if ($prodSha -eq $HeadSha) { 'Sincronizado' } else { 'Rebuild en curso en Coolify' }
    Add-Live 'LIVE_FRESHNESS' ($prodSha -eq $HeadSha) ("Prod={0} vs HEAD={1} ({2})" -f $prodShort, $headShort, $freshNote)
} catch {
    Add-Live 'LIVE_FRESHNESS' $false 'Error consultando /api/health'
}

foreach ($route in @('/', '/afiliados', '/profesionales', '/mariachis', '/vimume', '/seating-planner', '/cotizador')) {
    try {
        $r = Invoke-WebRequest -Uri ("{0}{1}" -f $BaseUrl, $route) -UseBasicParsing -TimeoutSec 15
        $soft404 = $r.Content -match '<title[^>]*>[^<]*\b404\b'
        Add-Live ("HTTP {0}" -f $route) (($r.StatusCode -eq 200) -and (-not $soft404)) ("HTTP {0} | Bytes={1}" -f $r.StatusCode, $r.Content.Length)
    } catch {
        Add-Live ("HTTP {0}" -f $route) $false 'Error HTTP'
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
        $sc = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { 0 }
        Add-Live ("SEC {0}" -f $ep) ($sc -in @(401, 403, 405)) ("Bloqueado HTTP {0}" -f $sc)
    }
}

# 6. ACTA DUAL V13 + PORTAPAPELES
$VLoc = if ($LocalFails -eq 0) { 'VERDE (0 FAIL)' } else { "ROJO ({0} FAIL)" -f $LocalFails }
$VLiv = if ($LiveFails -eq 0) { 'VERDE (0 FAIL)' } else { "ROJO ({0} FAIL)" -f $LiveFails }

$lines = @(
    '# ACTA DUAL AUTONOMA NIVEL 5 - TIER-1 v13',
    ("- **Fecha UTC:** {0}" -f $UtcNow),
    ("- **HEAD:** ``{0}``" -f $HeadSha),
    ("- **Veredicto LOCAL:** {0}" -f $VLoc),
    ("- **Veredicto LIVE:** {0}" -f $VLiv),
    ("- **Autocuracion G05:** {0}" -f ($healOut -join ' | ')),
    '',
    '## 1. Compuertas Locales',
    '| Bloque | Estado | Detalle |',
    '| --- | --- | --- |'
)
foreach ($x in $LocalRes) { $lines += ("| ``{0}`` | **{1}** | {2} |" -f $x.Bloque, $x.Estado, $x.Detalle) }

if ($CtaAutopsy.Count -gt 0) {
    $lines += @('', '## 2. Detalle Residual OMEGA-CTA')
    foreach ($ca in $CtaAutopsy) { $lines += ("- {0}" -f $ca) }
}

$lines += @('', '## 3. Sondas Live', '| Sonda | Estado | Detalle |', '| --- | --- | --- |')
foreach ($x in $LiveRes) { $lines += ("| ``{0}`` | **{1}** | {2} |" -f $x.Sonda, $x.Estado, $x.Detalle) }

$md = $lines -join "`n"
[System.IO.File]::WriteAllText((Join-Path (Get-Location) 'docs\ACTA_DUAL_TIER1_v13.md'), $md, $utf8NoBom)
$md | Set-Clipboard

Write-Host "`n==========================================================" -ForegroundColor Yellow
Write-Host ("  RESUMEN v13: LOCAL={0} | LIVE={1}" -f $VLoc, $VLiv) -ForegroundColor Yellow
Write-Host "  Acta guardada en docs\ACTA_DUAL_TIER1_v13.md y copiada (Ctrl + V)." -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Yellow