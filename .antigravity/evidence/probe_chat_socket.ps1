# Probe aislado de /api/agents/chat (Mega Script 2 · sockets) — 3 corridas
$ErrorActionPreference = 'Continue'
$tmp = Join-Path $env:TEMP 'ear_chat_probe.json'
$payload = '{"message":"Cuanto cuesta el show solista y como reservo la fecha?","providerSlug":"edwin-agudelo","pathname":"/artistas/edwin-agudelo"}'
[IO.File]::WriteAllText($tmp, $payload, (New-Object System.Text.UTF8Encoding($false)))
$url = 'https://www.productoraear.com/api/agents/chat'
$resp = Join-Path $env:TEMP 'ear_chat_resp.json'
$stats = Join-Path $env:TEMP 'ear_chat_stats.txt'
"# RUNS" | Set-Content -LiteralPath $stats -Encoding UTF8
foreach ($i in 1..3) {
  $meta = & curl.exe -sS -o $resp -w 'HTTP:%{http_code}|CONNECT:%{time_connect}|TTFB:%{time_starttransfer}|TOTAL:%{time_total}|SIZE:%{size_download}|ERR:%{errormsg}' --max-time 90 --retry 0 -H 'Content-Type: application/json' --data-binary "@$tmp" $url 2>&1
  $code = $LASTEXITCODE
  $bodyLen = 0
  $head = ''
  if (Test-Path $resp) {
    $body = [IO.File]::ReadAllText($resp, (New-Object System.Text.UTF8Encoding($false)))
    $bodyLen = $body.Length
    $flat = ($body -replace '\s+', ' ')
    if ($flat.Length -gt 220) { $flat = $flat.Substring(0, 220) }
    $head = $flat
  }
  "RUN=$i EXIT=$code $meta BODY_LEN=$bodyLen" | Add-Content -LiteralPath $stats -Encoding UTF8
  "SAMPLE=$head" | Add-Content -LiteralPath $stats -Encoding UTF8
  Start-Sleep -Seconds 1
}
Get-Content -LiteralPath $stats | ForEach-Object { Write-Host $_ }

