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
$rows = @()
if ($r -is [System.Array]) { $rows = $r } elseif ($null -ne $r.deployments) { $rows = @($r.deployments) } else { $rows = @($r) }
'DEPLOYMENTS=' + $rows.Count
$keep = @('deployment_uuid', 'status', 'commit', 'created_at', 'updated_at', 'finished_at', 'deploy_started_at', 'commit_message', 'is_api', 'rollback', 'git_type', 'application_name')
foreach ($row in $rows) {
  '---'
  foreach ($k in $keep) {
    $p = $row.PSObject.Properties[$k]
    if ($null -ne $p) {
      $v = [string]$p.Value
      if ($k -eq 'commit_message') { $v = $v.Substring(0, [Math]::Min(70, $v.Length)) }
      '   ' + $k + ' = ' + $v
    }
  }
}
