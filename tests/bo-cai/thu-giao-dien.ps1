. "$PSScriptRoot/dung-chung.ps1"
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type @'
using System; using System.Text; using System.Runtime.InteropServices;
public class W {
  public delegate bool P(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(P p, IntPtr l);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetDlgItem(IntPtr h, int id);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  public static IntPtr Cua(uint pid) { IntPtr r = IntPtr.Zero;
    EnumWindows((h, l) => { uint q; GetWindowThreadProcessId(h, out q); if (q == pid && IsWindowVisible(h)) { r = h; return false; } return true; }, IntPtr.Zero); return r; }
  public static string Chu(IntPtr h) { var s = new StringBuilder(300); GetWindowText(h, s, 300); return s.ToString(); }
}
'@
[Console]::OutputEncoding = [Text.Encoding]::UTF8
New-Item -ItemType Directory -Force anh | Out-Null
function Chup($ten) {
  $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds
  $i = New-Object Drawing.Bitmap $b.Width, $b.Height
  [Drawing.Graphics]::FromImage($i).CopyFromScreen(0, 0, 0, 0, $b.Size); $i.Save("$PWD/anh/$ten.png")
}
$p = Start-Process $Exe -PassThru
for ($n = 1; $n -le 4; $n++) {
  $h = [IntPtr]::Zero
  for ($i = 0; $i -lt 40 -and $h -eq [IntPtr]::Zero; $i++) { Start-Sleep -Milliseconds 500; if ($p.HasExited) { break }; $h = [W]::Cua([uint32]$p.Id) }
  if ($p.HasExited) { break }
  Start-Sleep 2; [W]::SetForegroundWindow($h) | Out-Null; Start-Sleep 1
  $nut = [W]::GetDlgItem($h, 1)
  "Man hinh ${n}: '$([W]::Chu($h))', nut '$([W]::Chu($nut))'"
  Chup "man-$n"
  [W]::PostMessage($nut, 0x00F5, [IntPtr]::Zero, [IntPtr]::Zero) | Out-Null
  Start-Sleep 3
}
$p.WaitForExit(20000) | Out-Null
Kiem 'bo cai tu dong lai' $p.HasExited
if (-not $p.HasExited) { $p.Kill() }
DaCai
Go
DaGo
"Tong so muc hong: $Loi"
exit $Loi
