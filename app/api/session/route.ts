import { live } from '../../../lib/database';
import { clearSession, createSession, validOrigin, verifyPassword } from '../../../lib/session';
import { limitedJson } from '../../../lib/validation';

let attempts: number[] = [];

export async function POST(request: Request) {
  if (!live || !validOrigin(request)) return Response.json({ error: 'Open Lantern from its configured address.' }, { status: 403 });
  const json = await limitedJson(request, 2048).catch(() => null);
  const password = (json as { password?: unknown } | null)?.password;
  if (typeof password !== 'string' || password.length < 12 || password.length > 256) {
    return Response.json({ error: 'Enter your administrator passphrase.' }, { status: 400 });
  }
  attempts = attempts.filter(time => time > Date.now() - 15 * 60_000);
  if (attempts.length >= 10) return Response.json({ error: 'Too many attempts. Try again in 15 minutes.' }, { status: 429 });
  attempts.push(Date.now());
  try {
    if (!await verifyPassword(password)) return Response.json({ error: 'That passphrase did not match.' }, { status: 401 });
    await createSession();
    attempts = [];
    return Response.json({ signedIn: true });
  } catch {
    return Response.json({ error: 'The database is unavailable. Try again after reconnecting it.' }, { status: 503 });
  }
}

export async function DELETE(request: Request) {
  if (!live || !validOrigin(request)) return Response.json({ error: 'Invalid request.' }, { status: 403 });
  try {
    await clearSession();
    return Response.json({ signedIn: false });
  } catch {
    return Response.json({ error: 'Could not sign out. Try again.' }, { status: 503 });
  }
}
