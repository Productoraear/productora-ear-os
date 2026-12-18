$ErrorActionPreference = 'Stop'
$root = 'D:\EAR_OS_V2\EAR_OS_V2'
Get-Content -LiteralPath (Join-Path $root '.env.local') | ForEach-Object {
  if ($_ -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$') {
    $k = $matches[1]; $v = $matches[2].Trim()
    if ($v.StartsWith('"') -and $v.EndsWith('"')) { $v = $v.Substring(1, $v.Length - 2) }
    [Environment]::SetEnvironmentVariable($k, $v, 'Process')
  }
}
$base = $env:COOLIFY_URL.TrimEnd('/')
$appUuid = 'l7nhweihgcgmyi58kqudbzil'
$uri = "$base/api/v1/applications/$appUuid/deployments"
$headers = @{ 'Authorization' = 'Bearer ' + $env:COOLIFY_API_TOKEN; 'Accept' = 'application/json' }
try {
  $r = Invoke-RestMethod -Uri $uri -Headers $headers -TimeoutSec 25
  'HTTP=200'
  $arr = @()
  if ($r -is [System.Array]) { $arr = $r } elseif ($null -ne $r.data) { $arr = @($r.data) } else { $arr = @($r) }
  'COUNT=' + $arr.Count
  $arr | Select-Object -First 6 | ForEach-Object {
    $c = $_.commit
    if ($null -eq $c) { $c = $_.git_commit_sha }
    if ($null -eq $c) { $c = '?' }
    $fin = $_.finished_at
    if ($null -eq $fin) { $fin = 'pending' }
    'uuid=' + $_.deployment_uuid + ' status=' + $_.status + ' commit=' + ([string]$c).Substring(0, [Math]::Min(7, ([string]$c).Length)) + ' created=' + $_.created_at + ' finished=' + $fin
  }
} catch {
  $code = 0
  if ($null -ne $_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
  'HTTP_ERR=' + $code + ' ' + $_.Exception.Message
}
