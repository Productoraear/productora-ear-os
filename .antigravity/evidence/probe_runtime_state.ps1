# ¿Dev server o build de producción? Y ¿está vivo el deploy 4ad542e0?
$stats = Join-Path $env:TEMP 'ear_runtime_stats.txt'
"# RUNTIME PROBE $(Get-Date -Format o)" | Set-Content -LiteralPath $stats -Encoding UTF8

# A. Huella de DEV: Next dev sirve /_next/static/chunks/... con nombres estables y expone __next_dev
$home = & curl.exe -sS --max-time 30 'https://www.productoraear.com/' 2>&1 | Out-String
"HOME_DEV_MARKER=" + ([bool]($home -match '__next_dev|webpack-hot-middleware|_next/webpack-hmr')) | Add-Content -LiteralPath $stats
"HOME_NEXT_DATA_TURBOPACK=" + ([bool]($home -match 'turbopack|buildActivity')) | Add-Content -LiteralPath $stats
"HOME_HAS_404_MARKUP=" + ([bool]($home -match 'Not Found|404')) | Add-Content -LiteralPath $stats

# B. /_next/static/chunks: en un build de producción los chunks van hasheados
$chunkRef = [regex]::Match($home, '/_next/static/chunks/[^\"'')\s]+')
if ($chunkRef.Success) {
  $cu = 'https://www.productoraear.com' + $chunkRef.Value
  $cmeta = & curl.exe -sS -o NUL -w 'HTTP:%{http_code}|SIZE:%{size_download}|CACHE:%{time_total}' --max-time 30 $cu 2>&1
  "CHUNK=$($chunkRef.Value) $cmeta" | Add-Content -LiteralPath $stats
} else { 'CHUNK=not-found-in-html' | Add-Content -LiteralPath $stats }

# C. Comportamiento del proxy con cookie de rol inválido (no debe abrir /admin)
$m1 = & curl.exe -sS -o NUL -w 'HTTP:%{http_code}|REDIR:%{redirect_url}' --max-time 30 -H 'Cookie: ear_admin_token=x; ear_role=hacker' 'https://www.productoraear.com/admin' 2>&1
"ADMIN_BAD_ROLE $m1" | Add-Content -LiteralPath $stats
$m2 = & curl.exe -sS -o NUL -w 'HTTP:%{http_code}|REDIR:%{redirect_url}' --max-time 30 -H 'Cookie: ear_admin_token=x; ear_role=artist' 'https://www.productoraear.com/admin' 2>&1
"ADMIN_ARTIST_ROLE $m2" | Add-Content -LiteralPath $stats
$m3 = & curl.exe -sS -o NUL -w 'HTTP:%{http_code}|REDIR:%{redirect_url}' --max-time 30 -H 'Cookie: ear_admin_token=x; ear_role=artist' 'https://www.productoraear.com/portal/artista' 2>&1
"PORTAL_ARTIST_ROLE $m3" | Add-Content -LiteralPath $stats
$m4 = & curl.exe -sS -o NUL -w 'HTTP:%{http_code}|REDIR:%{redirect_url}' --max-time 30 -H 'Cookie: ear_admin_token=x; ear_role=hacker' 'https://www.productoraear.com/portal/artista' 2>&1
"PORTAL_BAD_ROLE $m4" | Add-Content -LiteralPath $stats

Get-Content -LiteralPath $stats | ForEach-Object { Write-Host $_ }
