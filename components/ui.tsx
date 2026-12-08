'use client';

import { AlertCircle, AppWindow, CircleHelp, Gamepad2, Globe2, Laptop, Monitor, Smartphone, Tablet, Tv, X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import type { Destination, DeviceKind } from '../lib/types';

export const deviceIcons = { PHONE: Smartphone, LAPTOP: Laptop, TABLET: Tablet, TV: Tv, CONSOLE: Gamepad2, OTHER: Monitor };
export const deviceKindLabels = { PHONE: 'Phone', LAPTOP: 'Laptop', TABLET: 'Tablet', TV: 'TV', CONSOLE: 'Console', OTHER: 'Other' };

export function DeviceIcon({ kind }: { kind: DeviceKind }) {
  const Icon = deviceIcons[kind];
  return <span className="item-icon device-icon"><Icon size={19} strokeWidth={1.8} /></span>;
}

export function DestinationIcon({ destination }: { destination?: Destination }) {
  const Icon = destination?.kind === 'APP' ? AppWindow : Globe2;
  return <span className={'item-icon destination-icon ' + (destination?.kind === 'APP' ? 'app-icon' : '')}><Icon size={17} strokeWidth={1.85} /></span>;
}

export function Empty({ title, description }: { title: string; description: string }) {
  return <div className="empty"><CircleHelp size={24} /><strong>{title}</strong><p>{description}</p></div>;
}

export function ErrorNotice({ children }: { children: ReactNode }) {
  return <div className="notice danger" role="alert"><AlertCircle size={18} />{children}</div>;
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog aria-labelledby="dialog-heading" ref={dialog} className="panel modal" onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="modal-heading"><h2 id="dialog-heading">{title}</h2><button type="button" className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={20} /></button></div>
    {children}
  </dialog>;
}

export function readableTime(value: string, now: number) {
  const minutes = Math.max(0, Math.floor((now - Date.parse(value)) / 60000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return minutes + ' min ago';
  if (minutes < 1440) return Math.floor(minutes / 60) + ' hr ago';
  return Math.floor(minutes / 1440) + ' d ago';
}

export function dateAndTime(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

export const isRecent = (lastSeenAt: string | null, now: number) => Boolean(lastSeenAt && now - Date.parse(lastSeenAt) <= 300_000);
