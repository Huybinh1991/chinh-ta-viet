. "$PSScriptRoot/dung-chung.ps1"
"SHA-256 $((Get-FileHash $Exe).Hash)"
"Chu ky: $((Get-AuthenticodeSignature $Exe).Status)"
"Word tren may: $(Test-Path 'HKLM:\Software\Microsoft\Windows\CurrentVersion\App Paths\Winword.exe')"

'--- Tep khac cua nguoi dung phai con nguyen sau khi go'
New-Item -ItemType Directory -Force $Start | Out-Null
Set-Content "$Start\khac.dotm" 'x'
New-Item -Force $Wef | Out-Null
Set-ItemProperty $Wef 'add-in-khac' 'C:\khac.xml'

'--- Word dang mo: phai dung lai, khong cai'
Copy-Item "$env:SystemRoot\System32\ping.exe" "$env:TEMP\WINWORD.EXE"
$w = Start-Process "$env:TEMP\WINWORD.EXE" '-t 127.0.0.1' -PassThru -WindowStyle Hidden
$p = Start-Process $Exe '/S' -Wait -PassThru
Kiem "tu choi cai (ma $($p.ExitCode))" (($p.ExitCode -ne 0) -and -not (Test-Path $Dir))
Stop-Process $w -Force; Start-Sleep 1

'--- Cai moi'
$p = Start-Process $Exe '/S' -Wait -PassThru
Kiem 'ma ket thuc 0' ($p.ExitCode -eq 0)
DaCai

'--- Cai de len ban cu'
Set-Content "$Dir\manifest.xml" 'cu'
$p = Start-Process $Exe '/S' -Wait -PassThru
Kiem 'ma ket thuc 0' ($p.ExitCode -eq 0)
DaCai
Kiem 'tep cu duoc thay' ((Get-Content "$Dir\manifest.xml" -Raw) -match 'OfficeApp')

'--- Go'
Go
DaGo
Kiem 'tep khac trong STARTUP con nguyen' (Test-Path "$Start\khac.dotm")
Kiem 'add-in khac con nguyen' ((Get-ItemProperty $Wef).'add-in-khac' -eq 'C:\khac.xml')

"Tong so muc hong: $Loi"
exit $Loi
