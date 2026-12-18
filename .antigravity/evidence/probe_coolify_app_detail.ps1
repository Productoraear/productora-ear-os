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
$uuid = 'l7nhweihgcgmyi58kqudbzil'
$args = @(
  "/api/v1/applications/$uuid",
  "/api/v1/deployments",
  "/api/v1/deployments/applications/$uuid"
)
foreach ($p in $args) {
  $uri = $base + $p
  try {
    $r = Invoke-RestMethod -Uri $uri -Headers $headers -TimeoutSec 20
    if ($p -eq "/api/v1/applications/$uuid") {
      "PATH=$p HTTP=200"
      '   fqdn=' + $r.fqdn
      '   git_repository=' + $r.git_repository
      '   git_branch=' + $r.git_branch
      '   git_commit_sha=' + $r.git_commit_sha
      '   build_pack=' + $r.build_pack
      '   status=' + $r.status
      '   updated_at=' + $r.updated_at
    } else {
      $arr = @()
      if ($r -is [System.Array]) { $arr = $r } elseif ($null -ne $r.data) { $arr = @($r.data) } else { $arr = @($r) }
      "PATH=$p HTTP=200 COUNT=" + $arr.Count
      $arr | Select-Object -First 8 | ForEach-Object {
        '   status=' + $_.status + ' created=' + $_.created_at + ' finished=' + $_.finished_at + ' commit=' + $_.commit
      }
    }
  } catch {
    $code = 0
    if ($null -ne $_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
    "PATH=$p HTTP_ERR=$code"
  }
}
