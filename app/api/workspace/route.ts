import { Prisma } from '../../../generated/prisma/client';
import { live } from '../../../lib/database';
import { findSession, validOrigin } from '../../../lib/session';
import { limitedJson, mutationSchema } from '../../../lib/validation';
import { changeWorkspace, readWorkspace } from '../../../lib/workspace';

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const errorReply = (message: string, status: number) => reply({ error: message }, status);

function failure(error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') return errorReply('This MAC address or destination rule already exists.', 409);
    if (error.code === 'P2025' || error.code === 'P2003') return errorReply('This record is no longer available. Refresh and try again.', 404);
  }
  return errorReply('Could not connect to the workspace. Check the database and try again.', 503);
}

export async function GET() {
  if (!live) return errorReply('Live mode is disabled.', 404);
  try {
    if (!await findSession()) return errorReply('Sign in to view the workspace.', 401);
    return reply(await readWorkspace());
  } catch (error) { return failure(error); }
}

export async function POST(request: Request) {
  if (!live) return errorReply('Live mode is disabled.', 404);
  if (!validOrigin(request)) return errorReply('Open Lantern from its configured address.', 403);
  try {
    if (!await findSession()) return errorReply('Your session expired. Sign in to continue.', 401);
    const json = await limitedJson(request, 4096).catch(() => null);
    const input = mutationSchema.safeParse(json);
    if (!input.success) return errorReply(input.error.issues[0].message, 400);
    await changeWorkspace(input.data);
    return reply({ saved: true });
  } catch (error) { return failure(error); }
}
