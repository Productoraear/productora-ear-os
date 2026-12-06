# scripts/certificar_tier1_v5.ps1
# CERTIFICACION DUAL NIVEL 5 - TIER-1 v5 (0 TOKENS - ASCII SAFE)

$ErrorActionPreference = "Continue"
$ProgressPreference = "SilentlyContinue"

$BaseUrl = "https://www.productoraear.com"
$UtcNow = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
$HeadSha = (git rev-parse HEAD 2>$null).Trim()
$OriginSha = (git rev-parse origin/main 2>$null).Trim()

$LocalResults = @()
$LiveResults = @()
$LocalFails = 0
$LiveFails = 0

function Add-LocalResult($Name, $Passed, $Detail) {
    $status = if ($Passed) { "PASS" } else { "FAIL" }
    if (-not $Passed) { $script:LocalFails++ }
    $script:LocalResults += [PSCustomObject]@{ Compuerta = $Name; Estado = $status; Detalle = $Detail }
    $color = if ($Passed) { "Green" } else { "Red" }
    Write-Host ("[{0}] {1} -> {2}" -f $status, $Name, $Detail) -ForegroundColor $color
}

function Add-LiveResult($Name, $Passed, $Detail) {
    $status = if ($Passed) { "PASS" } else { "FAIL" }
    if (-not $Passed) { $script:LiveFails++ }
    $script:LiveResults += [PSCustomObject]@{ Sonda = $Name; Estado = $status; Detalle = $Detail }
    $color = if ($Passed) { "Green" } else { "Red" }
    Write-Host ("[{0}] {1} -> {2}" -f $status, $Name, $Detail) -ForegroundColor $color
}

function Run-Gate($Name, $Command) {
    Write-Host "`n>>> Ejecutando $Name..." -ForegroundColor Cyan
    $output = cmd /c "$Command 2>&1"
    $code = $LASTEXITCODE
    $summary = ($output | Select-Object -Last 2) -join " | "
    if ([string]::IsNullOrWhiteSpace($summary)) { $summary = "Exit=$code" } else { $summary = "Exit=$code - $summary" }
    Add-LocalResult $Name ($code -eq 0) $summary
}

Write-Host "==========================================================" -ForegroundColor Yellow
Write-Host "  EAR OS - CERTIFICACION DUAL NIVEL 5 - TIER-1 v5" -ForegroundColor Yellow
Write-Host "  UTC: $UtcNow | HEAD: $HeadSha" -ForegroundColor Yellow
Write-Host "==========================================================" -ForegroundColor Yellow

# FASE 0: SANIDAD GIT Y BLOQUEO PRISMA EPERM
$headShort = if ($HeadSha.Length -ge 8) { $HeadSha.Substring(0,8) } else { $HeadSha }
$origShort = if ($OriginSha.Length -ge 8) { $OriginSha.Substring(0,8) } else { $OriginSha }
$GitSynced = ($HeadSha -eq $OriginSha) -and (-not [string]::IsNullOrWhiteSpace($HeadSha))
Add-LocalResult "GIT_HEAD_VS_ORIGIN" $GitSynced "HEAD=$headShort vs origin/main=$origShort"

$NodeProcs = Get-Process -Name "node" -ErrorAction SilentlyContinue
if ($NodeProcs) {
    Write-Host "[WARN] Hay $($NodeProcs.Count) procesos node.exe activos (posible bloqueo EPERM en prisma generate)." -ForegroundColor DarkYellow
}

$RequiredFiles = @(
    "src/lib/sovereign-legal-kyc.ts",
    "src/app/api/legal/contrato-blindado/route.ts",
    "src/app/api/admin/legal/route.ts",
    "src/app/api/admin/media/route.ts",
    "src/components/admin/DiviMediaPickerModal.tsx",
    "src/components/admin/HomeCockpitClient.tsx"
)
$MissingFiles = @($RequiredFiles | Where-Object { -not (Test-Path $_) })
if (-not (Test-Path "src/components/editor/GlobalLiveVisualEditor.tsx") -and -not (Test-Path "src/components/admin/GlobalLiveVisualEditor.tsx")) {
    $MissingFiles += "GlobalLiveVisualEditor.tsx"
}
Add-LocalResult "FILES_LEGAL_MEDIA_PRESENT" ($MissingFiles.Count -eq 0) $(if ($MissingFiles.Count -eq 0) { "7/7 archivos presentes" } else { "Faltan: $($MissingFiles -join ', ')" })

