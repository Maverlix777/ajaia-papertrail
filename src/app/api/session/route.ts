import { z } from 'zod';
import { api, apiJson, ApiError, assertOrigin, noContent, readJson } from '../../../lib/server/http';
import { findDemoUser, sessionCookie, sessionUser } from '../../../lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const credentials = z.object({ userId: z.string().max(32) }).strict();

export function GET(request: Request) {
  return api(() => apiJson({ user: sessionUser(request) }));
}

export function POST(request: Request) {
  return api(async () => {
    const origin = assertOrigin(request);
    const result = credentials.safeParse(await readJson(request));
    const user = result.success ? findDemoUser(result.data.userId) : undefined;
    if (!user) throw new ApiError(400, 'Unknown demo identity.');
    return apiJson({ user }, 200, { 'Set-Cookie': sessionCookie(user, origin.protocol === 'https:') });
  });
}

export function DELETE(request: Request) {
  return api(() => {
    const origin = assertOrigin(request);
    return noContent({ 'Set-Cookie': sessionCookie(null, origin.protocol === 'https:') });
  });
}
