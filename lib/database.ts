import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from '../generated/prisma/client';

const shared = globalThis as typeof globalThis & { lanternPrisma?: PrismaClient };
export const live = process.env.LANTERN_MODE === 'live';

function createClient() {
  const url = new URL(process.env.DATABASE_URL || 'mysql://127.0.0.1:3306/lantern');
  const adapter = new PrismaMariaDb({
    host: url.hostname.replace(/^\[|\]$/g, ''),
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.slice(1)),
    timezone: '+00:00',
    connectionLimit: 5,
  });
  return new PrismaClient({ adapter });
}

export const db = shared.lanternPrisma ??= createClient();
