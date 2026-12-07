$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
Set-Location 'D:\EAR_OS_V2\EAR_OS_V2'

$UtcNow = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
$BaseUrl = 'https://www.productoraear.com'
$LocalRes = @()
$LiveRes = @()
$N8nRes = @()
$OtzTrace = @()
$LocalFails = 0
$LiveFails = 0

function Add-Local($Name, $Ok, $Detail) {
    if (-not $Ok) { $script:LocalFails++ }
    $st = if ($Ok) { 'PASS' } else { 'FAIL' }
    $col = if ($Ok) { 'Green' } else { 'Red' }
    Write-Host ("{0,-4} | {1,-34} -> {2}" -f $st, $Name, $Detail) -ForegroundColor $col
    $script:LocalRes += (New-Object PSObject -Property @{ Bloque = $Name; Estado = $st; Detalle = $Detail })
}

function Add-Live($Name, $Ok, $Detail) {
    if (-not $Ok) { $script:LiveFails++ }
    $st = if ($Ok) { 'PASS' } else { 'FAIL' }
    $col = if ($Ok) { 'Green' } else { 'Red' }
    Write-Host ("{0,-4} | {1,-34} -> {2}" -f $st, $Name, $Detail) -ForegroundColor $col
    $script:LiveRes += (New-Object PSObject -Property @{ Sonda = $Name; Estado = $st; Detalle = $Detail })
}

function Run-Gate($Name, $Cmd) {
    Write-Host ("`n>>> {0}..." -f $Name) -ForegroundColor Cyan
    $out = cmd /c ("{0} 2>&1" -f $Cmd)
    $code = $LASTEXITCODE
    $tail = ($out | Select-Object -Last 1)
    Add-Local $Name ($code -eq 0) ("Exit={0} | {1}" -f $code, $tail)
}

Write-Host "`n==========================================================" -ForegroundColor Cyan
Write-Host ("  EAR OS - MEGA SCRIPT NIVEL 5 TIER-1 ({0})" -f $UtcNow) -ForegroundColor Cyan
Write-Host "  SYNC N8N + CAZA ASIN OTZARRETA + GRAFO + 10 GATES + LIVE" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

# 0. DISPARADOR PASIVO DARWIN GPU (OLLAMA LOCAL)
try {
    $ollama = Invoke-RestMethod -Uri '[suspicious link removed]' -TimeoutSec 2
    $mCount = if ($ollama.models) { $ollama.models.Count } else { 0 }
    Write-Host ("`n[ALERTA DARWIN] GPU/Ollama activo ({0} modelo(s)). Listo para absorber 136 Genomas." -f $mCount) -ForegroundColor Magenta
} catch { }

# 1. GOBERNANZA + HOOKS + MAPA + SIMULADOR + GIT
$hooksPath = ((cmd /c 'git config core.hooksPath 2>nul') | Out-String).Trim()
$preLine1 = if (Test-Path '.githooks\pre-commit') { (Get-Content '.githooks\pre-commit' -TotalCount 1) } else { '' }
$hasConst = Test-Path 'docs\CONSTITUCION_SUPREMA_TIER1.md'
$hasMap = Test-Path 'docs\EAR_OS_OBSIDIAN_MAP.html'
$hasSim = Test-Path 'scripts\simulate_browser_live.mjs'
Add-Local 'GOV_HOOKS_MAPA_Y_SIMULADOR' ($hasConst -and $hooksPath -eq '.githooks' -and $preLine1 -eq '#!/bin/sh' -and $hasMap -and $hasSim) ("hooks={0} | sh={1} | mapa={2} | sim={3}" -f $hooksPath, ($preLine1 -eq '#!/bin/sh'), $hasMap, $hasSim)

$HeadSha = ((cmd /c 'git rev-parse HEAD') | Out-String).Trim()
$OrigSha = ((cmd /c 'git rev-parse origin/main') | Out-String).Trim()
$DirtyCount = @((cmd /c 'git status --porcelain') | Where-Object { $_ -and $_.Trim() -ne '' }).Count
$headShort = if ($HeadSha.Length -ge 8) { $HeadSha.Substring(0,8) } else { $HeadSha }
$origShort = if ($OrigSha.Length -ge 8) { $OrigSha.Substring(0,8) } else { $OrigSha }
Add-Local 'GIT_HEAD_VS_ORIGIN' ($HeadSha -eq $OrigSha -and $DirtyCount -eq 0) ("HEAD={0} vs origin={1} | sin_commit={2}" -f $headShort, $origShort, $DirtyCount)

