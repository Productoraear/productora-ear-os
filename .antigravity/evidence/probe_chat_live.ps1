[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$out = "$env:TEMP\ear_chat_probe.txt"
$body = '{"message":"Cuanto cuesta el show solista en Mentrida y cuanto es la fianza?","providerSlug":"edwin-agudelo","pathname":"/artistas/edwin-agudelo"}'
$sw = [Diagnostics.Stopwatch]::StartNew()
try {
  $req = [System.Net.HttpWebRequest]::Create('https://www.productoraear.com/api/agents/chat')
  $req.Method = 'POST'
  $req.ContentType = 'application/json; charset=utf-8'
  $req.Timeout = 80000
  $req.ReadWriteTimeout = 80000
  $req.UserAgent = 'EAR-probe/1.0'
  $b = [Text.Encoding]::UTF8.GetBytes($body)
  $req.ContentLength = $b.Length
  $s = $req.GetRequestStream(); $s.Write($b, 0, $b.Length); $s.Close()
  $resp = $req.GetResponse(); $sw.Stop()
  $sr = New-Object IO.StreamReader($resp.GetResponseStream(), [Text.Encoding]::UTF8)
  $txt = $sr.ReadToEnd(); $sr.Close(); $resp.Close()
  $head = if ($txt.Length -gt 700) { $txt.Substring(0, 700) } else { $txt }
  "CHAT -> HTTP $([int]$resp.StatusCode) in $([Math]::Round($sw.Elapsed.TotalSeconds,2))s`r`n$head" | Set-Content -Path $out -Encoding UTF8
} catch {
  $sw.Stop()
  "CHAT -> ERROR after $([Math]::Round($sw.Elapsed.TotalSeconds,2))s: $($_.Exception.Message)" | Set-Content -Path $out -Encoding UTF8
}
