import { createDocument } from '../../../../lib/server/documents';
import { api, apiJson, assertOrigin } from '../../../../lib/server/http';
import { readImport } from '../../../../lib/server/import';
import { requireUser } from '../../../../lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function POST(request: Request) {
  return api(async () => {
    assertOrigin(request);
    const user = requireUser(request);
    const { title, html } = await readImport(request);
    return apiJson({ document: createDocument(user.id, title, html) }, 201);
  });
}
