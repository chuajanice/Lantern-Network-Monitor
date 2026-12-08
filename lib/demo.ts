import type { Activity, Destination, Device, Mutation, Workspace } from './types';
import { destinationKey, normalizedMac } from './types';

export function makeDemo(base = new Date()): Workspace {
  const ago = (minutes: number) => new Date(base.getTime() - minutes * 60_000).toISOString();
  const devices: Device[] = [
    { id: 'macbook', name: 'Studio MacBook', model: 'MacBook Air M2', kind: 'LAPTOP' },
    { id: 'iphone', name: 'Studio iPhone', model: 'iPhone 15 Pro', kind: 'PHONE' },
    { id: 'pixel', name: 'Pixel 8', model: 'Google Pixel 8', kind: 'PHONE' },
    { id: 'ipad', name: 'Living Room iPad', model: 'iPad Air (5th gen)', kind: 'TABLET' },
    { id: 'tv', name: 'Living Room TV', model: 'Samsung QLED Q60C', kind: 'TV' },
    { id: 'console', name: 'Game Room Console', model: 'PlayStation 5', kind: 'CONSOLE' },
    { id: 'laptop', name: 'Study Laptop', model: 'Lenovo IdeaPad Slim 5', kind: 'LAPTOP' },
    { id: 'reader', name: 'Kindle Paperwhite', model: 'Kindle Paperwhite 11', kind: 'TABLET' },
  ].map((device, index) => ({
    ...device, kind: device.kind as Device['kind'], ip: '192.168.1.' + (21 + index), hostname: null,
    mac: '02:00:5e:10:00:' + (21 + index).toString(16),
    lastSeenAt: ago(index < 6 ? index * 0.5 : 89 + index * 11), archived: false,
  }));
  const destinations: Destination[] = [
    { id: 'youtube', name: 'YouTube', key: 'youtube.com', kind: 'WEBSITE' },
    { id: 'google', name: 'Google', key: 'google.com', kind: 'WEBSITE' },
    { id: 'spotify', name: 'Spotify', key: 'com.spotify.music', kind: 'APP' },
    { id: 'github', name: 'GitHub', key: 'github.com', kind: 'WEBSITE' },
    { id: 'tiktok', name: 'TikTok', key: 'tiktok.com', kind: 'WEBSITE' },
    { id: 'netflix', name: 'Netflix', key: 'com.netflix.mediaclient', kind: 'APP' },
    { id: 'discord', name: 'Discord', key: 'discord.com', kind: 'WEBSITE' },
  ];
  const recent: Activity[] = [
    { deviceId: 'macbook', destinationId: 'github', kind: 'VISIT', occurredAt: ago(2) },
    { deviceId: 'iphone', destinationId: 'spotify', kind: 'APP_OPEN', occurredAt: ago(4) },
    { deviceId: 'pixel', destinationId: 'tiktok', kind: 'VISIT', occurredAt: ago(6) },
    { deviceId: 'ipad', destinationId: 'youtube', kind: 'VISIT', occurredAt: ago(11) },
    { deviceId: 'tv', destinationId: 'netflix', kind: 'APP_OPEN', occurredAt: ago(16) },
    { deviceId: 'console', destinationId: 'discord', kind: 'VISIT', occurredAt: ago(19) },
  ].map((event, index) => ({ ...event, id: 'recent-' + index }) as Activity);
  const activity = [...recent];
  const counts = [8, 13, 10, 18, 13, 21, 8, 17, 12, 18, 9, 15];
  counts.forEach((count, bin) => {
    for (let i = 0; i < count; i++) {
      const destination = destinations[(i * 3 + bin) % 7];
      activity.push({
        id: 'sample-' + bin + '-' + i,
        deviceId: devices[(i + bin * 3) % 8].id,
        destinationId: destination.id,
        kind: i % 8 === 7 && destination.kind === 'WEBSITE' ? 'DNS_LOOKUP' : destination.kind === 'APP' ? 'APP_OPEN' : 'VISIT',
        occurredAt: ago((12 - bin) * 120 - 40 + i * 2),
      });
    }
  });
  return {
    devices, destinations, activity, truncated: false,
    rules: [
      { id: 'rule-1', destinationId: 'tiktok', enabled: true, note: 'Social media restriction during study hours.' },
      { id: 'rule-2', destinationId: 'discord', enabled: false, note: 'Review messaging activity when this rule is active.' },
    ],
  };
}

export function changeDemo(data: Workspace, change: Mutation): Workspace {
  const result = structuredClone(data);
  if (change.action === 'device.save') {
    const mac = normalizedMac(change.mac);
    if (!/^([a-f0-9]{2}:){5}[a-f0-9]{2}$/.test(mac)) throw new Error('Enter a valid MAC address.');
    if (!change.id && result.devices.some(device => device.mac === mac)) throw new Error('That MAC address is already registered.');
    const { name, model, kind } = change;
    const existing = result.devices.find(device => device.id === change.id);
    const values = { name, model: model || null, kind };
    if (existing) Object.assign(existing, values);
    else result.devices.push({ ...values, mac, id: crypto.randomUUID(), hostname: null, ip: null, lastSeenAt: null, archived: false });
  }
  if (change.action === 'device.archive') {
    const device = result.devices.find(device => device.id === change.id);
    if (device) device.archived = change.archived;
  }
  if (change.action === 'rule.save') {
    let selected = result.destinations.find(destination => destination.id === change.destinationId);
    if (!selected && change.kind && change.key && change.name) {
      const key = destinationKey(change.kind, change.key);
      selected = result.destinations.find(destination => destination.key === key && destination.kind === change.kind);
      if (!selected) {
        selected = { id: crypto.randomUUID(), key, kind: change.kind, name: change.name };
        result.destinations.push(selected);
      }
    }
    if (!selected) throw new Error('Choose or add a destination.');
    if (result.rules.some(rule => rule.destinationId === selected.id && rule.id !== change.id)) throw new Error('This destination already has a rule.');
    const existing = result.rules.find(rule => rule.id === change.id);
    if (existing) Object.assign(existing, { destinationId: selected.id, note: change.note });
    else result.rules.push({ id: crypto.randomUUID(), destinationId: selected.id, note: change.note, enabled: true });
  }
  if (change.action === 'rule.toggle') {
    const rule = result.rules.find(rule => rule.id === change.id);
    if (rule) rule.enabled = change.enabled;
  }
  if (change.action === 'rule.delete') result.rules = result.rules.filter(rule => rule.id !== change.id);
  return result;
}
