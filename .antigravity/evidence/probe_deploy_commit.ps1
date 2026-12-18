# ¿Qué commit sirve producción? (sin secretos: solo sha cortos)
$stats = Join-Path $env:TEMP 'ear_commit_stats.txt'
"# COMMIT PROBE $(Get-Date -Format o)" | Set-Content -LiteralPath $stats -Encoding UTF8
$html = & curl.exe -sS --max-time 30 'https://www.productoraear.com/' 2>&1
$joined = ($html | Out-String)
# Next.js publica su commit en el HTML si experimental.gitSha está activo; si no, buscamos cualquier sha40
$shas = [regex]::Matches($joined, '\b[0-9a-f]{40}\b') | ForEach-Object { $_.Value } | Select-Object -Unique
if ($shas) { foreach ($s in $shas) { "SHA $s" | Add-Content -LiteralPath $stats } } else { "SHA none-in-html" | Add-Content -LiteralPath $stats }
$bid = [regex]::Match($joined, '/_next/static/([^/"]+)/')
"BUILD_PATH=$($bid.Groups[1].Value)" | Add-Content -LiteralPath $stats -Encoding UTF8
$etag = & curl.exe -sS -o NUL -D - --max-time 30 -H 'Cache-Control: no-cache' 'https://www.productoraear.com/portal/artista' 2>&1
($etag | Where-Object { $_ -match '^(HTTP/|etag:|last-modified:|age:|x-vercel|x-matched-path)' }) | ForEach-Object { "H $_" | Add-Content -LiteralPath $stats -Encoding UTF8 }
# Comparativa: /admin exige sesión (307) — comportamiento de la build ANTERIOR también
$admin = & curl.exe -sS -o NUL -w 'ADMIN HTTP:%{http_code}' --max-time 30 'https://www.productoraear.com/admin' 2>&1
"$admin" | Add-Content -LiteralPath $stats
Get-Content -LiteralPath $stats | ForEach-Object { Write-Host $_ }
