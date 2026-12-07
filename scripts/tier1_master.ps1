$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
Set-Location 'D:\EAR_OS_V2\EAR_OS_V2'

$UtcNow = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
$BaseUrl = 'https://www.productoraear.com'
$OllamaUrl = 'http://localhost:11434/api/tags'
$N8nApiUrl = '[suspicious link removed]'
$LocalRes = @()
$LiveRes = @()
$N8nRes = @()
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
Write-Host "  52acea99: AGENTE REAL + 6 TURNOS + N8N + GATES + LIVE" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

# 0. DISPARADOR PASIVO DARWIN GPU (OLLAMA LOCAL)
try {
    $ollama = Invoke-RestMethod -Uri $OllamaUrl -TimeoutSec 2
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

# 2. AUDITORIA CABLEADO AGENTE VS CHATBOT EN WIDGET
$widgetPath = 'src\components\concierge\SovereignConciergeWidget.tsx'
$widgetSrc = if (Test-Path $widgetPath) { Get-Content $widgetPath -Raw -Encoding UTF8 } else { '' }
$usesAgentEndpoint = $widgetSrc -match '/api/agents/chat'
$usesChatbotEndpoint = $widgetSrc -match '/api/concierge/chat'
$hasDeepSeekLocal = if (Test-Path '.env.local') { [bool](Select-String -Path '.env.local' -Pattern '^\s*DEEPSEEK_API_KEY\s*=\s*\S+' -Quiet) } else { $false }
Add-Local 'AGENTIC_WIRING_CONCIERGE' ($usesAgentEndpoint -and (-not $usesChatbotEndpoint)) ("usa_agents={0} | residuo_concierge={1} | deepseek_env={2}" -f $usesAgentEndpoint, $usesChatbotEndpoint, $hasDeepSeekLocal)

# 3. IDENTIDAD CANONICA EN LOCAL (/ezkertza-berria)
$ezPagePath = 'src\app\(public)\ezkertza-berria\page.tsx'
$hasEzRoute = Test-Path $ezPagePath
$ezContent = if ($hasEzRoute) { Get-Content $ezPagePath -Raw -Encoding UTF8 } else { '' }
$otzHits = if ($hasEzRoute) { @(Select-String -Path $ezPagePath -Pattern 'Otzarreta' -CaseSensitive:$false).Count } else { -1 }
Add-Local 'LOCAL_EZKERTZA_BERRIA_SLUG' ($hasEzRoute -and ($ezContent -match 'Ezkertza') -and ($ezContent -match 'Derio') -and $otzHits -eq 0) ("ruta={0} | hits_Otzarreta={1}" -f $hasEzRoute, $otzHits)

# 4. AUTO-SYNC DE FLUJOS DESDE N8N API + AUDITORIA DE 7 CANONICOS
$exportDir = 'n8n-workflows\live_export'
if (Test-Path '.env.local') {
    $n8nLine = Select-String -Path '.env.local' -Pattern '^\s*N8N_API_KEY\s*=' | Select-Object -First 1
    if ($n8nLine) {
        $parts = $n8nLine.Line.Split('=', 2)
        $n8nKey = if ($parts.Count -eq 2) { $parts[1].Trim().Trim('"').Trim("'") } else { '' }
        if ($n8nKey) {
            try {
                New-Item -ItemType Directory -Force -Path $exportDir | Out-Null
                $hdr = @{ 'X-N8N-API-KEY' = $n8nKey }
                $wfList = Invoke-RestMethod -Uri ("{0}?limit=50" -f $N8nApiUrl) -Headers $hdr -TimeoutSec 12
                Get-ChildItem -Path $exportDir -Filter '*.json' -ErrorAction SilentlyContinue | Remove-Item -Force
                foreach ($wf in $wfList.data) {
                    $safeName = ($wf.name -replace '[^a-zA-Z0-9_-]', '_').Trim('_')
                    $full = Invoke-RestMethod -Uri ("{0}/{1}" -f $N8nApiUrl, $wf.id) -Headers $hdr -TimeoutSec 12
                    $full | ConvertTo-Json -Depth 20 | Set-Content -Path ("{0}\{1}.json" -f $exportDir, $safeName) -Encoding UTF8
                }
            } catch { }
        }
    }
}

$activePaths = @{}
$exportFiles = if (Test-Path $exportDir) { @(Get-ChildItem -Path $exportDir -Filter '*.json') } else { @() }
foreach ($f in $exportFiles) {
    try {
        $wf = Get-Content $f.FullName -Raw -Encoding UTF8 | ConvertFrom-Json
        $hooks = @($wf.nodes | Where-Object { $_.type -like '*webhook*' } | ForEach-Object { $_.parameters.path })
        foreach ($hp in $hooks) { if ($hp -and $wf.active -eq $true) { $activePaths["$hp"] = $wf.name } }
        $N8nRes += (New-Object PSObject -Property @{ Flujo = $wf.name; Activo = $wf.active; Webhooks = ($hooks -join ', ') })
    } catch { }
}
$canonical = @('b2b-quote', 'stripe-price-lock', 'finca-partnership', 'vimume-clinical-report', 'call-center-intake', 'autonomous-escalation', 'executive-kpi-radar')
$missingHooks = @($canonical | Where-Object { -not $activePaths.ContainsKey($_) })
Add-Local 'N8N_EXPORT_CANONICAL_7' ($exportFiles.Count -gt 0 -and $missingHooks.Count -eq 0) ("exports={0} | faltan_activos={1}" -f $exportFiles.Count, ($(if ($missingHooks.Count -eq 0) { '0' } else { $missingHooks -join ', ' })))

# 5. COMPUERTAS DURAS TIER-1
Run-Gate 'LOCAL_AUDIT_SSOT' 'npm run audit:ssot'
Run-Gate 'LOCAL_TSC_NOEMIT' 'node ./node_modules/typescript/bin/tsc --noEmit'
Run-Gate 'LOCAL_ESLINT' 'npm run lint'
Run-Gate 'LOCAL_AGENT_BREAK_TESTS' 'node ./node_modules/tsx/dist/cli.mjs scripts/verify_agent_break_tests.ts'
Run-Gate 'LOCAL_VERIFY_PRICING' 'npm run verify:pricing'
Run-Gate 'LOCAL_VERIFY_CALCULADORA' 'npm run verify:calculadora'
Run-Gate 'LOCAL_CLS_BUDGET' 'npm run audit:cls-budget'
Run-Gate 'LOCAL_OMEGA_ROJO' 'npm run audit:omega-rojo'
Run-Gate 'LOCAL_DEPOSIT_SUTURE' 'node ./node_modules/tsx/dist/cli.mjs scripts/verify_commercial_deposit_suture.ts'
Run-Gate 'LOCAL_ADMIN_BACKEND_STRICT' 'node ./node_modules/tsx/dist/cli.mjs scripts/audit_admin_backend_map.ts --strict'
Run-Gate 'LOCAL_CTA_TRACE_MATRIX' 'node ./node_modules/tsx/dist/cli.mjs scripts/audit_cta_trace_matrix.ts'

# 6. SONDAS LIVE + 5 REDIRECCIONES 301 + AGENTE REAL + BATERIA 6 TURNOS
Write-Host ("`n>>> Sondas LIVE sobre {0}..." -f $BaseUrl) -ForegroundColor Cyan
$prodSha = ''
try { $h = Invoke-RestMethod -Uri ("{0}/api/health" -f $BaseUrl) -TimeoutSec 12; $prodSha = "{0}" -f $h.buildSha } catch { }
$prodShort = if ($prodSha.Length -ge 8) { $prodSha.Substring(0,8) } else { $prodSha }
Add-Live 'LIVE_FRESHNESS' ($prodSha -eq $HeadSha) ("Prod={0} vs HEAD={1}" -f $prodShort, $headShort)

foreach ($route in @('/', '/ezkertza-berria', '/mariachis', '/artistas', '/vimume', '/academia', '/cotizador', '/seating-planner', '/afiliados', '/profesionales', '/fincas', '/proveedores')) {
    try {
        $r = Invoke-WebRequest -Uri ("{0}{1}" -f $BaseUrl, $route) -UseBasicParsing -TimeoutSec 15 -MaximumRedirection 0 -ErrorAction Stop
        $soft404 = $r.Content -match '<title[^>]*>[^<]*\b404\b'
        Add-Live ("HTTP {0}" -f $route) (($r.StatusCode -eq 200) -and (-not $soft404)) ("HTTP {0} | Bytes={1}" -f $r.StatusCode, $r.Content.Length)
        if ($route -eq '/ezkertza-berria') {
            $liveOtzCount = ([regex]::Matches($r.Content, 'Otzarreta', 'IgnoreCase')).Count
            Add-Live 'LIVE_EZKERTZA_BERRIA_IDENTIDAD' (($r.Content -match 'Ezkertza') -and ($r.Content -match 'Derio') -and ($r.Content -match '34693693048') -and $liveOtzCount -eq 0) ("hits_Otzarreta_live={0}" -f $liveOtzCount)
        }
    } catch {
        Add-Live ("HTTP {0}" -f $route) $false 'HTTP Error o Timeout'
    }
}

foreach ($oldRoute in @('/otzarreta', '/alianza-otzarreta', '/propuesta-otzarreta', '/restaurante-otzarreta', '/calendario/catering/restaurante-otzarreta')) {
    try {
        $reqRedir = [System.Net.HttpWebRequest]::Create(("{0}{1}" -f $BaseUrl, $oldRoute))
        $reqRedir.Method = 'GET'
        $reqRedir.AllowAutoRedirect = $false
        $reqRedir.Timeout = 10000
        try {
            $resp = [System.Net.HttpWebResponse]$reqRedir.GetResponse()
            $code = [int]$resp.StatusCode
            $loc = $resp.Headers['Location']
            $resp.Close()
            if ($code -in @(301, 308)) {
                Add-Live ("301 {0}" -f $oldRoute) ($loc -match 'ezkertza-berria') ("HTTP {0} -> {1}" -f $code, $loc)
            } else {
                Add-Live ("301 {0}" -f $oldRoute) $false ("Devuelve HTTP {0} directo sin redirect" -f $code)
            }
        } catch [System.Net.WebException] {
            $resp = $_.Exception.Response
            if ($resp) {
                $code = [int]$resp.StatusCode
                $loc = $resp.Headers['Location']
                $resp.Close()
                if ($code -in @(301, 308)) {
                    Add-Live ("301 {0}" -f $oldRoute) ($loc -match 'ezkertza-berria') ("HTTP {0} -> {1}" -f $code, $loc)
                } else {
                    Add-Live ("301 {0}" -f $oldRoute) $false ("HTTP {0} sin redirect 301/308" -f $code)
                }
            } else {
                Add-Live ("301 {0}" -f $oldRoute) $false 'Error de red sin respuesta'
            }
        }
    } catch {
        Add-Live ("301 {0}" -f $oldRoute) $false 'Error sin redirect 301/308'
    }
}

# Sonda multi-turno rapida al motor agentico /api/agents/chat (memoria de sesion)
$agentSession = ("probe-agent-{0}" -f ([guid]::NewGuid().ToString('N').Substring(0,8)))
try {
    $t1Body = @{ message = 'Hola, somos 120 personas para una boda en Ezkertza Berria en Derio el 18 de julio de 2027.'; origin = '/ezkertza-berria'; sessionId = $agentSession } | ConvertTo-Json -Compress
    $null = Invoke-RestMethod -Uri ("{0}/api/agents/chat" -f $BaseUrl) -Method Post -ContentType 'application/json' -Body $t1Body -TimeoutSec 25
    $t2Body = @{ message = 'Recuerdas cuantas personas te dije y que menus encajan con ese aforo?'; origin = '/ezkertza-berria'; sessionId = $agentSession } | ConvertTo-Json -Compress
    $r2 = Invoke-RestMethod -Uri ("{0}/api/agents/chat" -f $BaseUrl) -Method Post -ContentType 'application/json' -Body $t2Body -TimeoutSec 25
    $txt2 = "{0}{1}{2}" -f $r2.reply, $r2.message, $r2.response
    $remembers120 = $txt2 -match '120'
    Add-Live 'LIVE_AGENT_MEMORIA_2TURNOS' ($remembers120 -and $txt2.Length -gt 20) ("recuerda_120={0} | len={1}" -f $remembers120, $txt2.Length)
} catch {
    Add-Live 'LIVE_AGENT_MEMORIA_2TURNOS' $false ("Error /api/agents/chat: {0}" -f $_.Exception.Message)
}

# Bateria completa de 6 turnos (simulate_browser_live.mjs --scenario=agente-bateria)
Write-Host "`n>>> Ejecutando bateria 6 turnos (agente-bateria)..." -ForegroundColor Cyan
$batOut = cmd /c 'node scripts/simulate_browser_live.mjs --scenario=agente-bateria --base=https://www.productoraear.com --headless 2>&1'
$batCode = $LASTEXITCODE
$batTail = ($batOut | Select-Object -Last 1)
Add-Live 'LIVE_SIM_AGENTE_BATERIA_6T' ($batCode -eq 0) ("Exit={0} | {1}" -f $batCode, $batTail)

# 7. SONDA REAL CALL-CENTER-INTAKE (202 + ENTREGA N8N 200)
$payload = @{
    leadId    = ("ear-probe-{0}" -f ([guid]::NewGuid().ToString('N').Substring(0,12)))
    channel   = 'whatsapp'
    intent    = 'tier1_master_probe'
    surface   = 'inline'
    phone     = '+34693693048'
    origin    = '/ezkertza-berria'
    timestamp = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ')
} | ConvertTo-Json -Compress

try {
    $ccResp = Invoke-RestMethod -Uri ("{0}/api/webhooks/call-center-intake" -f $BaseUrl) -Method Post -ContentType 'application/json' -Body $payload -TimeoutSec 15
    Add-Live 'LIVE_INTAKE_SCHEMA_202' ($ccResp.accepted -eq $true) ("accepted={0} | delivered={1} | status={2}" -f $ccResp.accepted, $ccResp.delivered, $ccResp.status)
    Add-Live 'LIVE_N8N_CALL_CENTER_DELIVERY' ($ccResp.delivered -eq $true) ("delivered={0} | status={1}" -f $ccResp.delivered, $ccResp.status)
} catch {
    Add-Live 'LIVE_INTAKE_SCHEMA_202' $false $_.Exception.Message
    Add-Live 'LIVE_N8N_CALL_CENTER_DELIVERY' $false 'No verificado'
}

# 8. SEGURIDAD PERIMETRO ADMIN
foreach ($ep in @('/api/admin/media', '/api/admin/legal', '/api/admin/affiliates', '/api/admin/system/run-script')) {
    try {
        $resp = Invoke-WebRequest -Uri ("{0}{1}" -f $BaseUrl, $ep) -UseBasicParsing -TimeoutSec 10
        Add-Live ("SEC {0}" -f $ep) $false ("EXPUESTO HTTP {0}" -f $resp.StatusCode)
    } catch {
        $sc = if ($_.Exception.Response) { $_.Exception.Response.StatusCode.value__ } else { 0 }
        Add-Live ("SEC {0}" -f $ep) ($sc -in @(401, 403, 405)) ("Bloqueado HTTP {0}" -f $sc)
    }
}

# 9. ACTA DUAL + PORTAPAPELES
$VLoc = if ($LocalFails -eq 0) { 'VERDE (0 FAIL)' } else { "ROJO ({0} FAIL)" -f $LocalFails }
$VLiv = if ($LiveFails -eq 0) { 'VERDE (0 FAIL)' } else { "ROJO ({0} FAIL)" -f $LiveFails }

$lines = @(
    '# ACTA DUAL NIVEL 5 - TIER-1 (52acea99 AGENTE + EZKERTZA BERRIA + N8N)',
    ("- **Fecha UTC:** {0}" -f $UtcNow),
    ("- **HEAD:** ``{0}``" -f $HeadSha),
    ("- **Veredicto LOCAL:** {0}" -f $VLoc),
    ("- **Veredicto LIVE:** {0}" -f $VLiv),
    '',
    '## 1. Compuertas Locales y Cableado Agente',
    '| Bloque | Estado | Detalle |',
    '| --- | --- | --- |'
)
foreach ($x in $LocalRes) { $lines += ("| ``{0}`` | **{1}** | {2} |" -f $x.Bloque, $x.Estado, $x.Detalle) }

$lines += @('', '## 2. Flujos Exportados en n8n-workflows\live_export', '| Flujo | Activo | Webhooks |', '| --- | --- | --- |')
if ($N8nRes.Count -eq 0) { $lines += '| (sin JSON exportados) | false | - |' } else { foreach ($n in $N8nRes) { $lines += ("| {0} | {1} | ``{2}`` |" -f $n.Flujo, $n.Activo, $n.Webhooks) } }

$lines += @('', '## 3. Sondas Live, Agente Multi-Turno, Redirecciones 301 y Centralita', '| Sonda | Estado | Detalle |', '| --- | --- | --- |')
foreach ($x in $LiveRes) { $lines += ("| ``{0}`` | **{1}** | {2} |" -f $x.Sonda, $x.Estado, $x.Detalle) }

$md = $lines -join "`n"
$md | Set-Content -Path 'docs\ACTA_DUAL_TIER1.md' -Encoding UTF8
$md | Set-Clipboard

Write-Host "`n==========================================================" -ForegroundColor Yellow
Write-Host ("  RESUMEN: LOCAL={0} | LIVE={1}" -f $VLoc, $VLiv) -ForegroundColor Yellow
Write-Host "  Acta copiada al portapapeles (pulsa Ctrl + V aqui)." -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Yellow
