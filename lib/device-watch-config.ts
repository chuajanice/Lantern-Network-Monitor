import { isIPv4 } from 'node:net';
import { z } from 'zod';
import { collectorDeviceSchema } from './validation';

function isPrivateIPv4(address: string): boolean {
  if (!isIPv4(address)) return false;
  const [first, second] = address.split('.').map(Number);
  return first === 10 || (first === 172 && second >= 16 && second <= 31) || (first === 192 && second === 168);
}

const deviceSchema = collectorDeviceSchema.pick({ mac: true, hostname: true, kind: true, model: true }).extend({
  ip: z.string().trim().refine(isPrivateIPv4, 'Use an individual private IPv4 address.'),
});
const watchSchema = z.array(deviceSchema).max(12);
const responseSchema = z.array(z.string()).max(12);

export type WatchedDevice = z.infer<typeof deviceSchema>;

export function readWatchedDevices(value: string): WatchedDevice[] {
  let input: unknown;
  try { input = JSON.parse(value); }
  catch { throw new Error('LANTERN_WATCH_DEVICES must be a JSON array.'); }

  const result = watchSchema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new Error('Invalid LANTERN_WATCH_DEVICES entry ' + (issue.path.join('.') || '(list)') + '. ' + issue.message);
  }

  const ips = new Set<string>();
  const macs = new Set<string>();
  for (const device of result.data) {
    if (ips.has(device.ip) || macs.has(device.mac)) throw new Error('Each watched device needs a unique IP and MAC address.');
    ips.add(device.ip);
    macs.add(device.mac);
  }
  return result.data;
}

export function confirmedDevices(devices: WatchedDevice[], probeOutput: string, seenAt: string) {
  const confirmedIps = new Set(responseSchema.parse(JSON.parse(probeOutput)));
  return devices.filter(device => confirmedIps.has(device.ip)).map(device => ({ ...device, seenAt }));
}
