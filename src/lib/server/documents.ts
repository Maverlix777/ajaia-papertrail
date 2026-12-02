import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import Database from 'better-sqlite3';
import type { Doc, DocSummary, Role, Share } from '../contracts';
import { ApiError } from './http';
import { findDemoUser } from './session';

const MAX_DOCUMENTS = 50;
const MAX_OWNER_HTML_BYTES = 4 * 1024 * 1024;
const globals = globalThis as typeof globalThis & {
  papertrailDb?: { path: string; handle: Database.Database };
};

function database(): Database.Database {
  const configured = process.env.DB_PATH;
  if (process.env.NODE_ENV === 'production' && (!configured?.trim() || configured === ':memory:')) {
    throw new ApiError(503, 'Document storage is not configured.');
  }
  const path = configured === ':memory:' ? configured : resolve(/*turbopackIgnore: true*/ configured || 'data/papertrail.sqlite');
  const cached = globals.papertrailDb;
  if (cached && cached.path === path) return cached.handle;
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const handle = new Database(path);
  try {
    handle.pragma('journal_mode = WAL');
    handle.pragma('foreign_keys = ON');
    handle.exec(`
      CREATE TABLE IF NOT EXISTS documents (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        owner_id TEXT NOT NULL,
        html TEXT NOT NULL,
        revision INTEGER NOT NULL CHECK (revision >= 1),
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS documents_owner ON documents(owner_id);
      CREATE TABLE IF NOT EXISTS shares (
        document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('viewer', 'editor')),
        PRIMARY KEY (document_id, user_id)
      );
      CREATE INDEX IF NOT EXISTS shares_user ON shares(user_id);
    `);
  } catch (error) {
    handle.close();
    throw error;
  }
  globals.papertrailDb?.handle.close();
  globals.papertrailDb = { path, handle };
  return handle;
}

type SummaryRow = { id: string; title: string; owner_id: string; role: Role; revision: number; updated_at: string };
type DocRow = SummaryRow & { html: string };
type ShareRow = { user_id: string; role: Share['role'] };

function knownUser(id: string) {
  const user = findDemoUser(id);
  if (!user) throw new Error('Invalid user in document storage.');
  return user;
}

function summary(row: SummaryRow): DocSummary {
  return {
    id: row.id, title: row.title, owner: knownUser(row.owner_id), role: row.role,
    revision: row.revision, updatedAt: row.updated_at,
  };
}

function shares(db: Database.Database, id: string): Share[] {
  const rows = db.prepare('SELECT user_id, role FROM shares WHERE document_id = ? ORDER BY user_id').all(id) as ShareRow[];
  return rows.map((row) => ({ user: knownUser(row.user_id), role: row.role }));
}

function detail(db: Database.Database, row: DocRow): Doc {
  return { ...summary(row), html: row.html, shares: row.role === 'owner' ? shares(db, row.id) : [] };
}

function lookup(db: Database.Database, id: string, userId: string, permission?: 'write' | 'owner'): DocRow {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw new ApiError(404, 'Document not found.');
  const row = db.prepare(`
    SELECT d.*, CASE WHEN d.owner_id = @userId THEN 'owner' ELSE s.role END AS role
    FROM documents d LEFT JOIN shares s ON s.document_id = d.id AND s.user_id = @userId
    WHERE d.id = @id AND (d.owner_id = @userId OR s.role IS NOT NULL)
  `).get({ id, userId }) as DocRow | undefined;
  if (!row) throw new ApiError(404, 'Document not found.');
  if (permission === 'owner' && row.role !== 'owner') throw new ApiError(403, 'Only the owner can do that.');
  if (permission === 'write' && row.role === 'viewer') throw new ApiError(403, 'This document is read-only for you.');
  return row;
}

