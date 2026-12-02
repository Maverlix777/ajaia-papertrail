import { z } from 'zod';
import { changeShare } from '../../../../../../lib/server/documents';
import { api, apiJson, ApiError, assertOrigin, readJson } from '../../../../../../lib/server/http';
import { requireUser } from '../../../../../../lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string; userId: string }> };
const grant = z.object({ role: z.enum(['viewer', 'editor']) }).strict();

export function PUT(request: Request, context: Context) {
  return api(async () => {
    assertOrigin(request);
    const owner = requireUser(request);
    const { id, userId } = await context.params;
    const result = grant.safeParse(await readJson(request));
    if (!result.success) throw new ApiError(400, 'Share role must be viewer or editor.');
    return apiJson({ shares: changeShare(id, owner.id, userId, result.data.role) });
  });
}

export function DELETE(request: Request, context: Context) {
  return api(async () => {
    assertOrigin(request);
    const owner = requireUser(request);
    const { id, userId } = await context.params;
    return apiJson({ shares: changeShare(id, owner.id, userId, null) });
  });
}
