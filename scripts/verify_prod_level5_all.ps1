# EAR OS — Sonda única de certificación en producción (PowerShell 5.1)
# Uso:
#   powershell -ExecutionPolicy Bypass -File scripts\verify_prod_level5_all.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\verify_prod_level5_all.ps1 -BaseUrl "https://www.productoraear.com"
param(
  [string]$BaseUrl = 'https://www.productoraear.com',
  [int]$SlaMs = 2500
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$base = $BaseUrl.TrimEnd('/')
$passed = 0
$failed = 0
$results = New-Object System.Collections.Generic.List[object]

function Add-CheckResult {
  param(
    [string]$Group,
    [string]$Name,
    [bool]$Ok,
    [string]$Detail,
    [int]$LatencyMs
  )
  if ($Ok) {
    $script:passed++
    $tag = 'PASS'
  } else {
    $script:failed++
    $tag = 'FAIL'
  }
  $script:results.Add([PSCustomObject]@{
    Status  = $tag
    Group   = $Group
    Check   = $Name
    Latency = "${LatencyMs}ms"
    Detail  = $Detail
  })
  Write-Output "$tag [$Group] $Name (${LatencyMs}ms) => $Detail"
}

function Invoke-HttpRaw {
  param(
    [string]$Url,
    [string]$Method = 'GET',
    [string]$JsonBody = $null,
    [bool]$AllowRedirect = $true,
    [int]$TimeoutSec = 15
  )
  $req = [System.Net.HttpWebRequest]::Create($Url)
  $req.Method = $Method
  $req.Timeout = $TimeoutSec * 1000
  $req.ReadWriteTimeout = $TimeoutSec * 1000
  $req.AllowAutoRedirect = $AllowRedirect
  $req.UserAgent = 'EAR-OS-Prod-Probe/1.0'

  $hasBodyMethod = @('POST', 'PUT', 'PATCH') -contains $Method.ToUpperInvariant()
  if ($hasBodyMethod -and -not [string]::IsNullOrEmpty($JsonBody)) {
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($JsonBody)
    $req.ContentType = 'application/json; charset=utf-8'
    $req.ContentLength = $bytes.Length
    $stream = $req.GetRequestStream()
    $stream.Write($bytes, 0, $bytes.Length)
    $stream.Close()
  }

  $sw = [System.Diagnostics.Stopwatch]::StartNew()
  try {
    $resp = [System.Net.HttpWebResponse]$req.GetResponse()
  } catch [System.Net.WebException] {
    $resp = [System.Net.HttpWebResponse]$_.Exception.Response
    if ($null -eq $resp) {
      $sw.Stop()
      return [PSCustomObject]@{ Status = 0; Body = $_.Exception.Message; Headers = $null; Ms = [int]$sw.ElapsedMilliseconds }
    }
  }
  $sw.Stop()

  $body = ''
  $respStream = $resp.GetResponseStream()
  if ($null -ne $respStream) {
    $reader = New-Object System.IO.StreamReader($respStream, [System.Text.Encoding]::UTF8)
    $body = $reader.ReadToEnd()
    $reader.Close()
  }
  $status = [int]$resp.StatusCode
  $headers = $resp.Headers
  $resp.Close()

  return [PSCustomObject]@{
    Status  = $status
    Body    = $body
    Headers = $headers
    Ms      = [int]$sw.ElapsedMilliseconds
  }
}

Write-Output "=== EAR OS PROD LEVEL-5 PROBE -> $base (SLA < ${SlaMs}ms) ==="

# ------------------------------------------------------------------------------
# 1. CONCIERGE NIVEL 5 (6 pruebas + SLA < 2.500 ms)
# ------------------------------------------------------------------------------
$chatUrl = "$base/api/agents/chat"
$conciergeProbes = @(
  @{
    Name = 'Edwin Toledo sin hora (350 EUR, sin +80)'
    Payload = @{ message = 'Quiero contratar a Edwin Agudelo solista para una boda en Toledo'; pathname = '/' }
    Check = { param($d, $t, $ms) ($ms -lt $SlaMs) -and ($d.agentUsed -ne 'concierge-multi-service') -and ($t -match '350') -and ($t -notmatch '\b430\b') }
  },
  @{
    Name = 'Fecha + 00:59 (350 EUR, hotel 0)'
    Payload = @{ message = 'Quiero reservar a Edwin Agudelo el 15 de agosto de 2027 en Toledo terminando a las 00:59'; pathname = '/' }
    Check = { param($d, $t, $ms) ($ms -lt $SlaMs) -and ($t -match '350') -and ($t -notmatch '\b430\b') -and ($t -notmatch 'horario aproximado') }
  },
  @{
    Name = 'Fecha + 01:30 (430 EUR, hotel +80)'
    Payload = @{ message = 'Quiero reservar a Edwin Agudelo el 15 de agosto de 2027 en Toledo terminando a las 01:30'; pathname = '/' }
    Check = { param($d, $t, $ms) ($ms -lt $SlaMs) -and ($t -match '430(?:\s|\u20AC|,00)*') -and ($t -match '(?<!\d)80(?:\s|\u20AC|,00)*') -and ($t -notmatch 'horario aproximado') }
  },
  @{
    Name = 'Aislamiento /proveedores/alba-pifarre-lleida'
    Payload = @{ message = 'Hola, que servicios ofreceis y teneis disponibilidad para boda en Lleida?'; pathname = '/proveedores/alba-pifarre-lleida' }
    Check = { param($d, $t, $ms) ($ms -lt $SlaMs) -and ($t.Length -gt 15) -and ($t -notmatch 'Alternativa verificada') -and ($t -notmatch 'Studioalonso') }
  },
  @{
    Name = 'Regla 086 Islas (Mallorca -> island-logistics-guard)'
    Payload = @{ message = 'Quiero reservar a Edwin Agudelo en Mallorca el 12 de septiembre de 2027'; pathname = '/' }
    Check = { param($d, $t, $ms) ($ms -lt $SlaMs) -and ($d.agentUsed -eq 'island-logistics-guard') -and ($t -match '693\s?693\s?048') }
  },
  @{
    Name = 'isAvailabilityLookupOnly (sin Ciudad Real / saludo generico)'
    Payload = @{ message = 'Cual es el proximo sabado o domingo que tiene libre Edwin Agudelo en su calendario real?'; pathname = '/' }
    Check = { param($d, $t, $ms) ($ms -lt $SlaMs) -and ($t -notmatch 'Ciudad Real|\b411\s*km|585[,.]50') -and ($t -notmatch 'Hola, soy el Concierge') -and ($t -match '693\s?693\s?048|agenda|disponible') }
  }
)

foreach ($p in $conciergeProbes) {
  $json = $p.Payload | ConvertTo-Json -Compress
  $res = Invoke-HttpRaw -Url $chatUrl -Method 'POST' -JsonBody $json -TimeoutSec 15
  $ok = $false
  $detail = "HTTP=$($res.Status)"
  $replyPreview = ''
  if ($res.Status -eq 200) {
    try {
      $data = $res.Body | ConvertFrom-Json
      $replyText = [string]($data.reply)
      $replyPreview = ($replyText -replace '\s+', ' ').Trim()
      if ($replyPreview.Length -gt 200) { $replyPreview = $replyPreview.Substring(0, 200) }
      $ok = [bool](& $p.Check $data $replyText $res.Ms)
      $detail = "HTTP=200 agent=$($data.agentUsed) slaOk=$($res.Ms -lt $SlaMs)"
    } catch {
      $detail = "JSON_PARSE_ERROR"
      $raw = ([string]$res.Body -replace '\s+', ' ').Trim()
      if ($raw.Length -gt 200) { $raw = $raw.Substring(0, 200) }
      $replyPreview = $raw
    }
  } else {
    $raw = ([string]$res.Body -replace '\s+', ' ').Trim()
    if ($raw.Length -gt 200) { $raw = $raw.Substring(0, 200) }
    $replyPreview = $raw
  }
  Add-CheckResult -Group 'CONCIERGE' -Name $p.Name -Ok $ok -Detail $detail -LatencyMs $res.Ms
  if (-not $ok -and -not [string]::IsNullOrEmpty($replyPreview)) {
    Write-Output "     REPLY_SNIPPET: $replyPreview"
  }
}

# ------------------------------------------------------------------------------
# 2. CATALOGO 1.771 (Contact-Gate + noindex) Y 404 REAL
# ------------------------------------------------------------------------------
$fichaRes = Invoke-HttpRaw -Url "$base/proveedores/google-store-bd2933" -Method 'GET' -AllowRedirect $true
$hasCentralita = $fichaRes.Body -match '693\s?693\s?048'
$leaksPhone = $fichaRes.Body -match '610\s?401\s?301'
$hasNoindex = $fichaRes.Body -match 'noindex'
$fichaOk = ($fichaRes.Status -eq 200) -and $hasCentralita -and (-not $leaksPhone) -and $hasNoindex
Add-CheckResult -Group 'CATALOGO' -Name 'Ficha 1.771 google-store-bd2933' -Ok $fichaOk `
  -Detail "HTTP=$($fichaRes.Status) centralita=$hasCentralita fuga=$leaksPhone noindex=$hasNoindex" -LatencyMs $fichaRes.Ms

$missRes = Invoke-HttpRaw -Url "$base/proveedores/slug-que-no-existe-99999" -Method 'GET' -AllowRedirect $true
Add-CheckResult -Group 'CATALOGO' -Name 'Slug inexistente -> 404 real' -Ok ($missRes.Status -eq 404) `
  -Detail "HTTP=$($missRes.Status)" -LatencyMs $missRes.Ms

# ------------------------------------------------------------------------------
# 3. PERIMETRO AFILIADOS 8B/8C (401 + /f/test -> 307 con cookie HttpOnly)
# ------------------------------------------------------------------------------
$affiliateAuthProbes = @(
  @{ Method = 'GET';  Path = '/api/admin/affiliates/export?type=payouts' },
  @{ Method = 'POST'; Path = '/api/admin/affiliates/broadcast' },
  @{ Method = 'POST'; Path = '/api/admin/affiliates/copilot' },
  @{ Method = 'GET';  Path = '/api/admin/affiliates/clawbacks' },
  @{ Method = 'GET';  Path = '/api/admin/affiliates/payout-batches' },
  @{ Method = 'GET';  Path = '/api/admin/affiliates/deals' },
  @{ Method = 'GET';  Path = '/api/affiliates/v2/list' }
)

foreach ($ap in $affiliateAuthProbes) {
  $body = if ($ap.Method -eq 'POST') { '{}' } else { $null }
  $r = Invoke-HttpRaw -Url "$base$($ap.Path)" -Method $ap.Method -JsonBody $body -AllowRedirect $false
  Add-CheckResult -Group 'AFILIADOS' -Name "$($ap.Method) $($ap.Path)" -Ok ($r.Status -eq 401) `
    -Detail "HTTP=$($r.Status)" -LatencyMs $r.Ms
}

$fRes = Invoke-HttpRaw -Url "$base/f/test" -Method 'GET' -AllowRedirect $false
$setCookie = ''
if ($null -ne $fRes.Headers) {
  $setCookie = [string]$fRes.Headers['Set-Cookie']
}
$hasCid = $setCookie -match 'ear_aff_cid='
$hasHttpOnly = $setCookie -match 'HttpOnly'
$fOk = ($fRes.Status -eq 307) -and $hasCid -and $hasHttpOnly
Add-CheckResult -Group 'AFILIADOS' -Name 'GET /f/test -> 307 + ear_aff_cid HttpOnly' -Ok $fOk `
  -Detail "HTTP=$($fRes.Status) hasCid=$hasCid httpOnly=$hasHttpOnly" -LatencyMs $fRes.Ms

# ------------------------------------------------------------------------------
# RESUMEN
# ------------------------------------------------------------------------------
$total = $passed + $failed
Write-Output ""
Write-Output "=== RESUMEN: $passed/$total PASS (FAIL=$failed) ==="
if ($failed -gt 0) {
  exit 1
}
exit 0