export function listDocuments(userId: string): { owned: DocSummary[]; shared: DocSummary[] } {
  const rows = database().prepare(`
    SELECT d.id, d.title, d.owner_id, d.revision, d.updated_at,
      CASE WHEN d.owner_id = @userId THEN 'owner' ELSE s.role END AS role
    FROM documents d LEFT JOIN shares s ON s.document_id = d.id AND s.user_id = @userId
    WHERE d.owner_id = @userId OR s.role IS NOT NULL
    ORDER BY d.updated_at DESC, d.id
  `).all({ userId }) as SummaryRow[];
  const owned: DocSummary[] = [];
  const shared: DocSummary[] = [];
  for (const row of rows) (row.role === 'owner' ? owned : shared).push(summary(row));
  return { owned, shared };
}

export function getDocument(id: string, userId: string): Doc {
  const db = database();
  return db.transaction(() => detail(db, lookup(db, id, userId)))();
}

function checkStorage(db: Database.Database, owner: string, additionalBytes: number, creating = false) {
  const used = db.prepare(`
    SELECT count(*) AS documents, coalesce(sum(length(CAST(html AS BLOB))), 0) AS bytes
    FROM documents WHERE owner_id = ?
  `).get(owner) as { documents: number; bytes: number };
  if ((creating && used.documents >= MAX_DOCUMENTS) || used.bytes + additionalBytes > MAX_OWNER_HTML_BYTES) {
    throw new ApiError(409, 'Demo storage quota reached. Delete or shorten another document first.');
  }
}

export function createDocument(ownerId: string, title: string, html = '<p></p>'): Doc {
  const db = database();
  return db.transaction(() => {
    checkStorage(db, ownerId, Buffer.byteLength(html), true);
    const row: DocRow = {
      id: randomUUID(), title, owner_id: ownerId, html, revision: 1, updated_at: new Date().toISOString(), role: 'owner',
    };
    db.prepare(`
      INSERT INTO documents (id, title, owner_id, html, revision, updated_at)
      VALUES (@id, @title, @owner_id, @html, @revision, @updated_at)
    `).run(row);
    return detail(db, row);
  }).immediate();
}

export function updateDocument(id: string, userId: string, patch: { revision: number; title?: string; html?: string }): Doc {
  const db = database();
  return db.transaction(() => {
    const previous = lookup(db, id, userId, 'write');
    if (patch.revision !== previous.revision) throw new ApiError(409, 'Document changed. Reload the latest revision.');
    const next: DocRow = {
      ...previous, title: patch.title ?? previous.title, html: patch.html ?? previous.html,
      revision: previous.revision + 1, updated_at: new Date().toISOString(),
    };
    const growth = Buffer.byteLength(next.html) - Buffer.byteLength(previous.html);
    if (growth > 0) checkStorage(db, previous.owner_id, growth);
    db.prepare('UPDATE documents SET title = @title, html = @html, revision = @revision, updated_at = @updated_at WHERE id = @id')
      .run(next);
    return detail(db, next);
  }).immediate();
}

export function deleteDocument(id: string, userId: string) {
  const db = database();
  db.transaction(() => {
    lookup(db, id, userId, 'owner');
    db.prepare('DELETE FROM documents WHERE id = ?').run(id);
  }).immediate();
}

export function changeShare(id: string, ownerId: string, userId: string, role: Share['role'] | null): Share[] {
  const db = database();
  return db.transaction(() => {
    lookup(db, id, ownerId, 'owner');
    if (!findDemoUser(userId)) throw new ApiError(400, 'Unknown demo identity.');
    if (userId === ownerId) throw new ApiError(400, 'The owner cannot be a share recipient.');
    if (role) {
      db.prepare(`INSERT INTO shares (document_id, user_id, role) VALUES (?, ?, ?)
                  ON CONFLICT (document_id, user_id) DO UPDATE SET role = excluded.role`).run(id, userId, role);
    } else {
      db.prepare('DELETE FROM shares WHERE document_id = ? AND user_id = ?').run(id, userId);
    }
    return shares(db, id);
  }).immediate();
}
