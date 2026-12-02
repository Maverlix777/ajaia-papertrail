import { z } from 'zod';
import { createDocument, listDocuments } from '../../../lib/server/documents';
import { api, apiJson, ApiError, assertOrigin, readJson } from '../../../lib/server/http';
import { cleanTitle, DEFAULT_TITLE, MAX_TITLE_LENGTH } from '../../../lib/server/html';
import { requireUser } from '../../../lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const create = z.object({ title: z.string().max(MAX_TITLE_LENGTH).optional() }).strict();

export function GET(request: Request) {
  return api(() => apiJson(listDocuments(requireUser(request).id)));
}

export function POST(request: Request) {
  return api(async () => {
    assertOrigin(request);
    const user = requireUser(request);
    const payload = create.safeParse(request.body ? await readJson(request) : {});
    if (!payload.success) throw new ApiError(400, `Title must be at most ${MAX_TITLE_LENGTH} characters.`);
    const title = cleanTitle(payload.data.title ?? '') || DEFAULT_TITLE;
    return apiJson({ document: createDocument(user.id, title) }, 201);
  });
}
