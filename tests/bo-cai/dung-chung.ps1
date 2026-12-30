$ErrorActionPreference = 'Stop'
$Url  = 'https://github.com/Huybinh1991/chinh-ta-viet/releases/latest/download/CaiDat-RaSoatVanBan.exe'
$Exe  = Join-Path $env:TEMP 'CaiDat-RaSoatVanBan.exe'
$Dir  = Join-Path $env:LOCALAPPDATA 'RaSoatVanBan'
$Start = Join-Path $env:APPDATA 'Microsoft\Word\STARTUP'
$Files = @("$Dir\manifest.xml", "$Dir\app.ico", "$Dir\GoCaiDat.exe", "$Start\ChinhTaViet.dotm",
           "$Start\ChinhTaViet\ctv-engine.js", "$Start\ChinhTaViet\vn-dict.js")
$Wef  = 'HKCU:\Software\Microsoft\Office\16.0\WEF\Developer'
$Un   = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\RaSoatVanBan'
$Id   = '47245177-f1ed-452f-94a0-f8b3e1e161d8'
$script:Loi = 0
function Kiem($ten, $dung) { if ($dung) { "DAT   $ten" } else { "HONG  $ten"; $script:Loi++ } }
function DaCai {
  $f = @($Files | Where-Object { -not (Test-Path $_) })
  Kiem "du 6 tep $f" ($f.Count -eq 0)
  Kiem 'Word duoc khai bao add-in' ((Get-ItemProperty $Wef -EA SilentlyContinue).$Id -eq "$Dir\manifest.xml")
  Kiem 'co trong danh sach ung dung' ((Get-ItemProperty $Un -EA SilentlyContinue).DisplayVersion -eq '1.3.0')
}
function DaGo {
  $f = @($Files + $Dir + "$Start\ChinhTaViet" | Where-Object { Test-Path $_ })
  Kiem "khong con tep $f" ($f.Count -eq 0)
  Kiem 'het khai bao add-in' (-not (Get-ItemProperty $Wef -EA SilentlyContinue).$Id)
  Kiem 'het trong danh sach ung dung' (-not (Test-Path $Un))
}
# _?= giữ trình gỡ chạy tại chỗ nên chờ được; bản thân nó không tự xóa nên dùng cách thường rồi đợi.
function Go { Start-Process "$Dir\GoCaiDat.exe" '/S' -Wait; for ($i=0; $i -lt 40 -and (Test-Path $Dir); $i++) { Start-Sleep -Milliseconds 500 } }
if (-not (Test-Path $Exe)) { Invoke-WebRequest $Url -OutFile $Exe }
