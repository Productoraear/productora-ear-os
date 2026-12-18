$ErrorActionPreference = 'Continue'
$root = 'D:\EAR_OS_V2\EAR_OS_V2'
Get-Content -LiteralPath (Join-Path $root '.env.local') | ForEach-Object {
  if ($_ -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$') {
    $k = $matches[1]; $v = $matches[2].Trim()
    if ($v.StartsWith('"') -and $v.EndsWith('"')) { $v = $v.Substring(1, $v.Length - 2) }
    [Environment]::SetEnvironmentVariable($k, $v, 'Process')
  }
}
$base = $env:COOLIFY_URL.TrimEnd('/')
$headers = @{ 'Authorization' = 'Bearer ' + $env:COOLIFY_API_TOKEN; 'Accept' = 'application/json' }
foreach ($p in @('/api/v1/applications', '/api/v1/projects', '/api/v1/version')) {
  $uri = $base + $p
  try {
    $r = Invoke-RestMethod -Uri $uri -Headers $headers -TimeoutSec 20
    $arr = @()
    if ($r -is [System.Array]) { $arr = $r } elseif ($null -ne $r.data) { $arr = @($r.data) } else { $arr = @($r) }
    "PATH=$p HTTP=200 COUNT=" + $arr.Count
    $arr | Select-Object -First 12 | ForEach-Object { '   uuid=' + $_.uuid + ' name=' + $_.name }
  } catch {
    $code = 0
    if ($null -ne $_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
    "PATH=$p HTTP_ERR=$code"
  }
}
