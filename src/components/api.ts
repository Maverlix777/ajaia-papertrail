import type { Doc, DocSummary, Share, User } from '../lib/contracts';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export type DocList = { owned: DocSummary[]; shared: DocSummary[] };

function errorMessage(data: unknown, status: number): string {
  if (data && typeof data === 'object' && 'error' in data) {
    const e = (data as { error: unknown }).error;
    if (typeof e === 'string' && e) return e;
  }
  return `Request failed (${status}).`;
}

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (typeof init.body === 'string') headers['Content-Type'] = 'application/json';
  let res: Response;
  try {
    res = await fetch(url, { ...init, headers: { ...headers, ...(init.headers as Record<string, string>) } });
  } catch {
    throw new ApiError(0, 'Network problem. Check your connection and try again.');
  }
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!res.ok) throw new ApiError(res.status, errorMessage(data, res.status));
  return data as T;
}

const json = (body: unknown) => JSON.stringify(body);
const enc = encodeURIComponent;

export const api = {
  session: () => request<{ user: User | null }>('/api/session'),
  login: (userId: string) => request<{ user: User }>('/api/session', { method: 'POST', body: json({ userId }) }),
  logout: () => request<unknown>('/api/session', { method: 'DELETE' }),

  list: () => request<DocList>('/api/documents'),
  create: (body: { title?: string } = {}) =>
    request<{ document: Doc }>('/api/documents', { method: 'POST', body: json(body) }),
  async get(id: string): Promise<Doc> {
    const data = await request<{ document: Doc } | Doc>(`/api/documents/${enc(id)}`);
    return 'document' in data ? data.document : data;
  },
  patch: (id: string, body: { title?: string; html?: string; revision: number }) =>
    request<{ document: Doc }>(`/api/documents/${enc(id)}`, { method: 'PATCH', body: json(body) }),
  remove: (id: string) => request<unknown>(`/api/documents/${enc(id)}`, { method: 'DELETE' }),
  importFile: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<{ document: Doc }>('/api/documents/import', { method: 'POST', body: form });
  },

  putShare: (id: string, userId: string, role: 'viewer' | 'editor') =>
    request<{ shares: Share[] }>(`/api/documents/${enc(id)}/shares/${enc(userId)}`, {
      method: 'PUT',
      body: json({ role }),
    }),
  deleteShare: (id: string, userId: string) =>
    request<{ shares?: Share[] }>(`/api/documents/${enc(id)}/shares/${enc(userId)}`, { method: 'DELETE' }),

  exportUrl: (id: string) => `/api/documents/${enc(id)}/export`,
};

export function toSummary(d: Doc): DocSummary {
  return { id: d.id, title: d.title, owner: d.owner, role: d.role, revision: d.revision, updatedAt: d.updatedAt };
}

export function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : 'Something went wrong.';
}
