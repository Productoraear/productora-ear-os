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
$uri = $base + '/api/v1/deployments/applications/l7nhweihgcgmyi58kqudbzil'
$r = Invoke-RestMethod -Uri $uri -Headers $headers -TimeoutSec 25
'TOP_TYPE=' + $r.GetType().Name
$rows = @()
if ($r -is [System.Array]) { $rows = $r } elseif ($null -ne $r.deployments) { $rows = @($r.deployments) } else { $rows = @($r) }
'ROWS=' + $rows.Count
foreach ($row in $rows) {
  '--- RECORD ---'
  $row.PSObject.Properties | ForEach-Object {
    $val = $_.Value
    if ($null -eq $val) { $val = 'null' }
    elseif ($val -is [System.Object[]]) { $val = '[array len=' + $val.Count + ']' }
    '   ' + $_.Name + ' = ' + ([string]$val)
  }
}
