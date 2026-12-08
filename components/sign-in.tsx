'use client';

import { ArrowRight, LockKeyhole } from 'lucide-react';
import { useState, type FormEvent } from 'react';

export function SignIn() {
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = new FormData(event.currentTarget).get('password');
    setSending(true);
    setError('');
    try {
      const response = await fetch('/api/session', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (!response.ok) throw new Error((await response.json()).error);
      window.location.reload();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Sign-in failed.');
      setSending(false);
    }
  }

  return <main className="auth-page">
    <form className="panel auth-panel" onSubmit={submit}>
      <div className="brand"><img src="/icon.svg" alt="" width="42" height="42" /><span>Lantern<small>NETWORK MONITOR</small></span></div>
      <div className="auth-heading"><LockKeyhole size={22} /><h1>Sign in</h1><p>Enter your administrator passphrase to access the live workspace.</p></div>
      <label>Passphrase<input name="password" type="password" autoComplete="current-password" minLength={12} maxLength={256} required /></label>
      {error && <div className="notice danger" role="alert">{error}</div>}
      <button className="button primary" disabled={sending}>{sending ? 'Signing in…' : 'Sign in'}<ArrowRight size={17} /></button>
    </form>
  </main>;
}
