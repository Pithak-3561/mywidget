# Types MYWIDGET_TEXT and Enter into the console of process MYWIDGET_PID. Exit 0: sent.
$ErrorActionPreference = 'Stop'
$target = [int]$env:MYWIDGET_PID
$born = (Get-Process -Id $target).StartTime.ToFileTimeUtc()
if ([string]$born -ne $env:MYWIDGET_BORN) { exit 3 }
Add-Type -TypeDefinition @'
using System; using System.ComponentModel; using System.Runtime.InteropServices; using System.Threading;
public static class Typer {
  [StructLayout(LayoutKind.Explicit, CharSet = CharSet.Unicode, Size = 20)]
  struct Rec { [FieldOffset(0)] public ushort Type; [FieldOffset(4)] public int Down; [FieldOffset(8)] public ushort Repeat; [FieldOffset(10)] public ushort Key; [FieldOffset(12)] public ushort Scan; [FieldOffset(14)] public char Char; [FieldOffset(16)] public uint State; }
  [DllImport("kernel32.dll")] static extern bool FreeConsole();
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool AttachConsole(uint pid);
  [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern IntPtr CreateFile(string n, uint a, uint s, IntPtr sec, uint c, uint f, IntPtr t);
  [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode, EntryPoint = "WriteConsoleInputW")] static extern bool WriteConsoleInput(IntPtr h, Rec[] r, uint n, out uint done);
  static void Put(IntPtr h, string s, ushort key) {
    var r = new Rec[s.Length * 2];
    for (int i = 0; i < r.Length; i++) r[i] = new Rec { Type = 1, Down = 1 - i % 2, Repeat = 1, Key = key, Char = s[i / 2] };
    uint n; if (!WriteConsoleInput(h, r, (uint)r.Length, out n) || n != r.Length) throw new Win32Exception();
  }
  public static void Send(int pid, string text) {
    FreeConsole();
    if (!AttachConsole((uint)pid)) throw new Win32Exception();
    var h = CreateFile("CONIN$", 0xC0000000, 3, IntPtr.Zero, 3, 0, IntPtr.Zero);
    if (h.ToInt64() == -1) throw new Win32Exception();
    Put(h, text, 0);
    Thread.Sleep(500); // Enter on its own, or it is taken as part of a paste
    Put(h, "\r", 13);
  }
}
'@
[Typer]::Send($target, $env:MYWIDGET_TEXT)
