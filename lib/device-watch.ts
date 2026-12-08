import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { confirmedDevices, readWatchedDevices, type WatchedDevice } from './device-watch-config';
import { collect } from './workspace';

const callPowerShell = promisify(execFile);
const interval = 30_000;
const state = globalThis as typeof globalThis & { lanternWatchRunning?: boolean };

async function probeLocalDevices(devices: WatchedDevice[]) {
  // Only IPs and canonical MAC addresses, never labels or credentials, enter the command.
  const targets = Buffer.from(JSON.stringify(devices.map(({ ip, mac }) => ({ ip, mac })))).toString('base64');
  const command = `
$ErrorActionPreference = 'Stop'
$decoded = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${targets}'))
$targets = ConvertFrom-Json -InputObject $decoded
$matched = @()
$ping = New-Object System.Net.NetworkInformation.Ping
try {
  foreach ($target in $targets) {
    $path = @(Find-NetRoute -RemoteIPAddress $target.ip -ErrorAction SilentlyContinue)
    if ($path | Where-Object { $_.IPAddress -eq $target.ip }) { continue }
    $route = $path | Where-Object {
      $_.CimClass.CimClassName -eq 'MSFT_NetRoute' -and
      $_.NextHop -eq '0.0.0.0' -and $_.DestinationPrefix -ne '0.0.0.0/0'
    } | Select-Object -First 1
    if (-not $route) { continue }

    $filter = @{
      IPAddress = $target.ip
      InterfaceIndex = $route.InterfaceIndex
      AddressFamily = 'IPv4'
      ErrorAction = 'SilentlyContinue'
    }
    $before = Get-NetNeighbor @filter | Where-Object {
      $_.LinkLayerAddress -and $_.LinkLayerAddress -ne '00-00-00-00-00-00'
    } | Select-Object -First 1
    if ($before -and ($before.LinkLayerAddress -replace '-', ':') -ine $target.mac) { continue }

    try { $reply = $ping.Send($target.ip, 1000) } catch { continue }
    if ($reply.Status -ne 'Success') { continue }

    $neighbor = Get-NetNeighbor @filter | Where-Object {
      ($_.LinkLayerAddress -replace '-', ':') -ieq $target.mac
    } | Select-Object -First 1
    if ($neighbor) { $matched += $target.ip }
  }
} finally {
  $ping.Dispose()
}
ConvertTo-Json -InputObject $matched -Compress
`;

  const powershell = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const encoded = Buffer.from(command, 'utf16le').toString('base64');
  const { stdout } = await callPowerShell(powershell, ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
    windowsHide: true, timeout: 25_000, maxBuffer: 64 * 1024,
  });
  return confirmedDevices(devices, stdout, new Date().toISOString());
}

export function startDeviceWatch() {
  if (state.lanternWatchRunning) return;
  if (process.platform !== 'win32') {
    console.warn('[Lantern] Device watch requires Windows.');
    return;
  }

  let devices: WatchedDevice[];
  try { devices = readWatchedDevices(process.env.LANTERN_WATCH_DEVICES || '[]'); }
  catch (failure) {
    console.warn('[Lantern] Device watch was disabled.', failure instanceof Error ? failure.message : '');
    return;
  }
  if (!devices.length) return;

  state.lanternWatchRunning = true;
  console.info('[Lantern] Watching ' + devices.length + (devices.length === 1 ? ' configured device.' : ' configured devices.'));
  let reportedFailure = false;

  async function poll() {
    try {
      const observations = await probeLocalDevices(devices);
      if (observations.length) await collect({ devices: observations, events: [] });
      if (reportedFailure) console.info('[Lantern] Device checks resumed.');
      reportedFailure = false;
    } catch (failure) {
      if (!reportedFailure) {
        const code = (failure as NodeJS.ErrnoException)?.code;
        console.warn('[Lantern] Device check failed. Check Windows PowerShell and the database. ' + (code ?? ''));
        reportedFailure = true;
      }
    } finally {
      setTimeout(() => void poll(), interval).unref();
    }
  }
  void poll();
}
