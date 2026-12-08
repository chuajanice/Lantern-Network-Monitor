'use client';

import {
  Activity as ActivityIcon, CalendarDays, Check, ChevronDown, CircleHelp, LayoutDashboard, LogOut, Menu,
  MonitorSmartphone, Moon, Palette, RefreshCw, Settings2, ShieldCheck, Sun, X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { changeDemo, makeDemo } from '../lib/demo';
import { confirmed, deviceLabel, type Mutation, type Workspace } from '../lib/types';
import { Overview } from './overview';
import { ConnectionDetails, DeviceHistory, Devices, EditDialog, headingCopy, Matrix, Rules, type Editor } from './views';
import { ErrorNotice } from './ui';

const navigation = [
  { id: 'overview', name: 'Overview', icon: LayoutDashboard },
  { id: 'devices', name: 'Devices', icon: MonitorSmartphone },
  { id: 'activity', name: 'Activity matrix', icon: ActivityIcon },
  { id: 'rules', name: 'Site rules', icon: ShieldCheck },
  { id: 'settings', name: 'Settings', icon: Settings2 },
] as const;

const colors = [
  { id: 'mint', label: 'Mint', color: '#368269' },
  { id: 'indigo', label: 'Indigo', color: '#6374c5' },
  { id: 'amber', label: 'Amber', color: '#a76d26' },
] as const;

const demoKey = 'lantern.demo.v1';
const emptyWorkspace: Workspace = { devices: [], destinations: [], activity: [], rules: [], truncated: false };

function locationView() {
  const params = new URLSearchParams(window.location.search);
  const device = params.get('device') || '';
  const page = params.get('page') || 'overview';
  return {
    page: device ? 'device' : navigation.some(item => item.id === page) ? page : 'overview',
    device,
    destination: device ? params.get('destination') || '' : '',
  };
}

function readSavedDemo(): { data: Workspace; time: number } | null {
  try {
    const item = JSON.parse(localStorage.getItem(demoKey) || 'null');
    if (item && Number.isFinite(item.time) && Array.isArray(item.data?.devices) && Array.isArray(item.data?.activity) &&
        Array.isArray(item.data?.destinations) && Array.isArray(item.data?.rules)) return item;
  } catch {}
  return null;
}

async function api(url: string, options?: RequestInit) {
  const response = await fetch(url, { cache: 'no-store', ...options });
  if (response.status === 401 && url === '/api/workspace') {
    window.location.reload();
    throw new Error('Your session expired. Sign in again.');
  }
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || 'The request failed.');
  return body;
}

