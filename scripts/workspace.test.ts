import assert from 'node:assert/strict';
import test from 'node:test';
import { changeDemo, makeDemo } from '../lib/demo';
import { confirmedDevices, readWatchedDevices } from '../lib/device-watch-config';
import { confirmed, destinationKey } from '../lib/types';
import { collectorSchema, limitedJson, mutationSchema } from '../lib/validation';

const mac = '02:00:5e:10:00:21';
const time = new Date().toISOString();

test('website keys discard case and trailing dots and reject URLs', () => {
  assert.equal(destinationKey('WEBSITE', ' ExAmPlE.com. '), 'example.com');
  assert.equal(destinationKey('WEBSITE', 'www.example.com'), 'www.example.com');
  assert.throws(() => destinationKey('WEBSITE', 'https://example.com/path'), /hostname/);
  assert.throws(() => destinationKey('WEBSITE', '127.0.0.1'), /hostname/);
  assert.equal(destinationKey('APP', 'Com.Example.App'), 'com.example.app');
});

test('collector accepts device inventory and rejects future timestamps and incompatible evidence', () => {
  const current = { occurredAt: time, id: 'browser:1', mac };
  assert.equal(collectorSchema.safeParse({ devices: [{ mac, ip: '192.168.1.2', hostname: 'test' }] }).success, true);
  assert.equal(collectorSchema.safeParse({ events: [{ ...current, kind: 'VISIT', destination: { kind: 'WEBSITE', key: 'example.com' } }] }).success, true);
  assert.equal(collectorSchema.safeParse({ events: [{ ...current, kind: 'APP_OPEN', destination: { kind: 'WEBSITE', key: 'example.com' } }] }).success, false);
  assert.equal(collectorSchema.safeParse({ devices: [{ mac, ip: 'not-an-ip' }] }).success, false);
  assert.equal(collectorSchema.safeParse({ devices: [{ mac, seenAt: new Date(Date.now() + 120_000).toISOString() }] }).success, false);
  assert.equal(collectorSchema.safeParse({ devices: [{ mac, fullUrl: 'https://example.com/private' }] }).success, false);
});

test('DNS evidence is excluded from confirmed activity', () => {
  const destination = { kind: 'WEBSITE', key: 'example.com' };
  assert.equal(collectorSchema.safeParse({ events: [{ id: 'dns:1', mac, occurredAt: time, kind: 'DNS_LOOKUP', destination }] }).success, true);
  const events = makeDemo().activity;
  assert.ok(events.some(event => event.kind === 'DNS_LOOKUP'));
  assert.ok(events.filter(confirmed).every(event => event.kind === 'VISIT' || event.kind === 'APP_OPEN'));
});

test('rule lifecycle preserves destinations and activity, and disallows duplicates', () => {
  const data = makeDemo();
  const add = { action: 'rule.save', kind: 'WEBSITE', name: 'Example', key: 'Example.com.', note: 'Study hours' } as const;
  assert.equal(mutationSchema.safeParse(add).success, true);
  const updated = changeDemo(data, add);
  const rule = updated.rules.at(-1)!;
  assert.equal(updated.destinations.find(item => item.id === rule.destinationId)?.key, 'example.com');
  assert.throws(() => changeDemo(updated, add), /already has a rule/);
  const paused = changeDemo(updated, { action: 'rule.toggle', id: rule.id, enabled: false });
  assert.equal(paused.rules.find(item => item.id === rule.id)?.enabled, false);
  const removed = changeDemo(paused, { action: 'rule.delete', id: rule.id });
  assert.deepEqual(removed.activity, data.activity);
  assert.ok(removed.destinations.some(item => item.id === rule.destinationId));
});

test('archive and restore preserve device identity and activity', () => {
  const data = makeDemo();
  const first = data.devices[0];
  const archived = changeDemo(data, { action: 'device.archive', id: first.id, archived: true });
  assert.equal(archived.devices[0].archived, true);
  const restored = changeDemo(archived, { action: 'device.archive', id: first.id, archived: false });
  assert.deepEqual(restored, data);
  const changed = changeDemo(restored, { action: 'device.save', id: first.id, mac: '02:00:00:00:00:01', model: 'New label', name: 'Renamed', kind: 'LAPTOP' });
  assert.equal(changed.devices[0].mac, first.mac);
});

test('JSON requests enforce media type and byte limits', async () => {
  const makeRequest = (body: string, type: string) => new Request('http://localhost/', { method: 'POST', body, headers: { 'Content-Type': type } });
  await assert.rejects(limitedJson(makeRequest('{}', 'text/plain'), 8), /application\/json/);
  await assert.rejects(limitedJson(makeRequest('{"long": 42}', 'application/json'), 4), /too large/);
  assert.deepEqual(await limitedJson(makeRequest('{"ok":true}', 'application/json'), 64), { ok: true });
});

test('device watch validates explicit private IP and MAC pairs', () => {
  const ownPhone = { ip: '192.168.254.34', mac: '02-00-5E-10-00-21', hostname: 'My phone', kind: 'PHONE' };
  const devices = readWatchedDevices(JSON.stringify([ownPhone]));
  assert.deepEqual(devices, [{ ...ownPhone, mac }]);
  assert.throws(() => readWatchedDevices(JSON.stringify([{ ...ownPhone, ip: '8.8.8.8' }])), /private IPv4/);
  assert.throws(() => readWatchedDevices(JSON.stringify([{ ...ownPhone, ip: '192.168.254.0/24' }])), /private IPv4/);
  assert.throws(() => readWatchedDevices(JSON.stringify([{ ...ownPhone, mac: 'missing' }])), /MAC address/);
  assert.throws(() => readWatchedDevices(JSON.stringify([ownPhone, { ...ownPhone, ip: '192.168.254.41' }])), /unique IP and MAC/);
  assert.throws(() => readWatchedDevices(JSON.stringify([ownPhone, { ...ownPhone, mac: '02:00:5e:10:00:22' }])), /unique IP and MAC/);
  assert.throws(() => readWatchedDevices('invalid JSON'), /JSON array/);
});

test('device watch submits only confirmed devices and stores no activity events', () => {
  const phone = { ip: '192.168.254.34', mac };
  const laptop = { ip: '192.168.254.35', mac: '02:00:5e:10:00:22' };
  const devices = readWatchedDevices(JSON.stringify([phone, laptop]));
  const observations = confirmedDevices(devices, '["192.168.254.35","192.168.254.36"]', time);
  assert.deepEqual(observations, [{ ...laptop, seenAt: time }]);
  assert.deepEqual(collectorSchema.parse({ devices: observations }), { devices: observations, events: [] });
  assert.deepEqual(confirmedDevices(devices, '[]', time), []);
});
