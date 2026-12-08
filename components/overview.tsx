'use client';

import { useEffect, useState } from 'react';
import { Activity as Pulse, ArrowDownRight, ArrowRight, BarChart3, Clock3, MonitorSmartphone, Radio, ShieldAlert, Wifi } from 'lucide-react';
import type { Activity, Destination, Device, Workspace } from '../lib/types';
import { activityLabel, deviceLabel } from '../lib/types';
import { dateAndTime, DestinationIcon, DeviceIcon, Empty, isRecent, readableTime } from './ui';

const binCount = 12;

function ActivityChart({ events, now, days }: { events: Activity[]; now: number; days: number }) {
  const [timeZone, setTimeZone] = useState('UTC');
  useEffect(() => setTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone), []);
  const span = days * 86400_000;
  const start = now - span;
  const bins = Array.from({ length: binCount }, () => ({ websites: 0, apps: 0 }));
  for (const event of events) {
    const index = Math.min(binCount - 1, Math.floor((Date.parse(event.occurredAt) - start) / (span / binCount)));
    if (index < 0) continue;
    if (event.kind === 'VISIT') bins[index].websites++;
    if (event.kind === 'APP_OPEN') bins[index].apps++;
  }
  const peak = Math.max(4, ...bins.map(bin => bin.websites + bin.apps));
  const step = Math.ceil(peak / 4);
  const total = step * 4;

  function rangeLabel(index: number) {
    const date = new Date(start + (span / binCount) * index);
    return new Intl.DateTimeFormat('en', days === 1
      ? { hour: 'numeric', timeZone } : { month: 'short', day: 'numeric', timeZone }).format(date);
  }

  return <section className="panel chart-panel">
    <div className="section-heading">
      <div><h2>Activity over time</h2><p>Confirmed visits and app opens</p></div>
      <div className="legend"><span><i />Websites</span><span><i />Apps</span></div>
    </div>
    <div className="chart" aria-label="Website and app activity over time">
      <div className="chart-axis" aria-hidden="true">{[4, 3, 2, 1, 0].map(value => <span key={value}>{step * value}</span>)}</div>
      <div className="chart-plot">
        <div className="chart-grid" aria-hidden="true">{[4, 3, 2, 1, 0].map(value => <i key={value} />)}</div>
        <div className="bars">
          {bins.map((bin, index) => (
            <div className="bar-slot" key={index}>
              <div tabIndex={0} className="bar-stack" aria-label={rangeLabel(index) + ', ' + bin.websites + ' website visits, ' + bin.apps + ' app opens'}>
                <span className="bar-web" style={{ height: (bin.websites / total) * 100 + '%' }} />
                <span className="bar-app" style={{ height: (bin.apps / total) * 100 + '%' }} />
                <div aria-hidden="true" className="bar-tip"><strong>{rangeLabel(index)}</strong>{bin.websites} visits · {bin.apps} opens</div>
              </div>
            </div>
          ))}
        </div>
        <div className="chart-times" aria-hidden="true">{[0, 2, 4, 6, 8, 10, 12].map(index => <span key={index}>{rangeLabel(index)}</span>)}</div>
      </div>
    </div>
  </section>;
}

export function EventList({ events, devices, destinations, marked, now, onDevice, detailed = false }: {
  events: Activity[]; devices: Map<string, Device>; destinations: Map<string, Destination>;
  marked: Set<string>; now: number; onDevice: (id: string) => void; detailed?: boolean;
}) {
  if (!events.length) return <Empty title="No activity in this view" description="Activity will appear when matching events are recorded." />;
  return <ul className={detailed ? 'event-list event-list-detail' : 'event-list'}>
    {events.map(event => {
      const destination = destinations.get(event.destinationId);
      const device = devices.get(event.deviceId);
      const flagged = marked.has(event.destinationId) && event.kind !== 'DNS_LOOKUP';
      return <li key={event.id}>
        <DestinationIcon destination={destination} />
        <div className="event-copy"><strong>{destination?.name ?? 'Unknown destination'}</strong>
          <small>{detailed ? (destination?.key ?? '—') + ' · ' + activityLabel[event.kind] : device ? <button type="button" onClick={() => onDevice(device.id)}>{deviceLabel(device)}</button> : activityLabel[event.kind]}</small>
        </div>
        {flagged && <span className="pill flag"><ShieldAlert size={13} /> Rule match</span>}
        <time title={detailed ? dateAndTime(event.occurredAt) : event.occurredAt} dateTime={event.occurredAt}>{detailed ? dateAndTime(event.occurredAt) : readableTime(event.occurredAt, now)}</time>
      </li>;
    })}
  </ul>;
}

