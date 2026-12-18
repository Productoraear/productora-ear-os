$ErrorActionPreference = 'Stop'
$u = 'https://www.productoraear.com/api/health'
$r = Invoke-WebRequest -Uri $u -Method Get -Headers @{ 'user-agent' = 'EAR-OS-CEO-verify'; 'cache-control' = 'no-cache' } -TimeoutSec 25 -UseBasicParsing
'HTTP=' + $r.StatusCode
$bytes = [System.Text.Encoding]::UTF8.GetBytes($r.Content)
$sha = [System.Security.Cryptography.SHA256]::Create().ComputeHash($bytes)
'BODY_SHA256=' + (($sha | ForEach-Object { $_.ToString('x2') }) -join '')
'BODY_LEN=' + $bytes.Length
$j = $r.Content | ConvertFrom-Json
'buildSha=' + $j.buildSha
'buildSource=' + $j.buildSource
'buildTime=' + $j.buildTime
'probed=' + $j.probed
'source=' + $j.source
'mode=' + $j.mode
'checkedAt=' + $j.checkedAt
'status=' + $j.status
'TS=' + (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