# 2. REGENERAR GRAFO AST Y MEDIR DESCONEXIONES ACTUALES
Write-Host "`n>>> Regenerando plano de control AST y midiendo desconexiones..." -ForegroundColor Cyan
$null = cmd /c 'node scripts/build_operational_control_plane.cjs 2>&1'
$topoFile = 'src\lib\graph\control-plane-topology.json'
if (Test-Path $topoFile) {
    $graphStats = node -e "const t=JSON.parse(require('fs').readFileSync('$($topoFile -replace '\\','/')','utf8'));const n=Array.isArray(t.nodes)?t.nodes:Object.values(t.nodes||{});const e=t.edges||[];const ind=new Map(),outd=new Map();n.forEach(x=>{ind.set(x.id,0);outd.set(x.id,0)});e.forEach(x=>{const f=x.from||x.source,to=x.to||x.target;if(outd.has(f))outd.set(f,outd.get(f)+1);if(ind.has(to))ind.set(to,ind.get(to)+1)});const iso=n.filter(x=>ind.get(x.id)===0&&outd.get(x.id)===0);const otz=n.filter(x=>(x.id||'').toLowerCase().includes('otzarreta')).map(x=>x.id);console.log(JSON.stringify({nodes:n.length,edges:e.length,isolated:iso.length,otzNodes:otz}));" | ConvertFrom-Json
    $otzTxt = if ($graphStats.otzNodes.Count -eq 0) { '0' } else { ($graphStats.otzNodes | Select-Object -First 4) -join ', ' }
    Add-Local 'GRAFO_TOPOLOGIA_Y_DELTA' ($graphStats.nodes -gt 0) ("nodos={0} | aristas={1} | aislados={2} | otzarreta_grafo={3} [{4}]" -f $graphStats.nodes, $graphStats.edges, $graphStats.isolated, $graphStats.otzNodes.Count, $otzTxt)
} else {
    Add-Local 'GRAFO_TOPOLOGIA_Y_DELTA' $false 'No existe control-plane-topology.json'
}

# 3. CAZADOR EXACTO DE RESIDUOS "OTZARRETA" EN /ezkertza-berria (TEXTO + ASIN)
$ezPagePath = 'src\app\(public)\ezkertza-berria\page.tsx'
$hasEzRoute = Test-Path $ezPagePath
$ezContent = if ($hasEzRoute) { Get-Content $ezPagePath -Raw -Encoding UTF8 } else { '' }
$hasDerio = $ezContent -match 'Derio'
$hasEzkertza = $ezContent -match 'Ezkertza'
$otzMatchesLocal = @()
if ($hasEzRoute) {
    $otzMatchesLocal = @(Select-String -Path $ezPagePath -Pattern 'Otzarreta' -CaseSensitive:$false | ForEach-Object { "L$($_.LineNumber): $($_.Line.Trim())" })
}
$noOtzInEz = ($otzMatchesLocal.Count -eq 0)
Add-Local 'LOCAL_EZKERTZA_BERRIA_SLUG' ($hasEzRoute -and $hasEzkertza -and $hasDerio -and $noOtzInEz) ("ruta={0} | Ezkertza={1} | Derio={2} | hits_Otzarreta={3}" -f $hasEzRoute, $hasEzkertza, $hasDerio, $otzMatchesLocal.Count)
foreach ($m in ($otzMatchesLocal | Select-Object -First 10)) { $OtzTrace += ("LOCAL page.tsx -> {0}" -f $m) }

# 4. AUTO-SYNC DE FLUJOS DESDE N8N API (SI HAY N8N_API_KEY EN .env.local) + AUDITORIA
$exportDir = 'n8n-workflows\live_export'
if (Test-Path '.env.local') {
    $n8nLine = Select-String -Path '.env.local' -Pattern '^\s*N8N_API_KEY\s*=' | Select-Object -First 1
    if ($n8nLine) {
        $n8nKey = $n8nLine.Line.Split('=',2)[1].Trim().Trim('"').Trim("'")
        if ($n8nKey) {
            try {
                New-Item -ItemType Directory -Force -Path $exportDir | Out-Null
                $hdr = @{ 'X-N8N-API-KEY' = $n8nKey }
                $wfList = Invoke-RestMethod -Uri '[suspicious link removed]' -Headers $hdr -TimeoutSec 12
                Get-ChildItem -Path $exportDir -Filter '*.json' -ErrorAction SilentlyContinue | Remove-Item -Force
                foreach ($wf in $wfList.data) {
                    $safeName = ($wf.name -replace '[^a-zA-Z0-9_-]', '_').Trim('_')
                    $full = Invoke-RestMethod -Uri ("[suspicious link removed]{0}" -f $wf.id) -Headers $hdr -TimeoutSec 12
                    $full | ConvertTo-Json -Depth 20 | Set-Content -Path ("{0}\{1}.json" -f $exportDir, $safeName) -Encoding UTF8
                }
            } catch { }
        }
    }
}

