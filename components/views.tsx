'use client';

import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft, ArrowUpDown, Check, ChevronRight, CircleAlert, Columns3,
  Filter, Globe2, MonitorSmartphone, Pencil, Plus, Search, ShieldAlert, Trash2,
} from 'lucide-react';
import { activityLabel, confirmed, destinationKinds, deviceKinds, deviceLabel, type Activity, type Destination, type Device, type Rule, type Workspace, type Mutation } from '../lib/types';
import { dateAndTime, DestinationIcon, DeviceIcon, deviceKindLabels, Empty, ErrorNotice, isRecent, Modal } from './ui';
import { EventList } from './overview';

export type Editor = { type: 'device'; device?: Device } | { type: 'rule'; rule?: Rule } | { type: 'delete'; rule: Rule } | { type: 'archive'; device: Device };
export type Navigate = (page: string) => void;

export function headingCopy(page: string): { title: string; description: string } {
  const known: Record<string, { title: string; description: string }> = {
    overview: { title: 'Overview', description: 'Monitor devices and activity across your local network.' },
    devices: { title: 'Devices', description: 'Manage your device inventory and open individual activity histories.' },
    activity: { title: 'Activity matrix', description: 'Compare confirmed website visits and app opens across devices.' },
    rules: { title: 'Site rules', description: 'Choose sites and apps to flag and review the devices that accessed them.' },
    settings: { title: 'Settings', description: 'Personalize the workspace and review your data source.' },
  };
  return known[page] || { title: 'Device history', description: 'Review website visits and app opens for this device.' };
}

function SearchField({ label, search, setSearch }: { label: string; search: string; setSearch: (value: string) => void }) {
  return <label className="search-field"><Search size={17} /><input aria-label={label} value={search} placeholder={label} onChange={event => setSearch(event.target.value)} /></label>;
}

function DeviceStatus({ device, now }: { device: Device; now: number }) {
  const recent = isRecent(device.lastSeenAt, now);
  return <span className={'pill ' + (recent && !device.archived ? 'active' : 'neutral')}>
    <i className={recent && !device.archived ? 'status-dot online' : 'status-dot'} />
    {device.archived ? 'Archived' : recent ? 'Recently seen' : device.lastSeenAt ? 'Last seen earlier' : 'No presence data'}
  </span>;
}

export function Devices({ data, now, onDevice, onEdit }: { data: Workspace; now: number; onDevice: (id: string) => void; onEdit: (editor: Editor) => void }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('current');
  const [sort, setSort] = useState('name');
  const devices = data.devices.filter(device => {
    const status = filter === 'all' || (filter === 'archived' ? device.archived : !device.archived);
    return status && [deviceLabel(device), device.model, device.mac, device.ip].some(value => value?.toLowerCase().includes(search.trim().toLowerCase()));
  }).sort((first, second) => sort === 'recent'
    ? (Date.parse(second.lastSeenAt || '') || 0) - (Date.parse(first.lastSeenAt || '') || 0)
    : deviceLabel(first).localeCompare(deviceLabel(second)));

  return <section className="panel content-panel">
    <div className="section-heading"><div><h2>Device inventory</h2><p>{devices.length} {devices.length === 1 ? 'device' : 'devices'} shown</p></div><button className="button primary" type="button" onClick={() => onEdit({ type: 'device' })}><Plus size={17} /> Add device</button></div>
    <div className="toolbar"><SearchField label="Search devices" search={search} setSearch={setSearch} />
      <label className="filter-field"><Filter size={16} /><select aria-label="Device status" value={filter} onChange={event => setFilter(event.target.value)}><option value="current">Current devices</option><option value="archived">Archived</option><option value="all">All devices</option></select></label>
      <label className="filter-field"><ArrowUpDown size={16} /><select aria-label="Sort devices" value={sort} onChange={event => setSort(event.target.value)}><option value="name">Name A–Z</option><option value="recent">Last seen</option></select></label>
    </div>
    {devices.length ? <div className="table-wrap"><table><thead><tr><th>Device</th><th>Model</th><th>IP address</th><th>Status</th><th><span className="sr-only">Open history</span></th></tr></thead>
      <tbody>{devices.map(device => <tr key={device.id}>
        <th scope="row"><button className="cell-device" type="button" onClick={() => onDevice(device.id)}><DeviceIcon kind={device.kind} /><span><strong>{deviceLabel(device)}</strong><small>{device.mac}</small></span></button></th>
        <td>{device.model || 'Unknown model'}</td><td className="tabular">{device.ip || '—'}</td><td><DeviceStatus device={device} now={now} /></td>
        <td><button className="icon-button" type="button" aria-label={'Open history for ' + deviceLabel(device)} onClick={() => onDevice(device.id)}><ChevronRight size={18} /></button></td>
      </tr>)}</tbody>
    </table></div> : <Empty title="No devices found" description="Change the filters or add a device to the inventory." />}
  </section>;
}

