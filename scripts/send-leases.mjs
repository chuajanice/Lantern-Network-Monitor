import { isIPv4 } from 'node:net';

const url = new URL('/api/collect', process.env.LANTERN_COLLECTOR_URL || 'http://127.0.0.1:3000');
if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {
  throw new Error('Point the collector at the local HTTP workspace.');
}
const token = process.env.LANTERN_COLLECTOR_TOKEN;
if (!token || token.length < 32) throw new Error('Set LANTERN_COLLECTOR_TOKEN before sending leases.');
if (process.stdin.isTTY) throw new Error('Pipe the dnsmasq lease file to standard input.');

let leases = '';
for await (const chunk of process.stdin.setEncoding('utf8')) {
  leases += chunk;
  if (leases.length > 1_048_576) throw new Error('Lease input is too large.');
}
const now = Math.floor(Date.now() / 1000);
const devices = new Map();
for (const line of leases.trim().split(/\r?\n/)) {
  const [expiry, mac, ip, hostname] = line.trim().split(/\s+/);
  if (!mac || !/^([a-f\d]{2}:){5}[a-f\d]{2}$/i.test(mac) || !isIPv4(ip)) continue;
  if (!/^\d+$/.test(expiry) || (Number(expiry) !== 0 && Number(expiry) < now)) continue;
  devices.set(mac.toLowerCase(), { mac, ip, ...(hostname && hostname !== '*' ? { hostname: hostname.slice(0, 100) } : {}) });
}
const items = [...devices.values()];
for (let offset = 0; offset < items.length; offset += 200) {
  const result = await fetch(url, {
    method: 'POST', redirect: 'error',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ devices: items.slice(offset, offset + 200) }),
    signal: AbortSignal.timeout(35_000),
  });
  if (!result.ok) throw new Error('Could not import leases (' + result.status + ').');
}
console.log('Imported ' + items.length + ' current IPv4 leases.');
