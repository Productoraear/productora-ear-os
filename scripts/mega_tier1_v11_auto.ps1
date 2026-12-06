$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
Set-Location 'D:\EAR_OS_V2\EAR_OS_V2'

$UtcNow = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
$utf8NoBom = [System.Text.UTF8Encoding]::new($false)
$BaseUrl = 'https://www.productoraear.com'

Write-Host "`n==========================================================" -ForegroundColor Cyan
Write-Host "  EAR OS - MEGA SCRIPT NIVEL 5 - TIER-1 v11 (RAZONADOR)" -ForegroundColor Cyan
Write-Host "  UTC: $UtcNow | 0 TOKENS | AUTOPSIA NATIVA JSON" -ForegroundColor Cyan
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
    Write-Host "`n>>> $Name..." -ForegroundColor Cyan
    $out = cmd /c "$Cmd 2>&1"
    $code = $LASTEXITCODE
    $tail = ($out | Select-Object -Last 1)
    Add-Local $Name ($code -eq 0) "Exit=$code | $tail"
    return $code
}

# 1. CENTINELA 300s + LOG DE ALERTAS + GOBERNANZA
$sentinelFile = 'scripts\enterprise_sentinel_daemon.cjs'
if (Test-Path $sentinelFile) {
    $running = Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
               Where-Object { $_.CommandLine -like '*enterprise_sentinel_daemon.cjs*' }
    if (-not $running) {
        Start-Process -FilePath 'node' -ArgumentList $sentinelFile -WorkingDirectory (Get-Location).Path -WindowStyle Hidden
        Add-Local 'AUTO_SENTINEL_DAEMON' $true 'Arrancado en segundo plano (300s)'
    } else {
        Add-Local 'AUTO_SENTINEL_DAEMON' $true "Activo (PID $($running.ProcessId))"
    }
} else {
    Add-Local 'AUTO_SENTINEL_DAEMON' $false 'Falta scripts/enterprise_sentinel_daemon.cjs'
}

$alertLog = 'logs\sentinel_alert.log'
if ((Test-Path $alertLog) -and ((Get-Item $alertLog).Length -gt 0)) {
    $lastAlert = (Get-Content $alertLog -Tail 3) -join ' | '
    Write-Host "[WARN] Alertas en sentinel_alert.log: $lastAlert" -ForegroundColor Yellow
} else {
    Write-Host "[OK] sentinel_alert.log limpio (0 alertas)." -ForegroundColor Green
}

$hooksPath = (git config core.hooksPath 2>$null).Trim()
$govOk = (Test-Path 'docs\CONSTITUCION_SUPREMA_TIER1.md') -and ($hooksPath -eq '.githooks')
Add-Local 'GOV_CONSTITUCION_Y_HOOKS' $govOk "Constitucion=$(Test-Path 'docs\CONSTITUCION_SUPREMA_TIER1.md') | hooksPath=$hooksPath"

# 2. COMPUERTAS DURAS LOCALES
Run-Gate 'LOCAL_AUDIT_SSOT' 'npm run audit:ssot' | Out-Null
Run-Gate 'LOCAL_TSC_NOEMIT' 'node ./node_modules/typescript/bin/tsc --noEmit' | Out-Null
Run-Gate 'LOCAL_VERIFY_PRICING' 'npm run verify:pricing' | Out-Null
Run-Gate 'LOCAL_VERIFY_CALCULADORA' 'npm run verify:calculadora' | Out-Null
Run-Gate 'LOCAL_CLS_BUDGET' 'npm run audit:cls-budget' | Out-Null
Run-Gate 'LOCAL_OMEGA_ROJO' 'npm run audit:omega-rojo' | Out-Null
Run-Gate 'LOCAL_ADMIN_BACKEND_STRICT' 'node ./node_modules/tsx/dist/cli.mjs scripts/audit_admin_backend_map.ts --strict' | Out-Null
$ctaCode = Run-Gate 'LOCAL_CTA_TRACE_MATRIX' 'node ./node_modules/tsx/dist/cli.mjs scripts/audit_cta_trace_matrix.ts'

# 3. AUTOPSIA NATIVA POWERSHELL DE FORENSIC_CTA_TRACE_MATRIX.json
$ctaJsonPath = 'reports\FORENSIC_CTA_TRACE_MATRIX.json'
if ($ctaCode -ne 0 -and (Test-Path $ctaJsonPath)) {
    Write-Host "`n>>> AUTOPSIA NATIVA DE FORENSIC_CTA_TRACE_MATRIX.json:" -ForegroundColor Yellow
    try {
        $ctaObj = Get-Content -Path $ctaJsonPath -Raw -Encoding UTF8 | ConvertFrom-Json
        if ($ctaObj.gates) {
            $badGates = @($ctaObj.gates | Where-Object { $_.ok -eq $false })
            foreach ($g in $badGates) {
                $lineGate = "CERROJO_ROJO [$($g.id)] $($g.title) -> $($g.evidence)"
                Write-Host "   $lineGate" -ForegroundColor Red
                $CtaAutopsy += $lineGate
            }
        }
        $vList = @($ctaObj.violations)
        $lineTotal = "TOTAL_VIOLATIONS=$($vList.Count) | verdict=$($ctaObj.verdict)"
        Write-Host "   $lineTotal" -ForegroundColor DarkYellow
        $CtaAutopsy += $lineTotal
        foreach ($v in ($vList | Select-Object -First 25)) {
            $lineV = "[$($v.code)] $($v.file):$($v.line) -> $($v.detail)"
            Write-Host "   - $lineV" -ForegroundColor DarkYellow
            $CtaAutopsy += $lineV
        }
    } catch {
        $errLine = "Error leyendo JSON nativo: $($_.Exception.Message)"
        Write-Host "   $errLine" -ForegroundColor Red
        $CtaAutopsy += $errLine
    }
}

