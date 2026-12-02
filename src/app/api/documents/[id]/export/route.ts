import { getDocument } from '../../../../../lib/server/documents';
import { exportText } from '../../../../../lib/server/export';
import { api } from '../../../../../lib/server/http';
import { requireUser } from '../../../../../lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string }> };

export function GET(request: Request, context: Context) {
  return api(async () => {
    const user = requireUser(request);
    const { id } = await context.params;
    return exportText(getDocument(id, user.id));
  });
}