# FASE 1: COMPUERTAS LOCALES TIER-1
Run-Gate "LOCAL_TSC_NOEMIT" "node ./node_modules/typescript/bin/tsc --noEmit"
Run-Gate "LOCAL_AUDIT_SSOT" "npm run audit:ssot"
Run-Gate "LOCAL_VERIFY_CALCULADORA" "npm run verify:calculadora"
Run-Gate "LOCAL_VERIFY_PRICING" "npm run verify:pricing"
Run-Gate "LOCAL_CLS_BUDGET" "npm run audit:cls-budget"
Run-Gate "LOCAL_ADMIN_BACKEND_STRICT" "node ./node_modules/tsx/dist/cli.mjs scripts/audit_admin_backend_map.ts --strict"
Run-Gate "LOCAL_OMEGA_ROJO" "npm run audit:omega-rojo"

# FASE 2: SONDAS LIVE EN PRODUCCION
Write-Host "`n>>> Iniciando Sondas Live en $BaseUrl..." -ForegroundColor Cyan

try {
    $health = Invoke-RestMethod -Uri "$BaseUrl/api/health" -Method GET -TimeoutSec 15
    $prodSha = "$($health.buildSha)"
    $prodShort = if ($prodSha.Length -ge 8) { $prodSha.Substring(0,8) } else { $prodSha }
    $isFresh = ($prodSha -eq $HeadSha)
    Add-LiveResult "LIVE_FRESHNESS" $isFresh "Prod=$prodShort vs HEAD=$headShort"
} catch {
    Add-LiveResult "LIVE_FRESHNESS" $false "Error consultando /api/health: $($_.Exception.Message)"
}

$PublicRoutes = @(
    "/",
    "/seating-planner",
    "/cotizador",
    "/propuesta-otzarreta",
    "/mariachis",
    "/vimume",
    "/profesionales",
    "/afiliados"
)

foreach ($route in $PublicRoutes) {
    try {
        $resp = Invoke-WebRequest -Uri "$BaseUrl$route" -Method GET -TimeoutSec 20 -UseBasicParsing
        $html = $resp.Content
        $has404Title = $html -match "<title[^>]*>[^<]*\b404\b"
        $ok = ($resp.StatusCode -eq 200) -and (-not $has404Title)
        Add-LiveResult "HTTP $route" $ok "Status=$($resp.StatusCode) | Soft404=$has404Title | Bytes=$($html.Length)"

        if ($route -eq "/") {
            $hasHero = $html -match "HERO\.mp4"
            $hasPhone = $html -match "693\s*693\s*048"
            Add-LiveResult "HOME_HERO_VIDEO" $hasHero $(if ($hasHero) { "HERO.mp4 activo en /" } else { "HERO.mp4 no detectado" })
            Add-LiveResult "CENTRALITA_693693048" $hasPhone $(if ($hasPhone) { "+34 693 693 048 visible" } else { "Telefono no visible en /" })
        }
    } catch {
        Add-LiveResult "HTTP $route" $false "Error: $($_.Exception.Message)"
    }
}

try {
    $sm = Invoke-WebRequest -Uri "$BaseUrl/sitemap.xml" -Method GET -TimeoutSec 15 -UseBasicParsing
    Add-LiveResult "HTTP /sitemap.xml" ($sm.StatusCode -eq 200) "200 OK - $($sm.Content.Length)B"
} catch {
    Add-LiveResult "HTTP /sitemap.xml" $false "Error: $($_.Exception.Message)"
}

try {
    $cb = Invoke-WebRequest -Uri "$BaseUrl/api/legal/contrato-blindado" -Method GET -TimeoutSec 15 -UseBasicParsing
    $hasLegalContent = ($cb.StatusCode -eq 200) -and ($cb.Content -match "Contrato Blindado|Productora EAR")
    Add-LiveResult "LIVE /api/legal/contrato-blindado" $hasLegalContent "Status=$($cb.StatusCode) | Bytes=$($cb.Content.Length)"
} catch {
    Add-LiveResult "LIVE /api/legal/contrato-blindado" $false "Error: $($_.Exception.Message)"
}