# 4. AUTO-SYNC GIT SOLO SI LOCAL = 0 FAIL
$dirty = @(git status --porcelain 2>$null)
Write-Host "`n>>> Estado Git: $($dirty.Count) archivo(s) con cambios locales." -ForegroundColor Cyan
if ($LocalFails -eq 0 -and $dirty.Count -gt 0) {
    git add docs/ AGENTS.md .clinerules .githooks/ scripts/ 2>$null
    $staged = git diff --cached --name-only
    if ($staged) {
        git commit -m "chore(tier1): seal v11 governance, sentinel and clean gates"
        if ($LASTEXITCODE -eq 0) { git push origin main }
    }
} elseif ($LocalFails -gt 0) {
    Write-Host "[HOLD] Commit/push pausado hasta cerrar $LocalFails FAIL local(es)." -ForegroundColor Yellow
}

# 5. SONDAS LIVE EN PRODUCCION
$HeadSha = (git rev-parse HEAD 2>$null).Trim()
$headShort = if ($HeadSha.Length -ge 8) { $HeadSha.Substring(0, 8) } else { $HeadSha }

Write-Host "`n>>> Sondas LIVE sobre $BaseUrl..." -ForegroundColor Cyan
try {
    $health = Invoke-RestMethod -Uri "$BaseUrl/api/health" -TimeoutSec 12
    $prodSha = "$($health.buildSha)"
    $prodShort = if ($prodSha.Length -ge 8) { $prodSha.Substring(0, 8) } else { $prodSha }
    Add-Live 'LIVE_FRESHNESS' ($prodSha -eq $HeadSha) "Prod=$prodShort vs HEAD=$headShort"
} catch {
    Add-Live 'LIVE_FRESHNESS' $false 'Error consultando /api/health'
}

foreach ($route in @('/', '/afiliados', '/profesionales', '/mariachis', '/vimume', '/seating-planner', '/cotizador')) {
    try {
        $r = Invoke-WebRequest -Uri "$BaseUrl$route" -UseBasicParsing -TimeoutSec 15
        $soft404 = $r.Content -match '<title[^>]*>[^<]*\b404\b'
        Add-Live "HTTP $route" (($r.StatusCode -eq 200) -and (-not $soft404)) "HTTP $($r.StatusCode) | Bytes=$($r.Content.Length)"
    } catch {
        Add-Live "HTTP $route" $false 'Error HTTP'
    }
}

try {
    $cb = Invoke-WebRequest -Uri "$BaseUrl/api/legal/contrato-blindado" -UseBasicParsing -TimeoutSec 15
    Add-Live 'LIVE /api/legal/contrato-blindado' ($cb.StatusCode -eq 200) "HTTP $($cb.StatusCode) | Bytes=$($cb.Content.Length)"
} catch {
    Add-Live 'LIVE /api/legal/contrato-blindado' $false 'No disponible en produccion'
}

foreach ($ep in @('/api/admin/media', '/api/admin/legal', '/api/admin/affiliates', '/api/admin/system/run-script')) {
    try {
        $resp = Invoke-WebRequest -Uri "$BaseUrl$ep" -UseBasicParsing -TimeoutSec 10
        Add-Live "SEC $ep" $false "EXPUESTO HTTP $($resp.StatusCode)"
    } catch {
        $sc = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { 0 }
        Add-Live "SEC $ep" ($sc -in @(401, 403, 405)) "Bloqueado HTTP $sc"
    }
}

# 6. ACTA DUAL V11 + PORTAPAPELES
$VLoc = if ($LocalFails -eq 0) { 'VERDE (0 FAIL)' } else { "ROJO ($LocalFails FAIL)" }
$VLiv = if ($LiveFails -eq 0) { 'VERDE (0 FAIL)' } else { "ROJO ($LiveFails FAIL)" }

$lines = @(
    '# ACTA DUAL AUTONOMA NIVEL 5 - TIER-1 v11',
    "- **Fecha UTC:** $UtcNow",
    "- **HEAD:** ``$HeadSha``",
    "- **Veredicto LOCAL:** $VLoc",
    "- **Veredicto LIVE:** $VLiv",
    "- **Archivos pendientes en Git:** $($dirty.Count)",
    '',
    '## 1. Compuertas Locales',
    '| Bloque | Estado | Detalle |',
    '| --- | --- | --- |'
)
foreach ($x in $LocalRes) { $lines += "| ``$($x.Bloque)`` | **$($x.Estado)** | $($x.Detalle) |" }

if ($CtaAutopsy.Count -gt 0) {
    $lines += @('', '## 2. Autopsia Exacta de LOCAL_CTA_TRACE_MATRIX (FORENSIC_CTA_TRACE_MATRIX.json)')
    foreach ($ca in $CtaAutopsy) { $lines += "- $ca" }
}

$lines += @('', '## 3. Sondas Live', '| Sonda | Estado | Detalle |', '| --- | --- | --- |')
foreach ($x in $LiveRes) { $lines += "| ``$($x.Sonda)`` | **$($x.Estado)** | $($x.Detalle) |" }

$md = $lines -join "`n"
[System.IO.File]::WriteAllText((Join-Path (Get-Location) 'docs\ACTA_DUAL_TIER1_v11.md'), $md, $utf8NoBom)
$md | Set-Clipboard

Write-Host "`n==========================================================" -ForegroundColor Yellow
Write-Host "  RESUMEN v11: LOCAL=$VLoc | LIVE=$VLiv" -ForegroundColor Yellow
Write-Host "  Acta guardada en docs\ACTA_DUAL_TIER1_v11.md y copiada (Ctrl + V)." -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Yellow