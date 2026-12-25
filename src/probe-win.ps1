# Tells the widget which development programs run and which ports they listen on. Read-only. One JSON line whenever something changed.
param([int]$Parent)
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
Add-Type -TypeDefinition @"
using System;using System.Collections.Generic;using System.Runtime.InteropServices;
public static class Ports{
 [DllImport("iphlpapi.dll")]static extern uint GetExtendedTcpTable(IntPtr t,ref int size,bool order,int family,int cls,uint res);
 // listening TCP ports as "port:process" (table class 3: listeners with their owner)
 public static string Listening(){var all=new SortedSet<string>();
  foreach(int fam in new[]{2,23}){int size=0;GetExtendedTcpTable(IntPtr.Zero,ref size,false,fam,3,0);size+=4096;IntPtr p=Marshal.AllocHGlobal(size);
   try{if(GetExtendedTcpTable(p,ref size,false,fam,3,0)!=0)continue;int n=Marshal.ReadInt32(p),row=fam==2?24:56,po=fam==2?8:20,io=fam==2?20:52;
    for(int i=0;i<n;i++){int b=4+i*row,v=Marshal.ReadInt32(p,b+po);all.Add((((v&0xFF)<<8)|((v>>8)&0xFF))+":"+Marshal.ReadInt32(p,b+io));}}
   finally{Marshal.FreeHGlobal(p);}}
  return string.Join(" ",all);}}
"@
$tools = 'node','dotnet','docker','java','cargo','go','bun','php','python','pytest','pip','uvicorn','flask','streamlit','deno'
$names = @{}; foreach ($n in $tools + 'cmd','bash','sh','pwsh','powershell','claude') { $names[$n] = $n -in $tools }
$query = 'SELECT ProcessId,ParentProcessId,Name,CommandLine,CreationDate FROM Win32_Process WHERE ' + (@($names.Keys | ForEach-Object { "Name='$_.exe'" }) -join ' OR ')
$epoch = [DateTime]'1970-01-01'
$held = @{}; $ports = $null; $dock = $null; $stale = $true; $asked = [DateTime]::MinValue; $over = @()
while (Get-Process -Id $Parent -ErrorAction SilentlyContinue) {
  try {
    $live = @{}; $d = $false
    foreach ($p in [Diagnostics.Process]::GetProcesses()) {
      $n = $p.ProcessName
      if ($n -eq 'com.docker.backend') { $d = $true }
      if (-not $names.ContainsKey($n)) { $p.Dispose(); continue }
      $live[$p.Id] = 1
      if ($held.ContainsKey($p.Id)) { $p.Dispose(); continue }
      if ($names[$n]) { try { [void]$p.Handle } catch {} } # keeps the exit code readable after the end
      $held[$p.Id] = $p; $stale = $true
    }
    foreach ($id in @($held.Keys)) {
      if ($live[$id]) { continue }
      $code = $null; try { if ($held[$id].HasExited) { $code = $held[$id].ExitCode } } catch {}
      $over += , @($id, $code); $held[$id].Dispose(); $held.Remove($id)
    }
    $out = @{}
    if ($over.Count) { $out.over = @($over); $over = @() }
    if ($stale -and ([DateTime]::Now - $asked).TotalSeconds -ge 1.8) {
      $asked = [DateTime]::Now; $stale = $false
      $out.procs = @(Get-CimInstance -Query $query | ForEach-Object { @{ pid = [int]$_.ProcessId; ppid = [int]$_.ParentProcessId; name = $_.Name -replace '\.exe$'; cmd = [string]$_.CommandLine; born = ($_.CreationDate.ToUniversalTime() - $epoch).TotalSeconds } })
    }
    $l = [Ports]::Listening(); if ($l -ne $ports) { $ports = $l; $out.ports = $l }
    if ($d -ne $dock) { $dock = $d; $out.docker = $d }
    if ($out.Count) { [Console]::Out.WriteLine((ConvertTo-Json $out -Compress -Depth 4)); [Console]::Out.Flush() }
  } catch { [Console]::Error.WriteLine("$_") }
  Start-Sleep -Milliseconds 1000
}
