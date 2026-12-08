import { Prisma } from '../generated/prisma/client';
import type { z } from 'zod';
import { db } from './database';
import { destinationKey, type Workspace } from './types';
import { collectorSchema, mutationSchema } from './validation';

const WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const EVENT_LIMIT = 10_000;

export async function readWorkspace(): Promise<Workspace> {
  const [devices, destinations, activity, rules] = await db.$transaction([
    db.device.findMany({ orderBy: { createdAt: 'asc' } }),
    db.destination.findMany({ orderBy: { name: 'asc' } }),
    db.activity.findMany({
      where: { occurredAt: { gte: new Date(Date.now() - WINDOW_MS) } },
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      take: EVENT_LIMIT + 1,
      select: { id: true, deviceId: true, destinationId: true, kind: true, occurredAt: true },
    }),
    db.rule.findMany({ orderBy: { createdAt: 'asc' } }),
  ]);

  return {
    devices: devices.map(({ createdAt: _createdAt, ...device }) => ({ ...device, lastSeenAt: device.lastSeenAt?.toISOString() ?? null })),
    destinations,
    activity: activity.slice(0, EVENT_LIMIT).map(event => ({ ...event, occurredAt: event.occurredAt.toISOString() })),
    rules: rules.map(({ createdAt: _createdAt, ...rule }) => rule),
    truncated: activity.length > EVENT_LIMIT,
  };
}

export async function changeWorkspace(change: z.infer<typeof mutationSchema>) {
  switch (change.action) {
    case 'device.save': {
      const data = { name: change.name, model: change.model || null, kind: change.kind };
      if (change.id) await db.device.update({ where: { id: change.id }, data });
      else await db.device.create({ data: { ...data, mac: change.mac } });
      break;
    }
    case 'device.archive':
      await db.device.update({ where: { id: change.id }, data: { archived: change.archived } });
      break;
    case 'rule.save':
      await db.$transaction(async tx => {
        let destinationId = change.destinationId;
        if (!destinationId && change.kind && change.key && change.name) {
          const key = destinationKey(change.kind, change.key);
          const kind = change.kind;
          const destination = await tx.destination.upsert({
            where: { kind_key: { kind, key } },
            create: { kind, key, name: change.name },
            update: {},
          });
          destinationId = destination.id;
        }
        if (!destinationId) throw new Error('Missing destination');
        const data = { destinationId, note: change.note };
        if (change.id) await tx.rule.update({ where: { id: change.id }, data });
        else await tx.rule.create({ data });
      });
      break;
    case 'rule.toggle':
      await db.rule.update({ where: { id: change.id }, data: { enabled: change.enabled } });
      break;
    case 'rule.delete':
      await db.rule.delete({ where: { id: change.id } });
      break;
  }
}

export async function collect(batch: z.infer<typeof collectorSchema>) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.$transaction(async tx => {
        const deviceIds = new Map<string, string>();
        for (const item of batch.devices) {
          const { seenAt, mac, model, kind, ...observed } = item;
          const device = await tx.device.upsert({
            where: { mac },
            create: { mac, model, kind, ...observed, lastSeenAt: seenAt ? new Date(seenAt) : null },
            update: seenAt ? {} : observed,
          });
          if (seenAt) await tx.device.updateMany({
            where: { id: device.id, OR: [{ lastSeenAt: null }, { lastSeenAt: { lt: new Date(seenAt) } }] },
            data: { ...observed, lastSeenAt: new Date(seenAt) },
          });
          if (model) await tx.device.updateMany({ where: { id: device.id, model: null }, data: { model } });
          deviceIds.set(mac, device.id);
        }

        const knownIds = new Set(batch.events.length ? (await tx.activity.findMany({
          where: { externalId: { in: batch.events.map(event => event.id) } },
          select: { externalId: true },
        })).map(event => event.externalId) : []);
        const rows = [];
        const destinations = new Map<string, string>();
        for (const event of batch.events) {
          if (knownIds.has(event.id)) continue;
          knownIds.add(event.id);
          let deviceId = deviceIds.get(event.mac);
          if (!deviceId) {
            const device = await tx.device.upsert({ where: { mac: event.mac }, create: { mac: event.mac }, update: {} });
            deviceId = device.id;
            deviceIds.set(event.mac, deviceId);
          }
          const { kind, name } = event.destination;
          const key = destinationKey(kind, event.destination.key);
          const identity = kind + ':' + key;
          let destinationId = destinations.get(identity);
          if (!destinationId) {
            const destination = await tx.destination.upsert({
              where: { kind_key: { kind, key } }, create: { kind, key, name: name ?? key.slice(0, 100) }, update: {},
            });
            destinationId = destination.id;
            destinations.set(identity, destinationId);
          }
          rows.push({ deviceId, destinationId, externalId: event.id, kind: event.kind, occurredAt: new Date(event.occurredAt) });
        }
        const events = rows.length ? await tx.activity.createMany({ data: rows, skipDuplicates: true }) : { count: 0 };
        return { devices: batch.devices.length, events: events.count, duplicates: batch.events.length - events.count };
      }, { timeout: 30_000 });
    } catch (error) {
      if (attempt >= 2 || !(error instanceof Prisma.PrismaClientKnownRequestError) || !['P2002', 'P2034'].includes(error.code)) throw error;
    }
  }
}
