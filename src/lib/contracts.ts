export type User = { id: string; name: string };
export const DEMO_USERS: readonly User[] = [
  { id: 'alice', name: 'Alice Morgan' },
  { id: 'bob', name: 'Bob Chen' },
  { id: 'carol', name: 'Carol Reyes' },
];
export type Role = 'owner' | 'editor' | 'viewer';
export type Share = { user: User; role: Exclude<Role, 'owner'> };
export type DocSummary = { id: string; title: string; owner: User; role: Role; revision: number; updatedAt: string };
export type Doc = DocSummary & { html: string; shares: Share[] };
