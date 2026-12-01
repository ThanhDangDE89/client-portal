﻿<#
  Một lệnh để bật / tắt / theo dõi Client Portal (docker compose: postgres + web + pipeline).

    .\run.ps1                 # build lại image và chạy toàn bộ, chờ tới khi sẵn sàng
    .\run.ps1 -Status         # trạng thái các container + /readyz
    .\run.ps1 -Logs [service] # theo dõi log (web | pipeline | postgres)
    .\run.ps1 -Sync [job]     # yêu cầu pipeline chạy ngay qua API: catalog (mặc định) | details
    .\run.ps1 -Test           # kiểm tra contract API giữa frontend và backend
    .\run.ps1 -Stop           # dừng, giữ dữ liệu
    .\run.ps1 -Down           # xoá container, GIỮ dữ liệu
    .\run.ps1 -Fresh          # tạo lại container, giữ dữ liệu
    .\run.ps1 -Clean          # XOÁ database rồi chạy lại
#>
param([switch]$Status, [switch]$Stop, [switch]$Down, [switch]$Fresh, [switch]$Clean, [switch]$Logs, [switch]$Sync, [switch]$Test, [string]$Arg = '')
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

function Get-EnvValue($k) {
  if (-not (Test-Path .env)) { return '' }
  $l = Get-Content .env | Where-Object { $_ -match "^\s*$k=" } | Select-Object -Last 1
  if ($l) { return ($l -replace "^\s*$k=", '' -replace '#.*$', '').Trim() } else { return '' }
}
function Set-EnvValue($k, $v) {
  $c = Get-Content .env -Raw
  if ($c -match "(?m)^$k=") { $c = $c -replace "(?m)^$k=.*$", "$k=$v" } else { $c = $c.TrimEnd() + "`n$k=$v`n" }
  [IO.File]::WriteAllText((Join-Path $PWD '.env'), $c, (New-Object Text.UTF8Encoding $false))
}
function New-Secret { $b = New-Object byte[] 18; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); ([Convert]::ToBase64String($b)) -replace '[+/=]', 'x' }
$Port = Get-EnvValue 'PORT'; if (-not $Port) { $Port = 4000 }
function Test-Ready { try { Invoke-RestMethod "http://localhost:$Port/readyz" -TimeoutSec 3 } catch { $null } }

docker info *> $null; if ($LASTEXITCODE -ne 0) { throw 'Docker chưa chạy. Mở Docker Desktop rồi chạy lại.' }

if ($Status) { docker compose ps -a; $r = Test-Ready; if ($r) { 'web sẵn sàng'; $r | ConvertTo-Json -Depth 4 } else { 'web chưa sẵn sàng' }; exit 0 }
if ($Stop) { docker compose stop; 'đã dừng, dữ liệu giữ nguyên'; exit 0 }
if ($Down) { docker compose down; 'đã xoá container, dữ liệu giữ nguyên'; exit 0 }
if ($Logs) { docker compose logs -f --tail 100 $Arg; exit 0 }
if ($Sync) {
  $job = if ($Arg) { $Arg } else { 'catalog' }
  if ($job -notin 'catalog', 'details') { throw 'job phải là catalog hoặc details' }
  Invoke-RestMethod -Method Post "http://localhost:$Port/api/v1/admin/pipeline/runs" -ContentType 'application/json' `
    -Headers @{ Authorization = 'Bearer ' + (Get-EnvValue 'ADMIN_PASSWORD') } -Body (@{ job = $job } | ConvertTo-Json) | Out-Null
  "đã gửi yêu cầu chạy $job, xem: .\run.ps1 -Logs -Arg pipeline"; exit 0
}
if ($Test) { docker compose exec -T web node tests/contract.test.js; exit $LASTEXITCODE }
if ($Clean) {
  $a = Read-Host 'Xoá TOÀN BỘ dữ liệu (portal, mật khẩu, page, dữ liệu đã kéo)? Gõ "xoa" để xác nhận'
  if ($a -ne 'xoa') { 'đã huỷ'; exit 1 }
  docker compose down -v
}

Write-Host '==> Chuẩn bị .env'
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
foreach ($line in Get-Content .env.example) {
  if ($line -match '^([A-Z0-9_]+)=') { $k = $Matches[1]; if (-not (Select-String -Path .env -Pattern "^$k=" -Quiet)) { Add-Content .env $line -Encoding UTF8; "    thêm $k vào .env" } }
}
if (-not (Get-EnvValue 'ADMIN_PASSWORD')) { Set-EnvValue 'ADMIN_PASSWORD' (New-Secret); Write-Host "    ! đã sinh ADMIN_PASSWORD: $(Get-EnvValue 'ADMIN_PASSWORD')" -ForegroundColor Yellow }
if (-not (Get-EnvValue 'POSTGRES_PASSWORD')) { Set-EnvValue 'POSTGRES_PASSWORD' (New-Secret); '    đã sinh POSTGRES_PASSWORD' }
New-Item -ItemType Directory -Force .env.backups | Out-Null
Copy-Item .env (".env.backups\.env." + (Get-Date -Format 'yyyyMMdd-HHmmss'))

Write-Host '==> Build và khởi động'
if ($Fresh) { docker compose up -d --build --force-recreate } else { docker compose up -d --build }
for ($i = 0; $i -lt 60 -and -not (Test-Ready); $i++) { Start-Sleep 1 }
if (-not (Test-Ready)) { docker compose logs --tail 40 web; throw 'web không lên' }
docker compose ps
Write-Host "ok Trang quản trị : http://admin.localhost:$Port" -ForegroundColor Green
Write-Host "   Webapp project : http://<slug>.localhost:$Port"
