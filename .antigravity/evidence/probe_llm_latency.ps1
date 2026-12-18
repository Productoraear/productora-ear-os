# Probe aislado de dependencias LLM (coste real de TTFB) — sin secretos en salida
$stats = Join-Path $env:TEMP 'ear_llm_stats.txt'
"# LLM PROBES $(Get-Date -Format o)" | Set-Content -LiteralPath $stats -Encoding UTF8

function Probe($label, $url, $headers, $body) {
  $tmp = Join-Path $env:TEMP ("ear_llm_body_" + [guid]::NewGuid().ToString('N') + ".json")
  [IO.File]::WriteAllText($tmp, $body, (New-Object System.Text.UTF8Encoding($false)))
  $args = @('-sS', '-o', 'NUL', '-w', 'HTTP:%{http_code}|TTFB:%{time_starttransfer}|TOTAL:%{time_total}|ERR:%{errormsg}', '--max-time', '60', '-H', 'Content-Type: application/json', '--data-binary', "@$tmp")
  foreach ($h in $headers) { $args += @('-H', $h) }
  $args += $url
  $meta = & curl.exe @args 2>&1
  $code = $LASTEXITCODE
  Remove-Item $tmp -Force -ErrorAction SilentlyContinue
  "$label EXIT=$code $meta" | Add-Content -LiteralPath $stats -Encoding UTF8
}

# 1. Groq (endpoint de modelos, sin coste de inferencia): aísla red+TLS+auth
$groqKey = $env:GROQ_API_KEY
if ([string]::IsNullOrWhiteSpace($groqKey)) { "groq_key_env=ABSENTE" | Add-Content -LiteralPath $stats }
else { Probe 'GROQ_MODELS' 'https://api.groq.com/openai/v1/models' @("Authorization: Bearer $groqKey") '{}' }

# 2. Gemini (listado de modelos): aísla red+TLS+auth
$gemKey = $env:GEMINI_API_KEY
if ([string]::IsNullOrWhiteSpace($gemKey)) { $gemKey = $env:GOOGLE_API_KEY }
if ([string]::IsNullOrWhiteSpace($gemKey)) { "gemini_key_env=ABSENTE" | Add-Content -LiteralPath $stats }
else { Probe 'GEMINI_MODELS' "https://generativelanguage.googleapis.com/v1beta/models?key=$gemKey" @() '{}' }

# 3. Health del propio sitio (baseline de red al origen, sin LLM)
Probe 'SITE_ROOT' 'https://www.productoraear.com/' @() ''

Get-Content -LiteralPath $stats | ForEach-Object { Write-Host $_ }
