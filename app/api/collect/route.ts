import { live } from '../../../lib/database';
import { sameSecret } from '../../../lib/session';
import { collectorSchema, limitedJson } from '../../../lib/validation';
import { collect } from '../../../lib/workspace';

export async function POST(request: Request) {
  const token = process.env.LANTERN_COLLECTOR_TOKEN;
  if (!live || !token || token.length < 32) return Response.json({ error: 'The collector is disabled.' }, { status: 404 });
  if (!sameSecret(request.headers.get('authorization') ?? '', 'Bearer ' + token)) {
    return Response.json({ error: 'Invalid collector token.' }, { status: 401 });
  }
  const data = collectorSchema.safeParse(await limitedJson(request, 512 * 1024).catch(() => null));
  if (!data.success) return Response.json({ error: data.error.issues[0].message }, { status: 400 });
  try { return Response.json(await collect(data.data)); }
  catch { return Response.json({ error: 'Could not store the batch. Retry with the same event IDs.' }, { status: 503 }); }
}
