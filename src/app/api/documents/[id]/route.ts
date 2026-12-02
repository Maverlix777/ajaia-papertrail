import { z } from 'zod';
import { deleteDocument, getDocument, updateDocument } from '../../../../lib/server/documents';
import { cleanTitle, documentHtml, MAX_HTML_BYTES, MAX_TITLE_LENGTH } from '../../../../lib/server/html';
import { api, apiJson, ApiError, assertOrigin, noContent, readJson } from '../../../../lib/server/http';
import { requireUser } from '../../../../lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string }> };
const edit = z.object({
  title: z.string().max(MAX_TITLE_LENGTH).optional(),
  html: z.string().optional(),
  revision: z.number().int().min(1),
}).strict();

export function GET(request: Request, context: Context) {
  return api(async () => {
    const user = requireUser(request);
    const { id } = await context.params;
    return apiJson({ document: getDocument(id, user.id) });
  });
}

export function PATCH(request: Request, context: Context) {
  return api(async () => {
    assertOrigin(request);
    const user = requireUser(request);
    const { id } = await context.params;
    // JSON escaping can inflate a valid document six-fold (e.g. \u0001).
    const result = edit.safeParse(await readJson(request, MAX_HTML_BYTES * 6 + 4096));
    if (!result.success || (result.data.title === undefined && result.data.html === undefined)) {
      throw new ApiError(400, 'Provide a valid revision and at least one of title or HTML.');
    }
    const { revision, title, html } = result.data;
    const normalized = title === undefined ? undefined : cleanTitle(title);
    if (normalized === '') throw new ApiError(400, 'Title cannot be empty.');
    return apiJson({ document: updateDocument(id, user.id, {
      revision, title: normalized, html: html === undefined ? undefined : documentHtml(html),
    }) });
  });
}

export function DELETE(request: Request, context: Context) {
  return api(async () => {
    assertOrigin(request);
    const user = requireUser(request);
    const { id } = await context.params;
    deleteDocument(id, user.id);
    return noContent();
  });
}