Write-Host "`n>>> Auditando flujos en n8n-workflows\live_export..." -ForegroundColor Cyan
$activePaths = @{}
$exportFiles = if (Test-Path $exportDir) { @(Get-ChildItem -Path $exportDir -Filter '*.json') } else { @() }
foreach ($f in $exportFiles) {
    try {
        $wf = Get-Content $f.FullName -Raw -Encoding UTF8 | ConvertFrom-Json
        $hooks = @($wf.nodes | Where-Object { $_.type -like '*webhook*' } | ForEach-Object { $_.parameters.path })
        foreach ($hp in $hooks) {
            if ($hp -and $wf.active -eq $true) { $activePaths["$hp"] = $wf.name }
        }
        $N8nRes += (New-Object PSObject -Property @{ Flujo = $wf.name; Activo = $wf.active; Webhooks = ($hooks -join ', ') })
    } catch { }
}
$canonical = @('b2b-quote', 'stripe-price-lock', 'finca-partnership', 'vimume-clinical-report', 'call-center-intake', 'autonomous-escalation', 'executive-kpi-radar')
$missingHooks = @()
foreach ($c in $canonical) {
    if (-not $activePaths.ContainsKey($c)) { $missingHooks += $c }
}
Add-Local 'N8N_EXPORT_CANONICAL_7' ($exportFiles.Count -gt 0 -and $missingHooks.Count -eq 0) ("exports={0} | faltan_activos={1}" -f $exportFiles.Count, ($(if ($missingHooks.Count -eq 0) { '0' } else { $missingHooks -join ', ' })))

# 5. LAS 10 COMPUERTAS DURAS TIER-1
Run-Gate 'LOCAL_AUDIT_SSOT' 'npm run audit:ssot'
Run-Gate 'LOCAL_TSC_NOEMIT' 'node ./node_modules/typescript/bin/tsc --noEmit'
Run-Gate 'LOCAL_ESLINT' 'npm run lint && node ./node_modules/eslint/bin/eslint.js --max-warnings=0 "src/app/(public)/ezkertza-berria/page.tsx" src/app/api/concierge/chat/route.ts src/lib/rag/multi-vault-aggregator.ts src/components/concierge/SovereignConciergeWidget.tsx'
Run-Gate 'LOCAL_VERIFY_PRICING' 'npm run verify:pricing'
Run-Gate 'LOCAL_VERIFY_CALCULADORA' 'npm run verify:calculadora'
Run-Gate 'LOCAL_CLS_BUDGET' 'npm run audit:cls-budget'
Run-Gate 'LOCAL_OMEGA_ROJO' 'npm run audit:omega-rojo'
Run-Gate 'LOCAL_DEPOSIT_SUTURE' 'node ./node_modules/tsx/dist/cli.mjs scripts/verify_commercial_deposit_suture.ts'
Run-Gate 'LOCAL_ADMIN_BACKEND_STRICT' 'node ./node_modules/tsx/dist/cli.mjs scripts/audit_admin_backend_map.ts --strict'
Run-Gate 'LOCAL_CTA_TRACE_MATRIX' 'node ./node_modules/tsx/dist/cli.mjs scripts/audit_cta_trace_matrix.ts'

# 6. SONDAS LIVE EN PRODUCCION + CAZA ASIN EN HTML DE /ezkertza-berria
Write-Host ("`n>>> Sondas LIVE sobre {0}..." -f $BaseUrl) -ForegroundColor Cyan
$prodSha = ''
$healthOk = $false
try {
    $h = Invoke-RestMethod -Uri ("{0}/api/health" -f $BaseUrl) -TimeoutSec 12
    $prodSha = "{0}" -f $h.buildSha
    $healthOk = $true
} catch { }
$prodShort = if ($prodSha.Length -ge 8) { $prodSha.Substring(0,8) } else { $prodSha }
Add-Live 'LIVE_FRESHNESS' ($healthOk -and $prodSha -eq $HeadSha) ("Prod={0} vs HEAD={1}" -f $prodShort, $headShort)

