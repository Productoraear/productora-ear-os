# Probe de despliegue: ¿Coolify sirve el commit 4ad542e0?
$stats = Join-Path $env:TEMP 'ear_deploy_stats.txt'
"# DEPLOY PROBE $(Get-Date -Format o)" | Set-Content -LiteralPath $stats -Encoding UTF8

# 1. Portales privados SIN cookies: deben caer a /login (307). Comparar cuerpo/estado.
foreach ($path in @('/portal/artista', '/artist', '/dashboard/paciente-cero', '/studio/artist', '/admin')) {
  $meta = & curl.exe -sS -o NUL -w 'HTTP:%{http_code}|REDIR:%{redirect_url}|TIME:%{time_total}' --max-time 30 "https://www.productoraear.com$path" 2>&1
  "PRIV $path EXIT=$LASTEXITCODE $meta" | Add-Content -LiteralPath $stats -Encoding UTF8
}

# 2. Huella de build: Next.js emite un buildId; se compara su edad/consistencia
$html = & curl.exe -sS --max-time 30 'https://www.productoraear.com/login' 2>&1
$buildId = ''
if ($html -match '/_next/static/([^/]+)/_buildManifest\.js') { $buildId = $Matches[1] }
"BUILD_ID=$buildId" | Add-Content -LiteralPath $stats -Encoding UTF8

# 3. Cabeceras de despliegue (si el proxy responde, las cabeceras x-ear-* existen)
$hdrs = & curl.exe -sS -o NUL -D - --max-time 30 'https://www.productoraear.com/portal/artista' 2>&1
($hdrs | Where-Object { $_ -match '^(HTTP/|location:|x-ear-|x-powered-by:|server:|date:)' }) | ForEach-Object { "HDR $_" | Add-Content -LiteralPath $stats -Encoding UTF8 }

Get-Content -LiteralPath $stats | ForEach-Object { Write-Host $_ }