export function Dashboard({ demo, initial, initialTime }: { demo: boolean; initial: Workspace | null; initialTime: string }) {
  const [data, setData] = useState(initial);
  const [now, setNow] = useState(Date.parse(initialTime));
  const [view, setView] = useState({ page: 'overview', device: '', destination: '' });
  const [days, setDays] = useState(1);
  const [mobile, setMobile] = useState(false);
  const [dark, setDark] = useState(false);
  const [color, setColor] = useState('mint');
  const [editor, setEditor] = useState<Editor | null>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const generation = useRef(0);
  const clock = useRef(Date.parse(initialTime));

  useEffect(() => {
    const readView = () => setView(locationView());
    readView();
    window.addEventListener('popstate', readView);
    setDark(document.documentElement.dataset.mode === 'dark');
    setColor(document.documentElement.dataset.color || 'mint');
    if (demo) {
      const saved = readSavedDemo();
      if (saved) {
        setData(saved.data);
        clock.current = saved.time;
        setNow(saved.time);
      }
    }
    return () => window.removeEventListener('popstate', readView);
  }, [demo]);

  const refresh = useCallback(async (visible: boolean) => {
    const turn = ++generation.current;
    if (visible) { setRefreshing(true); setError(''); }
    try {
      if (demo) {
        const saved = readSavedDemo();
        if (saved) { setData(saved.data); setNow(saved.time); }
      } else {
        const updated: Workspace = await api('/api/workspace');
        if (turn === generation.current) { setData(updated); setNow(Date.now()); setError(''); }
      }
      if (visible) setStatus('Workspace refreshed.');
    } catch (failure) {
      if (turn === generation.current) setError(failure instanceof Error ? failure.message : 'Could not refresh the workspace.');
    } finally {
      if (visible) setRefreshing(false);
    }
  }, [demo]);

  useEffect(() => {
    if (demo) return;
    void refresh(false);
    const timer = window.setInterval(() => void refresh(false), 30000);
    return () => { window.clearInterval(timer); generation.current++; };
  }, [demo, refresh]);

  useEffect(() => {
    if (!status) return;
    const timer = window.setTimeout(() => setStatus(''), 3000);
    return () => window.clearTimeout(timer);
  }, [status]);

  const workspace = data ?? emptyWorkspace;
  const devices = useMemo(() => new Map(workspace.devices.map(device => [device.id, device])), [workspace.devices]);
  const destinations = useMemo(() => new Map(workspace.destinations.map(destination => [destination.id, destination])), [workspace.destinations]);
  const marked = useMemo(() => new Set(workspace.rules.filter(rule => rule.enabled).map(rule => rule.destinationId)), [workspace.rules]);
  const events = useMemo(() => workspace.activity.filter(event => {
    const time = Date.parse(event.occurredAt);
    return time >= now - days * 86400_000 && time <= now + 60000;
  }).sort((first, second) => Date.parse(second.occurredAt) - Date.parse(first.occurredAt)), [workspace.activity, now, days]);
  const visits = useMemo(() => events.filter(confirmed), [events]);
  const selectedDevice = devices.get(view.device);
  const { title, description } = headingCopy(view.page);
  const pageTitle = selectedDevice ? deviceLabel(selectedDevice) : title;

  function navigate(page: string, device = '', destination = '') {
    const params = new URLSearchParams();
    if (device) params.set('device', device);
    else if (page !== 'overview') params.set('page', page);
    if (destination) params.set('destination', destination);
    const href = params.size ? '?' + params.toString() : '/';
    if (window.location.pathname + window.location.search !== (href.startsWith('?') ? '/' + href : href)) window.history.pushState(null, '', href);
    setView({ page, device, destination });
    setMobile(false);
    window.scrollTo(0, 0);
  }

  const onDevice = (id: string, destination?: string) => navigate('device', id, destination);

  function setTheme(mode: boolean) {
    setDark(mode);
    document.documentElement.dataset.mode = mode ? 'dark' : 'light';
    try { localStorage.setItem('lantern.mode', mode ? 'dark' : 'light'); } catch {}
  }

  function setAccent(accent: string) {
    setColor(accent);
    document.documentElement.dataset.color = accent;
    try { localStorage.setItem('lantern.color', accent); } catch {}
  }

  async function onChange(change: Mutation) {
    if (demo) {
      const updated = changeDemo(workspace, change);
      try { localStorage.setItem(demoKey, JSON.stringify({ data: updated, time: clock.current })); }
      catch { throw new Error('This browser could not save the demo changes.'); }
      setData(updated);
    } else {
      await api('/api/workspace', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(change) });
      await refresh(false);
    }
    setStatus('Changes saved.');
  }

  function resetDemo() {
    const base = new Date();
    try { localStorage.removeItem(demoKey); }
    catch { setError('This browser could not reset the demo.'); return; }
    clock.current = base.getTime();
    setNow(clock.current);
    setData(makeDemo(base));
    setError('');
    setStatus('Sample data restored.');
  }

  async function signOut() {
    try { await api('/api/session', { method: 'DELETE' }); window.location.reload(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Sign-out failed.'); }
  }

  return <div className="shell">
    <a className="skip-link" href="#main">Skip to content</a>
    {mobile && <button type="button" className="mobile-overlay" aria-label="Close navigation" onClick={() => setMobile(false)} />}
    <aside className={'sidebar' + (mobile ? ' mobile-open' : '')}>
      <button type="button" className="brand" onClick={() => navigate('overview')} aria-label="Lantern overview"><img src="/icon.svg" alt="" width="41" height="41" /><span>Lantern<small>NETWORK MONITOR</small></span></button>
      <div className="nav-section">
        <p className="nav-caption">Workspace</p>
        <nav aria-label="Main navigation">{navigation.map(({ id, name, icon: Icon }) => {
          const active = view.page === id || (id === 'devices' && view.page === 'device');
          return <a key={id} href={id === 'overview' ? '/' : '?page=' + id} onClick={event => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault(); navigate(id);
          }} className={'nav-link' + (active ? ' nav-active' : '')} aria-current={active ? 'page' : undefined}><Icon size={19} strokeWidth={1.75} />{name}</a>;
        })}</nav>
      </div>
      <div className="sidebar-bottom">
        <div className="source-card">
          <div className="source-top"><span className="source-icon"><MonitorSmartphone size={17} /></span><span><strong>Local network</strong><small>{demo ? 'Demo workspace' : 'Live workspace'}</small></span></div>
          <div className="source-status"><i className="status-dot online" />{demo ? 'Sample data' : 'Local collection'}</div>
        </div>
        <button type="button" className="nav-link sidebar-help" onClick={() => demo ? navigate('settings') : void signOut()}>{demo ? <CircleHelp size={17} /> : <LogOut size={17} />}{demo ? 'About this workspace' : 'Sign out'}</button>
      </div>
    </aside>
    <div className="main-shell">
      <header className="topbar">
        <div className="crumb"><button className="icon-button mobile-menu" type="button" aria-label={mobile ? 'Close menu' : 'Open menu'} aria-expanded={mobile} onClick={() => setMobile(!mobile)}>{mobile ? <X size={22} /> : <Menu size={22} />}</button>
          <span className="crumb-home">Workspace</span><span className="crumb-separator">/</span><strong>{title}</strong>
        </div>
        <div className="top-actions">
          <span className="top-mode"><i className="status-dot online" />{demo ? 'Demo mode' : 'Live mode'}</span>
          <button type="button" className="icon-button top-button" aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} title={dark ? 'Light mode' : 'Dark mode'} onClick={() => setTheme(!dark)}>{dark ? <Sun size={19} /> : <Moon size={19} />}</button>
          <button type="button" className="icon-button top-button avatar" aria-label="Open appearance settings" title="Settings" onClick={() => navigate('settings')}>AD</button>
        </div>
      </header>
      <main id="main" className="main-content">
        <div className="page-heading">
          <div><h1>{pageTitle}</h1><p>{description}</p></div>
          {view.page !== 'settings' && <div className="heading-actions">
            <label className="date-select"><CalendarDays size={17} /><select aria-label="Time range" value={days} onChange={event => setDays(Number(event.target.value))}><option value={1}>Last 24 hours</option><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option></select><ChevronDown size={14} /></label>
            <button type="button" className="icon-button refresh-button" aria-label="Refresh workspace" title="Refresh workspace" disabled={refreshing} onClick={() => void refresh(true)}><RefreshCw size={17} className={refreshing ? 'spin' : ''} /></button>
          </div>}
        </div>
        {error && <ErrorNotice>{error}</ErrorNotice>}
        {workspace.truncated && <div className="notice info"><CircleHelp size={18} /> Showing the latest 10,000 events. Counts may exclude older events in the selected range.</div>}
        {!data && !error && view.page !== 'settings' && <section className="panel loading" role="status"><RefreshCw size={19} className="spin" /> Loading workspace…</section>}
        {data && view.page === 'overview' && <Overview data={workspace} events={visits} devices={devices} destinations={destinations} marked={marked} demo={demo} now={now} days={days} onDevice={onDevice} onNavigate={navigate} />}
        {data && view.page === 'devices' && <Devices data={workspace} now={now} onDevice={onDevice} onEdit={setEditor} />}
        {data && view.page === 'device' && <DeviceHistory key={view.device + ':' + view.destination} device={selectedDevice} events={events} devices={devices} destinations={destinations} marked={marked} now={now} initialFilter={view.destination} onDevice={onDevice} onNavigate={navigate} onEdit={setEditor} />}
        {data && view.page === 'activity' && <Matrix data={workspace} events={visits} marked={marked} onDevice={onDevice} />}
        {data && view.page === 'rules' && <Rules data={workspace} events={visits} devices={devices} destinations={destinations} onDevice={onDevice} onEdit={setEditor} onChange={onChange} />}
        {view.page === 'settings' && <>
          <section className="panel content-panel settings-panel">
            <div className="section-heading"><div><h2>Appearance</h2><p>Saved for this browser</p></div><Palette size={21} className="quiet-icon" /></div>
            <div className="settings-row"><Sun size={20} /><div><strong>Color mode</strong><p>Choose a light or dark workspace.</p></div>
              <div className="segmented"><button className={!dark ? 'selected' : ''} type="button" aria-pressed={!dark} onClick={() => setTheme(false)}><Sun size={15} /> Light</button><button className={dark ? 'selected' : ''} type="button" aria-pressed={dark} onClick={() => setTheme(true)}><Moon size={15} /> Dark</button></div>
            </div>
            <div className="settings-row"><Palette size={20} /><div><strong>Accent color</strong><p>Change highlights, charts, and backgrounds.</p></div>
              <div className="swatch-group">{colors.map(accent => <button type="button" className="swatch" key={accent.id} aria-label={accent.label} title={accent.label} aria-pressed={color === accent.id} style={{ background: accent.color }} onClick={() => setAccent(accent.id)}>{color === accent.id && <Check size={17} />}</button>)}</div>
            </div>
          </section>
          <ConnectionDetails demo={demo} />
          {demo && <button type="button" className="button secondary" onClick={resetDemo}><RefreshCw size={16} /> Restore sample data</button>}
        </>}
        <footer className="footer"><span>Lantern Network Monitor</span><span>{demo ? 'Sample data' : 'Private workspace'}</span></footer>
      </main>
    </div>
    {editor && <EditDialog editor={editor} data={workspace} onClose={() => setEditor(null)} onChange={onChange} />}
    <div className={status ? 'toast' : 'sr-only'} role="status">{status && <><Check size={17} />{status}</>}</div>
  </div>;
}