export function DeviceHistory({ device, events, devices, destinations, marked, now, initialFilter, onDevice, onNavigate, onEdit }: {
  device?: Device; events: Activity[]; devices: Map<string, Device>; destinations: Map<string, Destination>; marked: Set<string>;
  now: number; initialFilter: string; onDevice: (id: string) => void; onNavigate: Navigate; onEdit: (editor: Editor) => void;
}) {
  const [kind, setKind] = useState('confirmed');
  const [search, setSearch] = useState('');
  const [destination, setDestination] = useState(initialFilter);
  const [limit, setLimit] = useState(50);
  if (!device) return <section className="panel content-panel"><button className="text-button" type="button" onClick={() => onNavigate('devices')}><ArrowLeft size={16} /> All devices</button><Empty title="Device not found" description="Open a device from the inventory." /></section>;
  const current = events.filter(event =>
    event.deviceId === device.id && (!destination || event.destinationId === destination) &&
    (kind === 'confirmed' ? confirmed(event) : event.kind === kind) &&
    (!search || destinations.get(event.destinationId)?.name.toLowerCase().includes(search.trim().toLowerCase()) || destinations.get(event.destinationId)?.key.includes(search.trim().toLowerCase())),
  );

  return <>
    <button type="button" className="text-button back-link" onClick={() => onNavigate('devices')}><ArrowLeft size={16} /> All devices</button>
    <section className="panel content-panel device-detail">
      <div className="section-heading"><div className="cell-device"><DeviceIcon kind={device.kind} /><div><h2>{deviceLabel(device)}</h2><p>{device.model || 'Model unknown'} · {deviceKindLabels[device.kind]}</p></div></div>
        <button className="button secondary" type="button" onClick={() => onEdit({ type: 'device', device })}><Pencil size={15} /> Edit device</button>
      </div>
      <dl className="device-fields">
        <div><dt>MAC address</dt><dd>{device.mac}</dd></div><div><dt>IP address</dt><dd>{device.ip || 'Unknown'}</dd></div>
        <div><dt>Last seen</dt><dd>{device.lastSeenAt ? dateAndTime(device.lastSeenAt) : 'Unknown'}</dd></div>
        <div><dt>Status</dt><dd><DeviceStatus device={device} now={now} /></dd></div>
      </dl>
    </section>
    <section className="panel content-panel">
      <div className="section-heading"><div><h2>Activity history</h2><p>{current.length} matching {current.length === 1 ? 'event' : 'events'}</p></div></div>
      <div className="toolbar">
        <SearchField label="Search sites and apps" search={search} setSearch={setSearch} />
        <label className="filter-field"><Filter size={16} /><select aria-label="Activity type" value={kind} onChange={event => { setKind(event.target.value); setLimit(50); }}>
          <option value="confirmed">Visits and app opens</option><option value="VISIT">Website visits</option><option value="APP_OPEN">App opens</option><option value="DNS_LOOKUP">DNS lookups</option>
        </select></label>
        {destination && <button className="button secondary" type="button" onClick={() => setDestination('')}>Clear destination filter</button>}
      </div>
      {kind === 'DNS_LOOKUP' && <div className="notice info"><CircleAlert size={18} /> DNS lookups include background requests. Only confirmed visits and opens count as rule matches.</div>}
      <EventList events={current.slice(0, limit)} devices={devices} destinations={destinations} marked={marked} now={now} onDevice={onDevice} detailed />
      {current.length > limit && <button type="button" className="button secondary load-more" onClick={() => setLimit(value => value + 50)}>Show 50 more</button>}
    </section>
    <button type="button" className="text-button archive-link" onClick={() => onEdit({ type: 'archive', device })}>{device.archived ? 'Restore device' : 'Archive device'}</button>
  </>;
}