foreach ($route in @('/', '/ezkertza-berria', '/otzarreta', '/mariachis', '/artistas', '/vimume', '/academia', '/cotizador', '/seating-planner', '/afiliados', '/profesionales', '/fincas', '/proveedores')) {
    if ($route -eq '/otzarreta') {
        try {
            $reqRedir = [System.Net.HttpWebRequest]::Create(("{0}/otzarreta" -f $BaseUrl))
            $reqRedir.AllowAutoRedirect = $false
            $reqRedir.Timeout = 10000
            $respRedir = $reqRedir.GetResponse()
            $redirCode = [int]$respRedir.StatusCode
            $redirLoc = "{0}" -f $respRedir.Headers['Location']
            $respRedir.Close()
            $okRedir = ($redirCode -in @(301, 308)) -and ($redirLoc -match 'ezkertza-berria')
            Add-Live 'HTTP /otzarreta' $okRedir ("Redirect HTTP {0} -> {1}" -f $redirCode, $redirLoc)
            Add-Live 'LIVE_OTZARRETA_REDIRECT_301' $okRedir ("HTTP {0} -> {1}" -f $redirCode, $redirLoc)
        } catch [System.Net.WebException] {
            $respErr = $_.Exception.Response
            if ($respErr -and ([int]$respErr.StatusCode -in @(301, 302, 307, 308))) {
                $redirCode = [int]$respErr.StatusCode
                $redirLoc = "{0}" -f $respErr.Headers['Location']
                $respErr.Close()
                $okRedir = ($redirCode -in @(301, 308)) -and ($redirLoc -match 'ezkertza-berria')
                Add-Live 'HTTP /otzarreta' $okRedir ("Redirect HTTP {0} -> {1}" -f $redirCode, $redirLoc)
                Add-Live 'LIVE_OTZARRETA_REDIRECT_301' $okRedir ("HTTP {0} -> {1}" -f $redirCode, $redirLoc)
            } else {
                Add-Live 'HTTP /otzarreta' $false 'HTTP Error o Timeout'
                Add-Live 'LIVE_OTZARRETA_REDIRECT_301' $false 'No se recibio redirect HTTP 301/308'
            }
        } catch {
            Add-Live 'HTTP /otzarreta' $false 'HTTP Error o Timeout'
            Add-Live 'LIVE_OTZARRETA_REDIRECT_301' $false 'Error consultando /otzarreta'
        }
        continue
    }
    try {
        $r = Invoke-WebRequest -Uri ("{0}{1}" -f $BaseUrl, $route) -UseBasicParsing -TimeoutSec 15 -MaximumRedirection 0 -ErrorAction Stop
        $soft404 = $r.Content -match '<title[^>]*>[^<]*\b404\b'
        Add-Live ("HTTP {0}" -f $route) (($r.StatusCode -eq 200) -and (-not $soft404)) ("HTTP {0} | Bytes={1}" -f $r.StatusCode, $r.Content.Length)
        if ($route -eq '/ezkertza-berria') {
            $hasEz = $r.Content -match 'Ezkertza'
            $hasDerioLive = $r.Content -match 'Derio'
            $hasWa = $r.Content -match '34693693048'
            $liveOtzMatches = [regex]::Matches($r.Content, '.{0,35}Otzarreta.{0,35}', 'IgnoreCase')
            $noOtzLive = ($liveOtzMatches.Count -eq 0)
            Add-Live 'LIVE_EZKERTZA_BERRIA_IDENTIDAD' ($hasEz -and $hasDerioLive -and $hasWa -and $noOtzLive) ("Ezkertza={0} | Derio={1} | wa={2} | hits_Otzarreta={3}" -f $hasEz, $hasDerioLive, $hasWa, $liveOtzMatches.Count)
            foreach ($lm in ($liveOtzMatches | Select-Object -First 8)) { $OtzTrace += ("LIVE HTML -> {0}" -f ($lm.Value -replace '\s+',' ')) }
        }
    } catch {
        $resp = $_.Exception.Response
        if ($resp -and ([int]$resp.StatusCode -in @(301, 302, 307, 308))) {
            $loc = $resp.Headers['Location']
            Add-Live ("HTTP {0}" -f $route) $false ("Redirect inesperado HTTP {0} -> {1}" -f [int]$resp.StatusCode, $loc)
        } else {
            Add-Live ("HTTP {0}" -f $route) $false 'HTTP Error o Timeout'
        }
    }
}

