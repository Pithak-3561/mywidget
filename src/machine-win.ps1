# Reads the state of this computer while the machine window is open. Read-only. One JSON line about every two seconds.
param([int]$Parent)
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
Add-Type -TypeDefinition @'
using System;using System.Runtime.InteropServices;
public static class SysRead{
 [DllImport("kernel32.dll")]static extern bool GetSystemTimes(out long i,out long k,out long u);
 [StructLayout(LayoutKind.Sequential)]struct M{public uint len,load;public ulong tp,ap,tf,af,tv,av,ae;}
 [DllImport("kernel32.dll")]static extern bool GlobalMemoryStatusEx(ref M m);
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode)]static extern IntPtr CreateFile(string n,uint a,uint sh,IntPtr sec,uint c,uint f,IntPtr t);
 [DllImport("kernel32.dll")]static extern bool DeviceIoControl(IntPtr h,uint c,IntPtr i,uint il,[Out]byte[] o,uint ol,out uint r,IntPtr v);
 [DllImport("kernel32.dll")]static extern bool CloseHandle(IntPtr h);
 // per physical disk: bytes read, bytes written, idle time, query time (100 ns)
 public static long[] Disk(int n){var h=CreateFile("\\\\.\\PhysicalDrive"+n,0,3,IntPtr.Zero,3,0,IntPtr.Zero);if(h.ToInt64()==-1)return null;try{var b=new byte[88];uint r;if(!DeviceIoControl(h,0x70020,IntPtr.Zero,0,b,88,out r,IntPtr.Zero))return null;return new[]{BitConverter.ToInt64(b,0),BitConverter.ToInt64(b,8),BitConverter.ToInt64(b,32),BitConverter.ToInt64(b,56)};}finally{CloseHandle(h);}}
 public static long[] Times(){long i,k,u;GetSystemTimes(out i,out k,out u);return new[]{i,k+u};}
 public static double[] Mem(){var m=new M();m.len=(uint)Marshal.SizeOf(m);GlobalMemoryStatusEx(ref m);return new double[]{m.tp,m.tp-m.ap};}
}
'@
$cores=[Environment]::ProcessorCount;$t0=[SysRead]::Times();$last=@{};$clock=[Diagnostics.Stopwatch]::StartNew();$net0=$null;$disk0=@{}
$smi=(Get-Command nvidia-smi.exe -ErrorAction SilentlyContinue).Source
$s=@{}
while(Get-Process -Id $Parent -ErrorAction SilentlyContinue){
 try{
  $dt=$clock.Elapsed.TotalSeconds;$clock.Restart();$d=@{}
  $t=[SysRead]::Times();$tot=$t[1]-$t0[1];$d.cpu=if($tot -gt 0){[Math]::Max([double]0,100.0*(1-($t[0]-$t0[0])/$tot))}else{0.0};$t0=$t
  $m=[SysRead]::Mem();$d.ramTotal=$m[0];$d.ramUsed=$m[1];$d.ram=100.0*$m[1]/$m[0]
  $s.At='disk';$d.disk=0.0;$d.diskRead=0.0;$d.diskWrite=0.0;for($z=0;$z -lt 8;$z++){$v=[SysRead]::Disk($z);if($null -eq $v){continue};$o=$disk0[$z];if($o -and $dt -gt 0){$qt=$v[3]-$o[3];if($qt -gt 0){$d.disk=[Math]::Max([double]$d.disk,[Math]::Min([double]100,100.0*(1-($v[2]-$o[2])/$qt)))};$d.diskRead+=($v[0]-$o[0])/$dt;$d.diskWrite+=($v[1]-$o[1])/$dt};$disk0[$z]=$v}
  $s.At='net';$rx=0.0;$tx=0.0;foreach($i in [Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()){if($i.OperationalStatus -eq 'Up' -and $i.NetworkInterfaceType -in 'Ethernet','Wireless80211','GigabitEthernet' -and $i.GetIPProperties().GatewayAddresses.Count){$v=$i.GetIPStatistics();$rx+=$v.BytesReceived;$tx+=$v.BytesSent}}
  if($net0 -and $dt -gt 0){$d.down=[Math]::Max([double]0,($rx-$net0[0])/$dt);$d.up=[Math]::Max([double]0,($tx-$net0[1])/$dt)}else{$d.down=0.0;$d.up=0.0};$net0=@($rx,$tx)
  $s.At='gpu';if($smi){$g=(& $smi --query-gpu=utilization.gpu,memory.used,memory.total,temperature.gpu --format=csv,noheader,nounits|Select-Object -First 1) -split ',';if($g.Count -eq 4){$d.gpu=[double]$g[0];$d.vUsed=[double]$g[1];$d.vTotal=[double]$g[2];$d.temp=[double]$g[3]}}
  $s.At='drives';$d.drives=@([IO.DriveInfo]::GetDrives()|Where-Object{$_.DriveType -eq 'Fixed' -and $_.IsReady}|ForEach-Object{@{n=$_.Name.Substring(0,2);free=[double]$_.TotalFreeSpace;total=[double]$_.TotalSize}})
  $s.At='procs';$now=@{};$by=@{};foreach($p in [Diagnostics.Process]::GetProcesses()){$x=$p.ProcessName;if($p.Id -eq 0){$p.Dispose();continue}
   if(-not $by[$x]){$by[$x]=@{n=$x;c=0.0;m=0.0;k=0}};$b=$by[$x];$b.k++;$b.m+=$p.WorkingSet64
   try{$u=$p.TotalProcessorTime.TotalSeconds;$now[$p.Id]=$u;if($last.ContainsKey($p.Id) -and $dt -gt 0){$b.c+=[Math]::Max([double]0,($u-$last[$p.Id])/$dt/$cores*100)}}catch{};$p.Dispose()}
  $first=$last.Count -eq 0;$last=$now
  $d.top=@($by.Values|Sort-Object @{e={[Math]::Round($_.c,1)};Descending=$true},@{e={$_.m};Descending=$true}|Select-Object -First 6)
  if(-not $first){[Console]::Out.WriteLine((ConvertTo-Json $d -Compress -Depth 4));[Console]::Out.Flush()}
 }catch{[Console]::Error.WriteLine("$_ at $($s.At)")}
 Start-Sleep -Milliseconds 1700
}