$ProtectedEndpoints = @(
    @{ Path = "/api/admin/media"; Method = "GET" },
    @{ Path = "/api/admin/legal"; Method = "GET" },
    @{ Path = "/api/admin/affiliates"; Method = "GET" },
    @{ Path = "/api/admin/automation-config"; Method = "POST" },
    @{ Path = "/api/admin/dispatch/lock"; Method = "POST" },
    @{ Path = "/api/admin/managed-vendors"; Method = "GET" },
    @{ Path = "/api/admin/oracle/dispatch-n8n"; Method = "POST" },
    @{ Path = "/api/admin/session"; Method = "GET" },
    @{ Path = "/api/admin/system/run-script"; Method = "POST" },
    @{ Path = "/api/admin/video-factory/fasth3/generate"; Method = "POST" },
    @{ Path = "/api/admin/video-factory/generate"; Method = "POST" },
    @{ Path = "/api/admin/video-factory/media/presets"; Method = "POST" },
    @{ Path = "/api/oracle/chat"; Method = "POST" }
)

foreach ($ep in $ProtectedEndpoints) {
    $url = "$BaseUrl$($ep.Path)"
    try {
        $r = Invoke-WebRequest -Uri $url -Method $ep.Method -TimeoutSec 12 -UseBasicParsing
        Add-LiveResult "SEC $($ep.Path)" $false "EXPUESTO (HTTP $($r.StatusCode))"
    } catch {
        $statusCode = 0
        if ($_.Exception.Response) {
            $statusCode = [int]$_.Exception.Response.StatusCode
        }
        $blocked = $statusCode -in @(401, 403, 405)
        Add-LiveResult "SEC $($ep.Path)" $blocked $(if ($blocked) { "Bloqueado (HTTP $statusCode)" } else { "HTTP inesperado: $statusCode" })
    }
}

# FASE 3: GENERACION DE ACTA DUAL CONSOLIDADA
$VeredictoLocal = if ($LocalFails -eq 0) { "VERDE (0 FAIL)" } else { "ROJO ($LocalFails FAIL)" }
$VeredictoLive  = if ($LiveFails -eq 0)  { "VERDE (0 FAIL)" } else { "ROJO ($LiveFails FAIL)" }

$ActaPath = "docs/ACTA_DUAL_TIER1_v5.md"
New-Item -ItemType Directory -Force -Path "docs" | Out-Null

$Lines = @(
    "# ACTA DUAL DE CERTIFICACION NIVEL 5 - TIER-1 v5",
    "- **Fecha UTC:** $UtcNow",
    "- **HEAD Local:** ``$HeadSha``",
    "- **origin/main:** ``$OriginSha``",
    "- **Veredicto LOCAL:** $VeredictoLocal",
    "- **Veredicto LIVE:** $VeredictoLive",
    "",
    "## 1. Compuertas Locales",
    "| Compuerta | Estado | Detalle |",
    "| --- | --- | --- |"
)
foreach ($r in $LocalResults) {
    $Lines += "| ``$($r.Compuerta)`` | **$($r.Estado)** | $($r.Detalle) |"
}

$Lines += @(
    "",
    "## 2. Sondas Live en $BaseUrl",
    "| Sonda | Estado | Detalle |",
    "| --- | --- | --- |"
)
foreach ($r in $LiveResults) {
    $Lines += "| ``$($r.Sonda)`` | **$($r.Estado)** | $($r.Detalle) |"
}

$Lines += @(
    "",
    "## 3. Recordatorio de Infraestructura Coolify",
    "- Verificar volumen persistente montado en ``/app/public/uploads`` para conservar los WebP subidos desde ``DiviMediaPickerModal`` entre redespliegues."
)

$Lines | Set-Content -Path $ActaPath -Encoding UTF8

Write-Host "`n==========================================================" -ForegroundColor Yellow
Write-Host "  RESUMEN: LOCAL=$VeredictoLocal | LIVE=$VeredictoLive" -ForegroundColor Yellow
Write-Host "  Acta generada en: $ActaPath" -ForegroundColor Yellow
Write-Host "==========================================================" -ForegroundColor Yellow

if ($LocalFails -gt 0 -or $LiveFails -gt 0) { exit 1 } else { exit 0 }