# 7. SONDA REAL CALL-CENTER-INTAKE (HTTP 202 + ENTREGA REAL A N8N)
$testLeadId = "ear-probe-{0}" -f ([guid]::NewGuid().ToString('N').Substring(0,12))
$payload = @{
    leadId    = $testLeadId
    channel   = 'whatsapp'
    intent    = 'tier1_master_probe'
    surface   = 'inline'
    phone     = '+34693693048'
    origin    = '/ezkertza-berria'
    timestamp = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ')
} | ConvertTo-Json -Compress

try {
    $ccResp = Invoke-RestMethod -Uri ("{0}/api/webhooks/call-center-intake" -f $BaseUrl) -Method Post -ContentType 'application/json' -Body $payload -TimeoutSec 15
    $ok202 = ($ccResp.accepted -eq $true)
    $n8nDeliv = ($ccResp.delivered -eq $true)
    Add-Live 'LIVE_INTAKE_SCHEMA_202' $ok202 ("accepted={0} | delivered={1} | dlq={2} | n8nStatus={3}" -f $ccResp.accepted, $ccResp.delivered, $ccResp.deadLettered, $ccResp.status)
    Add-Live 'LIVE_N8N_CALL_CENTER_DELIVERY' $n8nDeliv ("delivered={0} | status={1}" -f $ccResp.delivered, $ccResp.status)
} catch {
    Add-Live 'LIVE_INTAKE_SCHEMA_202' $false ("Error POST call-center-intake: {0}" -f $_.Exception.Message)
    Add-Live 'LIVE_N8N_CALL_CENTER_DELIVERY' $false 'No verificado por fallo en intake'
}

# 8. SEGURIDAD PERIMETRO ADMIN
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

# 9. ACTA DUAL + TRAZAS OTZARRETA + PORTAPAPELES
$VLoc = if ($LocalFails -eq 0) { 'VERDE (0 FAIL)' } else { "ROJO ({0} FAIL)" -f $LocalFails }
$VLiv = if ($LiveFails -eq 0) { 'VERDE (0 FAIL)' } else { "ROJO ({0} FAIL)" -f $LiveFails }

$lines = @(
    '# ACTA DUAL NIVEL 5 - TIER-1 (SYNC N8N + CAZA OTZARRETA + LIVE)',
    ("- **Fecha UTC:** {0}" -f $UtcNow),
    ("- **HEAD:** ``{0}``" -f $HeadSha),
    ("- **Veredicto LOCAL:** {0}" -f $VLoc),
    ("- **Veredicto LIVE:** {0}" -f $VLiv),
    '',
    '## 1. Compuertas Locales y Grafo',
    '| Bloque | Estado | Detalle |',
    '| --- | --- | --- |'
)
foreach ($x in $LocalRes) { $lines += ("| ``{0}`` | **{1}** | {2} |" -f $x.Bloque, $x.Estado, $x.Detalle) }

if ($OtzTrace.Count -gt 0) {
    $lines += @('', '## 1b. Donde sigue apareciendo Otzarreta en /ezkertza-berria')
    foreach ($t in $OtzTrace) { $lines += ("- ``{0}``" -f $t) }
}

$lines += @('', '## 2. Flujos Exportados en n8n-workflows\live_export', '| Flujo | Activo | Webhooks |', '| --- | --- | --- |')
if ($N8nRes.Count -eq 0) {
    $lines += '| (sin JSON exportados) | false | - |'
} else {
    foreach ($n in $N8nRes) { $lines += ("| {0} | {1} | ``{2}`` |" -f $n.Flujo, $n.Activo, $n.Webhooks) }
}

$lines += @('', '## 3. Sondas Live y Centralita', '| Sonda | Estado | Detalle |', '| --- | --- | --- |')
foreach ($x in $LiveRes) { $lines += ("| ``{0}`` | **{1}** | {2} |" -f $x.Sonda, $x.Estado, $x.Detalle) }

$md = $lines -join "`n"
$md | Set-Content -Path 'docs\ACTA_DUAL_TIER1.md' -Encoding UTF8
$md | Set-Clipboard

Write-Host "`n==========================================================" -ForegroundColor Yellow
Write-Host ("  RESUMEN: LOCAL={0} | LIVE={1}" -f $VLoc, $VLiv) -ForegroundColor Yellow
Write-Host "  Acta copiada al portapapeles (pulsa Ctrl + V aqui)." -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Yellow