export function Overview({ data, events, devices, destinations, marked, demo, now, days, onDevice, onNavigate }: {
  data: Workspace; events: Activity[]; devices: Map<string, Device>; destinations: Map<string, Destination>;
  marked: Set<string>; demo: boolean; now: number; days: number; onDevice: (id: string) => void;
  onNavigate: (page: 'devices' | 'activity' | 'rules') => void;
}) {
  const active = data.devices.filter(device => !device.archived);
  const online = active.filter(device => isRecent(device.lastSeenAt, now)).length;
  const matches = events.filter(event => marked.has(event.destinationId));
  const stats = [
    { label: 'Known devices', value: active.length, context: online + ' recently seen', icon: MonitorSmartphone, tone: 'mint', page: 'devices' },
    { label: 'Activity events', value: events.length, context: 'Confirmed visits and opens', icon: Pulse, tone: 'blue', page: 'activity' },
    { label: 'Sites & apps', value: new Set(events.map(event => event.destinationId)).size, context: 'With activity in this period', icon: BarChart3, tone: 'purple', page: 'activity' },
    { label: 'Rule matches', value: matches.length, context: new Set(matches.map(event => event.deviceId)).size + ' devices matched', icon: ShieldAlert, tone: 'rose', page: 'rules' },
  ] as const;

  return <>
    <section className="hero">
      <div className="hero-copy">
        <div className="hero-label"><Radio size={15} /> NETWORK MONITOR</div>
        <h2>Your network at a glance</h2>
        <p>See which devices are on your network and review the sites and apps they use.</p>
        <button type="button" className="hero-button" onClick={() => onNavigate('devices')}>View devices <ArrowRight size={16} /></button>
      </div>
      <div className="radar" aria-hidden="true">
        <div className="radar-field" />
        <div className="radar-ring ring-outer" /><div className="radar-ring ring-middle" /><div className="radar-ring ring-inner" />
        <div className="radar-axis radar-x" /><div className="radar-axis radar-y" />
        <div className="radar-core"><Wifi size={38} strokeWidth={1.45} /></div>
        <div className="radar-dot dot-one" /><div className="radar-dot dot-two" /><div className="radar-dot dot-three" /><div className="radar-dot dot-four" />
      </div>
      <span className="hero-status"><i />{demo ? 'Sample network' : 'Live workspace'}</span>
    </section>
    <div className="stats-grid">
      {stats.map(({ label, value, context, icon: Icon, tone, page }) => <button className="panel stat-card" type="button" key={label} onClick={() => onNavigate(page)}>
        <span className="stat-top"><span className={'item-icon ' + tone}><Icon size={20} strokeWidth={1.8} /></span><ArrowDownRight size={17} className="stat-arrow" /></span>
        <span className="stat-label">{label}</span><strong>{value.toLocaleString()}</strong><small>{context}</small>
      </button>)}
    </div>
    <div className="overview-grid">
      <ActivityChart events={events} now={now} days={days} />
      <section className="panel recent-panel">
        <div className="section-heading"><div><h2>Recent activity</h2><p>Latest confirmed events</p></div><Clock3 className="quiet-icon" size={20} /></div>
        <EventList events={events.slice(0, 5)} devices={devices} destinations={destinations} marked={marked} now={now} onDevice={onDevice} />
        <button type="button" className="text-button recent-link" onClick={() => onNavigate('activity')}>Open activity matrix <ArrowRight size={15} /></button>
      </section>
    </div>
    <section className="panel device-preview">
      <div className="section-heading"><div><h2>Network devices</h2><p>Open a device to see its model and history</p></div><button className="text-button" type="button" onClick={() => onNavigate('devices')}>All devices <ArrowRight size={15} /></button></div>
      <div className="preview-list">{active.slice(0, 4).map(device => <button className="preview-device" type="button" key={device.id} onClick={() => onDevice(device.id)}>
        <DeviceIcon kind={device.kind} /><span><strong>{deviceLabel(device)}</strong><small>{device.model || 'Model unknown'}</small></span><i className={isRecent(device.lastSeenAt, now) ? 'status-dot online' : 'status-dot'} aria-label={isRecent(device.lastSeenAt, now) ? 'Recently seen' : 'Not recently seen'} />
      </button>)}</div>
      {!active.length && <Empty title="No devices yet" description="Register a device or connect an inventory source." />}
    </section>
  </>;
}
