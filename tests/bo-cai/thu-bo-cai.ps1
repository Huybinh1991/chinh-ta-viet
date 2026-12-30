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

'--- Bo may offline chay trong JScript cua Windows nhu macro goi'
$vbs = "$env:TEMP\thu.vbs"
@"
Function R(p)
  Set s = CreateObject("ADODB.Stream"): s.Type = 2: s.Charset = "utf-8": s.Open: s.LoadFromFile p: R = s.ReadText(-1): s.Close
End Function
Set h = CreateObject("htmlfile")
h.write "<html><head><meta http-equiv='X-UA-Compatible' content='IE=8'></head><body></body></html>"
Set w = h.parentWindow
w.execScript R("$Start\ChinhTaViet\vn-dict.js"), "JScript"
w.execScript R("$Start\ChinhTaViet\ctv-engine.js"), "JScript"
WScript.Echo w.ctvPing()
w.ctvSpellBegin "", "0"
w.ctvSpellChunk "C" & ChrW(244) & "ng an " & ChrW(273) & ChrW(7843) & " s" & ChrW(225) & "c minh v" & ChrW(7909) & " vi" & ChrW(7879) & "c."
r0 = w.ctvSpellResult()
WScript.Echo "loi: " & UBound(Split(r0, ChrW(30))) + 1 & " dai " & Len(r0)
"@ | Set-Content $vbs -Encoding Unicode
$ra = (cscript //nologo $vbs 2>&1 | Out-String); $ra
Kiem 'nap duoc tu dien' ($ra -match 'ok dict')
Kiem 'tim ra loi trong cau thu' ($ra -match 'dai [1-9]')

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
