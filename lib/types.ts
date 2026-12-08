export const deviceKinds = ['PHONE', 'LAPTOP', 'TABLET', 'TV', 'CONSOLE', 'OTHER'] as const;
export const destinationKinds = ['WEBSITE', 'APP'] as const;
export const activityKinds = ['VISIT', 'APP_OPEN', 'DNS_LOOKUP'] as const;

export type DeviceKind = (typeof deviceKinds)[number];
export type DestinationKind = (typeof destinationKinds)[number];
export type ActivityKind = (typeof activityKinds)[number];

export type Device = {
  id: string;
  mac: string;
  name: string | null;
  model: string | null;
  hostname: string | null;
  ip: string | null;
  kind: DeviceKind;
  lastSeenAt: string | null;
  archived: boolean;
};

export type Destination = { id: string; key: string; name: string; kind: DestinationKind };
export type Activity = { id: string; deviceId: string; destinationId: string; kind: ActivityKind; occurredAt: string };
export type Rule = { id: string; destinationId: string; note: string; enabled: boolean };
export type Workspace = {
  devices: Device[];
  destinations: Destination[];
  activity: Activity[];
  rules: Rule[];
  truncated: boolean;
};

export type Mutation =
  | { action: 'device.save'; id?: string; mac: string; name: string; model: string; kind: DeviceKind }
  | { action: 'device.archive'; id: string; archived: boolean }
  | { action: 'rule.save'; id?: string; destinationId?: string; kind?: DestinationKind; key?: string; name?: string; note: string }
  | { action: 'rule.toggle'; id: string; enabled: boolean }
  | { action: 'rule.delete'; id: string };

export const deviceLabel = (device: Device) => device.name || device.hostname || device.model || 'Unnamed device';
export const activityLabel = { VISIT: 'Website visit', APP_OPEN: 'App opened', DNS_LOOKUP: 'DNS lookup' };
export const confirmed = (event: Activity) => event.kind !== 'DNS_LOOKUP';
export const normalizedMac = (value: string) => value.trim().toLowerCase().replaceAll('-', ':');

export function destinationKey(kind: DestinationKind, value: string): string {
  const key = value.trim().toLowerCase();
  if (kind === 'APP') {
    if (/^[a-z0-9][a-z0-9._-]{0,119}$/.test(key)) return key;
    throw new Error('Enter an app ID such as com.example.app.');
  }
  if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?\.?$/.test(key)) {
    throw new Error('Enter a hostname such as example.com.');
  }
  return key.replace(/\.$/, '');
}
