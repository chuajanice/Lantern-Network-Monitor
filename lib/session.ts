import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { cookies } from 'next/headers';
import { db } from './database';

const scryptAsync = promisify(scrypt);
const cookieName = 'lantern_session';
const lifetime = 8 * 60 * 60;
export const hash = (value: string) => createHash('sha256').update(value).digest('hex');
export const sameSecret = (first: string, second: string) =>
  timingSafeEqual(Buffer.from(hash(first), 'hex'), Buffer.from(hash(second), 'hex'));

export function validOrigin(request: Request): boolean {
  return request.headers.get('origin') === (process.env.LANTERN_ORIGIN || 'http://127.0.0.1:3000');
}

export async function verifyPassword(password: string): Promise<boolean> {
  const stored = process.env.LANTERN_PASSWORD_HASH || '';
  if (!/^[0-9a-f]{32}:[0-9a-f]{128}$/.test(stored)) return false;
  const [salt, expected] = stored.split(':');
  const actual = (await scryptAsync(password, Buffer.from(salt, 'hex'), 64)) as Buffer;
  return timingSafeEqual(actual, Buffer.from(expected, 'hex'));
}

export async function findSession() {
  const value = (await cookies()).get(cookieName)?.value;
  if (!value || !/^[0-9a-f]{64}$/.test(value)) return null;
  return db.adminSession.findFirst({ where: { tokenHash: hash(value), expiresAt: { gt: new Date() } } });
}

export async function createSession() {
  const token = randomBytes(32).toString('hex');
  const jar = await cookies();
  const previous = jar.get(cookieName)?.value;
  await db.$transaction([
    db.adminSession.deleteMany({ where: { OR: [{ expiresAt: { lte: new Date() } }, ...(previous ? [{ tokenHash: hash(previous) }] : [])] } }),
    db.adminSession.create({ data: { tokenHash: hash(token), expiresAt: new Date(Date.now() + lifetime * 1000) } }),
  ]);
  jar.set(cookieName, token, {
    httpOnly: true, sameSite: 'strict', path: '/', maxAge: lifetime,
  });
}

export async function clearSession() {
  const jar = await cookies();
  const existing = jar.get(cookieName)?.value;
  if (existing) await db.adminSession.deleteMany({ where: { tokenHash: hash(existing) } });
  jar.delete(cookieName);
}
