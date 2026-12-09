<#
.SYNOPSIS
  查「教案系統」後端與 Gemini 的用量（唯讀，不會修改任何東西）。

.DESCRIPTION
  1. 讀回線上兩支函式（generatePlan / downloadDocx）的記憶體與最大實例數
  2. 用 Secret Manager 裡的 GEMINI_API_KEY 反查它屬於哪個專案（金鑰只存在記憶體，不顯示、不寫檔）
  3. 讀該專案 Generative Language API 最近 N 天每天的請求數（依狀態碼分類）
  4. 列出該專案綁的帳單帳號（金額要到 Console 看，gcloud 讀不到）

  所有 gcloud 呼叫都經 gcloud-safe.ps1 加逾時；逾時多半是登入過期，
  請改用：Start-Process cmd.exe -ArgumentList '/k','gcloud auth login <帳號>'

.EXAMPLE
  .\scripts\gemini-usage.ps1
  .\scripts\gemini-usage.ps1 -Days 14
#>
param(
  [int]$Days = 8,
  [string]$Project = 'teacher-c571b',
  [string]$Account = 'ipad@mail2.smes.tyc.edu.tw',
  [string]$Region = 'asia-east1',
  [string]$SecretName = 'GEMINI_API_KEY'
)
$ErrorActionPreference = 'Stop'
$gs = "$env:USERPROFILE\.claude\skills\firebase-stack-automation\scripts\gcloud-safe.ps1"

function Invoke-G([int]$t, [string[]]$a) {
  $out = & $gs -TimeoutSec $t -- @a
  if ($LASTEXITCODE -eq 124) { throw 'gcloud 逾時：多半是登入過期，請重新 gcloud auth login' }
  if ($LASTEXITCODE -ne 0) { throw "gcloud 失敗（exit $LASTEXITCODE）" }
  return $out
}

Write-Host "== 1. 線上函式設定（專案 $Project）" -ForegroundColor Cyan
foreach ($svc in 'generateplan', 'downloaddocx') {
  $r = Invoke-G 60 @('run', 'services', 'describe', $svc, "--region=$Region", "--project=$Project", "--account=$Account",
    '--format=value(spec.template.spec.containers[0].resources.limits.memory,spec.template.metadata.annotations[autoscaling.knative.dev/maxScale])')
  $p = ("$r").Trim() -split '\s+'
  '{0,-13} 記憶體 {1}，最大實例數 {2}' -f $svc, $p[0], $p[1]
}

Write-Host "`n== 2. Gemini 金鑰屬於哪個專案" -ForegroundColor Cyan
$key = (Invoke-G 60 @('secrets', 'versions', 'access', 'latest', "--secret=$SecretName", "--project=$Project", "--account=$Account") | Out-String).Trim()
$lookup = Invoke-G 60 @('services', 'api-keys', 'lookup', $key, "--account=$Account") | Out-String
$key = $null
if ($lookup -notmatch 'projects/(\d+)') { throw '反查不到金鑰所屬專案' }
$num = $Matches[1]
$keyProject = (Invoke-G 60 @('projects', 'list', "--account=$Account", "--filter=projectNumber=$num", '--format=value(projectId)') | Out-String).Trim()
if (-not $keyProject) { $keyProject = $num; Write-Warning '此帳號看不到該專案名稱，改用專案編號' }
"金鑰所屬專案：$keyProject"

Write-Host "`n== 3. 最近 $Days 天 Gemini 請求數（Generative Language API）" -ForegroundColor Cyan
$token = (Invoke-G 60 @('auth', 'print-access-token', "--account=$Account") | Out-String).Trim()
$end = [DateTime]::UtcNow
$start = $end.AddDays(-$Days)
$q = @(
  ('filter=' + [uri]::EscapeDataString('metric.type="serviceruntime.googleapis.com/api/request_count" AND resource.labels.service="generativelanguage.googleapis.com"')),
  ('interval.startTime=' + $start.ToString("yyyy-MM-dd'T'HH':'mm':'ss'Z'", [Globalization.CultureInfo]::InvariantCulture)),
  ('interval.endTime=' + $end.ToString("yyyy-MM-dd'T'HH':'mm':'ss'Z'", [Globalization.CultureInfo]::InvariantCulture)),
  'aggregation.alignmentPeriod=86400s',
  'aggregation.perSeriesAligner=ALIGN_SUM',
  'aggregation.crossSeriesReducer=REDUCE_SUM',
  'aggregation.groupByFields=metric.labels.response_code_class'
) -join '&'
$uri = "https://monitoring.googleapis.com/v3/projects/${keyProject}/timeSeries?$q"
try { $resp = Invoke-RestMethod -Uri $uri -TimeoutSec 60 -Headers @{ Authorization = "Bearer $token"; 'x-goog-user-project' = $keyProject } }
catch { $body = ''; if ($_.Exception.Response) { $body = (New-Object IO.StreamReader($_.Exception.Response.GetResponseStream())).ReadToEnd() }; throw "Monitoring API 失敗：$body" }
$token = $null
$rows = @{}
foreach ($s in $resp.timeSeries) {
  $cls = $s.metric.labels.response_code_class
  foreach ($pt in $s.points) {
    $d = $pt.interval.endTime.Substring(0, 10)
    if (-not $rows[$d]) { $rows[$d] = @{} }
    $rows[$d][$cls] = [int]$pt.value.int64Value
  }
}
if ($rows.Count -eq 0) { '（這段期間沒有請求紀錄）' }
else {
  $table = $rows.Keys | Sort-Object | ForEach-Object {
    [pscustomobject]@{ 日期 = $_; 成功_2xx = [int]$rows[$_]['2xx']; 客戶端錯誤_4xx = [int]$rows[$_]['4xx']; 伺服器錯誤_5xx = [int]$rows[$_]['5xx'] }
  }
  $table | Format-Table -AutoSize | Out-String | Write-Host
  '註：最後一列是「最近 24 小時」，不是日曆日；4xx 含 429（被限流）。'
}

Write-Host "== 4. 帳單帳號（金額請到 Console 看）" -ForegroundColor Cyan
$bill = (Invoke-G 60 @('billing', 'projects', 'describe', $keyProject, "--account=$Account", '--format=value(billingEnabled,billingAccountName)') | Out-String).Trim() -split '\s+'
"帳單啟用：$($bill[0])　帳單帳號：$($bill[1])"
$id = ($bill[1] -replace '^billingAccounts/', '')
"報表網址：https://console.cloud.google.com/billing/$id/reports  （專案篩選 $keyProject）"
"注意：此帳單帳號可能多個教學專案共用，金額不等於教案單獨花費。"
