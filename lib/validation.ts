import { isIP } from 'node:net';
import { z } from 'zod';
import { activityKinds, destinationKey, destinationKinds, deviceKinds, normalizedMac } from './types';

const id = z.string().trim().min(1).max(120);
const mac = z.string().trim().max(17).transform(normalizedMac).pipe(z.string().regex(/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/, 'Enter a valid MAC address.'));
const name = z.string().trim().min(1).max(100);
const kind = z.enum(destinationKinds);
const time = z.iso.datetime({ offset: true }).refine(value => {
  const date = Date.parse(value);
  return date >= Date.UTC(2000, 0, 1) && date <= Date.now() + 60_000;
}, 'Use a valid observation time within one minute of the server clock.');

function isDestinationKey(type: (typeof destinationKinds)[number], value: string): boolean {
  try { return Boolean(destinationKey(type, value)); }
  catch { return false; }
}

const ruleFields = {
  action: z.literal('rule.save'),
  id: id.optional(),
  destinationId: id.optional(),
  kind: kind.optional(),
  key: z.string().trim().max(253).optional(),
  name: name.optional(),
  note: z.string().trim().max(200),
};

export const mutationSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('device.save'), id: id.optional(), mac, name: name.max(80), model: z.string().trim().max(100), kind: z.enum(deviceKinds) }),
  z.object({ action: z.literal('device.archive'), id, archived: z.boolean() }),
  z.object(ruleFields).refine(input => input.destinationId || (input.kind && input.key && input.name && isDestinationKey(input.kind, input.key)), 'Choose a destination or enter a valid hostname or app ID.'),
  z.object({ action: z.literal('rule.toggle'), id, enabled: z.boolean() }),
  z.object({ action: z.literal('rule.delete'), id }),
]);

export const collectorDeviceSchema = z.strictObject({
  mac,
  hostname: name.optional(),
  ip: z.string().max(45).refine(value => isIP(value) !== 0, 'Enter a valid IP address.').optional(),
  model: name.optional(),
  kind: z.enum(deviceKinds).optional(),
  seenAt: time.optional(),
});

const collectorEvent = z.strictObject({
  id: id.regex(/^[a-z0-9][a-z0-9._:-]*$/),
  mac,
  kind: z.enum(activityKinds),
  occurredAt: time,
  destination: z.strictObject({ kind, key: z.string().trim().min(1).max(253), name: name.optional() }),
}).superRefine((event, context) => {
  if ((event.kind === 'APP_OPEN') !== (event.destination.kind === 'APP')) {
    context.addIssue({ code: 'custom', message: 'Activity kind and destination kind do not match.' });
  }
  if (!isDestinationKey(event.destination.kind, event.destination.key)) {
    context.addIssue({ code: 'custom', message: 'Send a hostname or app ID without a URL path.' });
  }
});

export const collectorSchema = z.strictObject({
  devices: z.array(collectorDeviceSchema).max(200).default([]),
  events: z.array(collectorEvent).max(200).default([]),
}).refine(batch => batch.devices.length + batch.events.length > 0, 'Provide a device or activity event.');

export async function limitedJson(request: Request, limit: number): Promise<unknown> {
  if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
    throw new Error('Use application/json.');
  }
  const reader = request.body?.getReader();
  if (!reader) throw new Error('Send a JSON request body.');
  const decoder = new TextDecoder();
  let received = 0;
  let text = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(text + decoder.decode());
      received += value.byteLength;
      if (received > limit) throw new Error('Request is too large.');
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}
