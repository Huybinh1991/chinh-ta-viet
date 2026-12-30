# Chạy bộ máy của bản offline theo đúng cách macro gọi (htmlfile + JScript), trên cscript 64 và 32 bit.
. "$PSScriptRoot/dung-chung.ps1"
(Get-CimInstance Win32_OperatingSystem).Caption + ' ' + [Environment]::OSVersion.Version
Start-Process $Exe '/S' -Wait
$vbs = "$env:TEMP\thu.vbs"
@"
On Error Resume Next
Function R(p)
  Set s = CreateObject("ADODB.Stream"): s.Type = 2: s.Charset = "utf-8": s.Open: s.LoadFromFile p: R = s.ReadText(-1): s.Close
End Function
Sub B(t)
  If Err.Number = 0 Then WScript.Echo "  ok   " & t Else WScript.Echo "  LOI  " & t & ": " & Hex(Err.Number) & " " & Err.Description
  Err.Clear
End Sub
Sub Thu(ten, kieu)
  On Error Resume Next
  WScript.Echo ten
  Set h = CreateObject("htmlfile"): B "tao htmlfile"
  If kieu = 1 Then h.write "<html><head><meta http-equiv='X-UA-Compatible' content='IE=8'></head><body></body></html>": B "write IE=8"
  If kieu = 2 Then h.write "<html><body></body></html>": B "write khong meta"
  If kieu = 3 Then h.open: B "open": h.write "<html><head><meta http-equiv='X-UA-Compatible' content='IE=8'></head><body></body></html>": B "write"
  Set w = h.parentWindow: B "parentWindow"
  w.execScript R("$Start\ChinhTaViet\vn-dict.js"), "JScript": B "nap tu dien"
  w.execScript R("$Start\ChinhTaViet\ctv-engine.js"), "JScript": B "nap bo may"
  p = w.ctvPing(): B "ctvPing = " & p
  x = w.ctvSpellBegin("", "1"): B "ctvSpellBegin"
  x = w.ctvSpellChunk("C" & ChrW(244) & "ng an " & ChrW(273) & ChrW(7843) & " s" & ChrW(225) & "c minh v" & ChrW(7909) & " vi" & ChrW(7879) & "c."): B "so loi tim thay = " & x
End Sub
Thu "Cach macro dang dung", 1
Thu "Khong co the meta", 2
Thu "Goi open truoc", 3
Thu "Khong write", 0
"@ | Set-Content $vbs -Encoding Unicode
'== 64 bit'; $a = (& "$env:SystemRoot\System32\cscript.exe" //nologo $vbs 2>&1 | Out-String); $a
'== 32 bit'; $b = (& "$env:SystemRoot\SysWOW64\cscript.exe" //nologo $vbs 2>&1 | Out-String); $b
Go
