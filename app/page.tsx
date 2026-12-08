import { Dashboard } from '../components/dashboard';
import { SignIn } from '../components/sign-in';
import { live } from '../lib/database';
import { makeDemo } from '../lib/demo';
import { findSession } from '../lib/session';

export const dynamic = 'force-dynamic';

export default async function Home() {
  if (live && !await findSession().catch(() => null)) return <SignIn />;
  const now = new Date();
  return <Dashboard demo={!live} initial={live ? null : makeDemo(now)} initialTime={now.toISOString()} />;
}