export function Matrix({ data, events, marked, onDevice }: {
  data: Workspace; events: Activity[]; marked: Set<string>; onDevice: (id: string, destination?: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('total');
  const [kind, setKind] = useState('all');
  const [showArchived, setShowArchived] = useState(false);
  const [columns, setColumns] = useState<string[] | null>(null);
  const [chooseColumns, setChooseColumns] = useState(false);
  const current = data.devices.filter(device => showArchived || !device.archived);
  const currentIds = new Set(current.map(device => device.id));
  const counts = new Map<string, number>();
  const totals = new Map<string, number>();
  for (const event of events) {
    if (!currentIds.has(event.deviceId)) continue;
    const key = event.deviceId + ':' + event.destinationId;
    counts.set(key, (counts.get(key) ?? 0) + 1);
    totals.set(event.destinationId, (totals.get(event.destinationId) ?? 0) + 1);
  }

  const ordered = data.destinations
    .filter(destination => kind === 'all' || destination.kind === kind)
    .sort((first, second) => (totals.get(second.id) ?? 0) - (totals.get(first.id) ?? 0) || first.name.localeCompare(second.name));
  const defaults = ordered.filter(destination => totals.has(destination.id)).slice(0, 8).map(destination => destination.id);
  const chosen = columns ?? defaults;
  const visible = ordered.filter(destination => chosen.includes(destination.id));
  const getCount = (deviceId: string, destinationId: string) => counts.get(deviceId + ':' + destinationId) ?? 0;
  const rowTotal = (id: string) => visible.reduce((sum, destination) => sum + getCount(id, destination.id), 0);
  const matching = current.filter(device => deviceLabel(device).toLowerCase().includes(search.trim().toLowerCase()));
  const resolvedSort = sort === 'name' || visible.some(destination => destination.id === sort) ? sort : 'total';
  matching.sort((first, second) => {
    const comparison = resolvedSort === 'total' ? rowTotal(second.id) - rowTotal(first.id) : resolvedSort === 'name' ? 0 : getCount(second.id, resolvedSort) - getCount(first.id, resolvedSort);
    return comparison || deviceLabel(first).localeCompare(deviceLabel(second));
  });

  return <section className="panel content-panel">
    <div className="section-heading"><div><h2>Devices by destination</h2><p>Each cell shows the number of confirmed events for that device.</p></div><button className="button secondary" type="button" onClick={() => setChooseColumns(true)}><Columns3 size={17} /> Columns</button></div>
    <div className="toolbar">
      <SearchField label="Search devices" search={search} setSearch={setSearch} />
      <label className="filter-field"><Filter size={16} /><select aria-label="Destination type" value={kind} onChange={event => { setKind(event.target.value); setSort('total'); }}><option value="all">All sites &amp; apps</option><option value="WEBSITE">Websites</option><option value="APP">Apps</option></select></label>
      <label className="filter-field"><ArrowUpDown size={16} /><select aria-label="Sort matrix rows" value={resolvedSort} onChange={event => setSort(event.target.value)}>
        <option value="total">Most events</option><option value="name">Device A–Z</option>{visible.map(destination => <option key={destination.id} value={destination.id}>{destination.name} events</option>)}</select></label>
      <label className="check-label"><input type="checkbox" checked={showArchived} onChange={event => setShowArchived(event.target.checked)} /> Include archived</label>
    </div>
    {visible.length && matching.length ? <div className="table-wrap"><table className="matrix"><thead><tr><th scope="col">Device</th>
      {visible.map(destination => <th key={destination.id} scope="col"><button className="matrix-sort" type="button" onClick={() => setSort(destination.id)} aria-label={'Sort by ' + destination.name}><span>{destination.name}</span>{marked.has(destination.id) && <ShieldAlert size={14} className="rule-icon" />}<ArrowUpDown size={13} /></button></th>)}
      <th scope="col">Total</th></tr></thead>
      <tbody>{matching.map(device => <tr key={device.id}><th scope="row"><button className="cell-device" type="button" onClick={() => onDevice(device.id)}><DeviceIcon kind={device.kind} /><span><strong>{deviceLabel(device)}</strong><small>{device.model || 'Model unknown'}</small></span></button></th>
        {visible.map(destination => { const number = getCount(device.id, destination.id); return <td key={destination.id}>{number ? <button type="button" className={'count-cell' + (marked.has(destination.id) ? ' is-flagged' : '')} onClick={() => onDevice(device.id, destination.id)} aria-label={deviceLabel(device) + ', ' + destination.name + ', ' + number + ' events'}>{number}</button> : <span className="zero-cell" aria-label="0 events">—</span>}</td>; })}
        <td><strong>{rowTotal(device.id)}</strong></td></tr>)}</tbody></table></div>
      : <Empty title="No matching rows or columns" description="Adjust the destination columns, device filters, or time range." />}
    {chooseColumns && <Modal title="Matrix columns" onClose={() => setChooseColumns(false)}>
      <p className="muted">Select which sites and apps appear for the current destination type.</p>
      <div className="column-options">{ordered.map(destination => <label key={destination.id} className="check-label">
        <input type="checkbox" checked={chosen.includes(destination.id)} onChange={event => {
          const updated = event.target.checked ? [...chosen, destination.id] : chosen.filter(id => id !== destination.id);
          setColumns(updated);
          if (sort === destination.id) setSort('total');
        }} /><DestinationIcon destination={destination} /><span>{destination.name}<small>{destination.key}</small></span>
      </label>)}</div>
      {!ordered.length && <Empty title="No destinations available" description="Destinations appear after an event is collected or a rule is added." />}
      <div className="modal-actions"><button className="button secondary" type="button" onClick={() => setColumns(null)}>Use automatic columns</button><button className="button primary" type="button" onClick={() => setChooseColumns(false)}><Check size={16} /> Done</button></div>
    </Modal>}
  </section>;
}

export function Rules({ data, events, devices, destinations, onDevice, onEdit, onChange }: {
  data: Workspace; events: Activity[]; devices: Map<string, Device>; destinations: Map<string, Destination>;
  onDevice: (id: string, destination?: string) => void; onEdit: (editor: Editor) => void;
  onChange: (mutation: Mutation) => Promise<void>;
}) {
  const [ruleId, setRuleId] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const selected = data.rules.find(rule => rule.id === ruleId) ?? data.rules[0];
  const matching = useMemo(() => {
    const grouped = new Map<string, { count: number; latest: string }>();
    if (!selected?.enabled) return grouped;
    for (const event of events) {
      if (event.destinationId !== selected.destinationId) continue;
      const item = grouped.get(event.deviceId);
      if (item) item.count++;
      else grouped.set(event.deviceId, { count: 1, latest: event.occurredAt });
    }
    return grouped;
  }, [events, selected]);
  async function toggle(rule: Rule) {
    setError('');
    setBusy(rule.id);
    try { await onChange({ action: 'rule.toggle', id: rule.id, enabled: !rule.enabled }); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not save the rule.'); }
    finally { setBusy(''); }
  }

  return <>
    <div className="notice info"><ShieldAlert size={19} /><span><strong>Reporting only.</strong> Active rules flag confirmed events in the selected time range. Network access continues normally.</span></div>
    <div className="rules-layout">
      <section className="panel content-panel">
        <div className="section-heading"><div><h2>Rules</h2><p>Manage sites and apps marked as not allowed.</p></div><button className="button primary" type="button" onClick={() => onEdit({ type: 'rule' })}><Plus size={17} /> Add rule</button></div>
        {error && <ErrorNotice>{error}</ErrorNotice>}
        {data.rules.length ? <ul className="rule-list">{data.rules.map(rule => {
          const destination = destinations.get(rule.destinationId);
          return <li key={rule.id} className={rule.id === selected?.id ? 'selected' : ''}>
            <button type="button" className="rule-choice" onClick={() => setRuleId(rule.id)} aria-pressed={rule.id === selected?.id}>
              <DestinationIcon destination={destination} /><span><strong>{destination?.name ?? 'Unknown destination'}</strong><small>{destination?.key}</small></span><ChevronRight size={16} />
            </button>
            <div className="rule-actions"><button type="button" className={'pill toggle-pill ' + (rule.enabled ? 'active' : 'neutral')} onClick={() => void toggle(rule)} disabled={Boolean(busy)} aria-label={(rule.enabled ? 'Pause ' : 'Enable ') + (destination?.name ?? 'rule')}>{rule.enabled ? 'Active' : 'Paused'}</button>
              <button type="button" className="icon-button" aria-label={'Edit ' + (destination?.name ?? 'rule')} onClick={() => onEdit({ type: 'rule', rule })}><Pencil size={15} /></button>
              <button type="button" className="icon-button" aria-label={'Delete ' + (destination?.name ?? 'rule')} onClick={() => onEdit({ type: 'delete', rule })}><Trash2 size={15} /></button>
            </div>
          </li>;
        })}</ul> : <Empty title="No rules configured" description="Add a website or app to start flagging activity." />}
      </section>
      <section className="panel content-panel">
        <div className="section-heading"><div><h2>{selected ? 'Matched devices' : 'Rule activity'}</h2><p>{selected ? destinations.get(selected.destinationId)?.name + ' · ' + matching.size + ' devices' : 'Select a rule to review activity.'}</p></div><ShieldAlert size={21} className="quiet-icon" /></div>
        {selected?.note && <p className="rule-note">{selected.note}</p>}
        {matching.size ? <ul className="rule-matches">{[...matching].map(([deviceId, item]) => {
          const device = devices.get(deviceId);
          return <li key={deviceId}><button type="button" className="cell-device" onClick={() => onDevice(deviceId, selected?.destinationId)}>
            <DeviceIcon kind={device?.kind ?? 'OTHER'} /><span><strong>{device ? deviceLabel(device) : 'Unknown device'}{device?.archived ? ' (archived)' : ''}</strong><small>{dateAndTime(item.latest)}</small></span>
          </button><span className="pill flag">{item.count} {item.count === 1 ? 'event' : 'events'}</span></li>;
        })}</ul> : <Empty title={selected && !selected.enabled ? 'Rule paused' : 'No matching devices'} description={selected && !selected.enabled ? 'Enable the rule to review matches.' : 'Confirmed matches will appear here for the selected time range.'} />}
      </section>
    </div>
  </>;
}

export function EditDialog({ editor, data, onClose, onChange }: {
  editor: Editor; data: Workspace; onClose: () => void; onChange: (change: Mutation) => Promise<void>;
}) {
  const [destination, setDestination] = useState(editor.type === 'rule' ? editor.rule?.destinationId || (data.destinations.length ? '' : 'new') : '');
  const [kind, setKind] = useState<'WEBSITE' | 'APP'>('WEBSITE');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const title = editor.type === 'device' ? editor.device ? 'Edit device' : 'Add device'
    : editor.type === 'rule' ? editor.rule ? 'Edit rule' : 'Add rule'
    : editor.type === 'delete' ? 'Delete rule' : editor.device.archived ? 'Restore device' : 'Archive device';

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const field = (name: string) => String(fields.get(name) || '').trim();
    let change: Mutation;
    if (editor.type === 'device') change = { action: 'device.save', id: editor.device?.id, mac: field('mac'), name: field('name'), model: field('model'), kind: field('kind') as Device['kind'] };
    else if (editor.type === 'rule') change = { action: 'rule.save', id: editor.rule?.id, note: field('note'), ...(destination === 'new' ? { kind, name: field('name'), key: field('key') } : { destinationId: destination }) };
    else if (editor.type === 'delete') change = { action: 'rule.delete', id: editor.rule.id };
    else change = { action: 'device.archive', id: editor.device.id, archived: !editor.device.archived };
    setBusy(true);
    setError('');
    try { await onChange(change); onClose(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not save your changes.'); }
    finally { setBusy(false); }
  }

  return <Modal title={title} onClose={() => { if (!busy) onClose(); }}>
    <form className="editor" onSubmit={save}>
      {editor.type === 'device' && <>
        <label>Device name<input name="name" required maxLength={80} defaultValue={editor.device?.name || editor.device?.hostname || ''} placeholder="Study laptop" /></label>
        <label>MAC address<input name="mac" required maxLength={17} pattern="([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}|([0-9A-Fa-f]{2}-){5}[0-9A-Fa-f]{2}" readOnly={Boolean(editor.device)} defaultValue={editor.device?.mac} placeholder="02:00:5e:10:00:21" /></label>
        <div className="form-grid"><label>Model<input name="model" maxLength={100} defaultValue={editor.device?.model ?? ''} placeholder="Lenovo IdeaPad Slim 5" /></label><label>Device type<select name="kind" defaultValue={editor.device?.kind || 'OTHER'}>{deviceKinds.map(value => <option value={value} key={value}>{deviceKindLabels[value]}</option>)}</select></label></div>
      </>}
      {editor.type === 'rule' && <>
        <label>Site or app<select required value={destination} onChange={event => setDestination(event.target.value)}><option value="" disabled>Choose a destination</option>
          {[...data.destinations].sort((a, b) => a.name.localeCompare(b.name)).map(item => <option value={item.id} key={item.id}>{item.name} ({item.key})</option>)}<option value="new">Add a new site or app</option></select></label>
        {destination === 'new' && <>
          <div className="form-grid"><label>Type<select value={kind} onChange={event => setKind(event.target.value as typeof kind)}>{destinationKinds.map(item => <option key={item} value={item}>{item === 'WEBSITE' ? 'Website' : 'App'}</option>)}</select></label><label>Display name<input name="name" maxLength={100} placeholder="Example" required /></label></div>
          <label>{kind === 'APP' ? 'App ID' : 'Exact hostname'}<input name="key" required maxLength={kind === 'APP' ? 120 : 253} placeholder={kind === 'APP' ? 'com.example.app' : 'example.com'} /></label>
          {kind === 'WEBSITE' && <p className="muted">Add separate rules for subdomains you also want to flag.</p>}
        </>}
        <label>Note<textarea name="note" maxLength={200} rows={2} defaultValue={editor.rule?.note} placeholder="Add context for this rule" /></label>
      </>}
      {editor.type === 'delete' && <p className="muted">Delete the rule for {data.destinations.find(item => item.id === editor.rule.destinationId)?.name ?? 'this destination'}? Activity history will remain available.</p>}
      {editor.type === 'archive' && <p className="muted">{editor.device.archived ? 'Show this device in the current inventory and activity matrix again.' : 'Move this device to the archive. Its history remains available.'}</p>}
      {error && <ErrorNotice>{error}</ErrorNotice>}
      <div className="modal-actions"><button type="button" className="button secondary" disabled={busy} onClick={onClose}>Cancel</button><button className={'button ' + (editor.type === 'delete' ? 'destructive' : 'primary')} disabled={busy}>
        {busy ? 'Saving…' : editor.type === 'delete' ? 'Delete rule' : editor.type === 'archive' ? title : 'Save changes'}
      </button></div>
    </form>
  </Modal>;
}

export function ConnectionDetails({ demo }: { demo: boolean }) {
  return <section className="panel content-panel settings-panel">
    <div className="section-heading"><div><h2>Data source</h2><p>{demo ? 'Sample inventory and activity' : 'MySQL workspace and authenticated collector'}</p></div><MonitorSmartphone size={21} className="quiet-icon" /></div>
    <div className="settings-row"><Globe2 size={20} /><div><strong>{demo ? 'Demo mode' : 'Live mode'}</strong><p>{demo ? 'Changes stay in this browser. No router is connected.' : 'A supported router feed can register devices. A trusted event source can submit visits and app opens.'}</p></div><span className="pill active">{demo ? 'Demo' : 'Live'}</span></div>
    <div className="settings-row"><CircleAlert size={20} /><div><strong>Activity evidence</strong><p>{activityLabel.DNS_LOOKUP} records are available in device history. Rule matches require a confirmed visit or app open.</p></div></div>
  </section>;
}
