import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { afterAll as after, beforeAll as before, test } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import type { Doc, DocSummary, Share, User } from '../../src/lib/contracts';

const origin = 'http://localhost:3131';
let session: typeof import('../../src/app/api/session/route');
let health: typeof import('../../src/app/api/health/route');

before(async () => {
  process.env.APP_ORIGIN = origin;
  process.env.SESSION_SECRET = randomBytes(32).toString('base64url');
  process.env.DB_PATH = ':memory:';
  session = await import('../../src/app/api/session/route');
  health = await import('../../src/app/api/health/route');
});

after(() => {
  delete process.env.APP_ORIGIN;
  delete process.env.SESSION_SECRET;
  delete process.env.DB_PATH;
});

function request(path: string, method = 'GET', cookie?: string, body?: unknown, from = origin) {
  const headers = new Headers();
  if (method !== 'GET') headers.set('Origin', from);
  if (cookie) headers.set('Cookie', cookie);
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  return new Request(origin + '/api/' + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function json<T>(response: Response | Promise<Response>, expected = 200): Promise<T> {
  const resolved = await response;
  const body = await resolved.json();
  assert.equal(resolved.status, expected, JSON.stringify(body));
  return body as T;
}

async function signIn(userId: string): Promise<string> {
  const res = await session.POST(request('session', 'POST', undefined, { userId }));
  const { user } = await json<{ user: User }>(res);
  assert.equal(user.id, userId);
  const setCookie = res.headers.get('Set-Cookie');
  assert.ok(setCookie);
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Lax/i);
  return setCookie.split(';', 1)[0];
}

test('health and anonymous session are usable without touching the database', async () => {
  assert.deepEqual(await json(health.GET()), { ok: true });
  assert.deepEqual(await json(session.GET(request('session'))), { user: null });
});

test('the signed session identifies a demo user and sign-out clears it', async () => {
  const cookie = await signIn('alice');
  assert.deepEqual(await json(session.GET(request('session', 'GET', cookie))), {
    user: { id: 'alice', name: 'Alice Morgan' },
  });
  const tampered = cookie.replace('alice.', 'bob.');
  assert.notEqual(tampered, cookie);
  assert.deepEqual(await json(session.GET(request('session', 'GET', tampered))), { user: null });
  const logout = await session.DELETE(request('session', 'DELETE', cookie));
  assert.ok(logout.ok);
  assert.match(logout.headers.get('Set-Cookie') ?? '', /Max-Age=0/i);
});

test('mutations reject an untrusted origin; invalid demo identities get a JSON error', async () => {
  const cross = await session.POST(request('session', 'POST', undefined, { userId: 'alice' }, 'https://example.invalid'));
  assert.equal(typeof (await json<{error: string}>(cross, 403)).error, 'string');
  const missing = new Request(origin + '/api/session', { method: 'DELETE' });
  assert.equal((await session.DELETE(missing)).status, 403);
  const bad = await session.POST(request('session', 'POST', undefined, { userId: 'not-a-demo-user' }));
  assert.equal(typeof (await json<{error: string}>(bad, 400)).error, 'string');
});

function docContext(id: string) {
  return { params: Promise.resolve({ id }) };
}

function shareContext(id: string, userId: string) {
  return { params: Promise.resolve({ id, userId }) };
}

test('document lifecycle enforces per-identity roles and detects stale revisions', async () => {
  const collection = await import('../../src/app/api/documents/route');
  const item = await import('../../src/app/api/documents/[id]/route');
  const sharing = await import('../../src/app/api/documents/[id]/shares/[userId]/route');
  const alice = await signIn('alice');
  const bob = await signIn('bob');
  const carol = await signIn('carol');

  assert.equal((await collection.GET(request('documents'))).status, 401);
  const { document } = await json<{ document: Doc }>(await collection.POST(
    request('documents', 'POST', alice, { title: '  Draft  ' }),
  ), 201);
  const { id, revision } = document;
  assert.equal(document.owner.id, 'alice');
  assert.equal(document.role, 'owner');
  assert.equal(document.title, 'Draft');
  const context = docContext(id);
  const path = `documents/${id}`;
  const sharePath = `${path}/shares/bob`;
  const shareBob = shareContext(id, 'bob');
  assert.equal((await item.GET(request(path, 'GET', carol), context)).status, 404);
  assert.equal((await sharing.PUT(request(`${path}/shares/alice`, 'PUT', alice, { role: 'viewer' }),
    shareContext(id, 'alice'))).status, 400);

  const { shares } = await json<{ shares: Share[] }>(await sharing.PUT(
    request(sharePath, 'PUT', alice, { role: 'viewer' }), shareBob,
  ));
  assert.deepEqual(shares, [{ user: { id: 'bob', name: 'Bob Chen' }, role: 'viewer' }]);
  assert.deepEqual((await json<{document: Doc}>(await item.GET(request(path, 'GET', alice), context))).document.shares, shares);
  const bobLists = await json<{ owned: DocSummary[]; shared: DocSummary[] }>(await collection.GET(request('documents', 'GET', bob)));
  assert.deepEqual(bobLists.owned, []);
  assert.deepEqual(bobLists.shared.map(({ id, role }) => ({ id, role })), [{ id, role: 'viewer' }]);
  assert.ok(!('html' in bobLists.shared[0]) && !('shares' in bobLists.shared[0]));
  const bobDoc = await json<{ document: Doc }>(await item.GET(request(path, 'GET', bob), context));
  assert.deepEqual(bobDoc.document.shares, []);
  assert.equal((await item.PATCH(request(path, 'PATCH', bob, { title: 'No', revision }), context)).status, 403);
  assert.equal((await sharing.PUT(request(sharePath, 'PUT', bob, { role: 'editor' }), shareBob)).status, 403);

  assert.equal((await sharing.PUT(request(sharePath, 'PUT', alice, { role: 'editor' }), shareBob)).status, 200);
  const saved = await json<{ document: Doc }>(await item.PATCH(
    request(path, 'PATCH', bob, { title: 'Edited', html: '<h2>Kept</h2><img src="https://example.invalid/photo"><p style="text-align: center">Body</p>', revision }), context,
  ));
  assert.equal(saved.document.role, 'editor');
  assert.equal(saved.document.title, 'Edited');
  assert.equal(saved.document.revision, revision + 1);
  assert.match(saved.document.html, /<h2>Kept<\/h2>/);
  assert.doesNotMatch(saved.document.html, /example\.invalid|<img/);
  assert.equal((await item.PATCH(request(path, 'PATCH', alice, { title: 'Old', revision }), context)).status, 409);
  assert.equal((await item.DELETE(request(path, 'DELETE', bob), context)).status, 403);

  assert.deepEqual(await json(await sharing.DELETE(request(sharePath, 'DELETE', alice), shareBob)), { shares: [] });
  assert.equal((await item.GET(request(path, 'GET', bob), context)).status, 404);
  const removed = await item.DELETE(request(path, 'DELETE', alice), context);
  assert.equal(removed.status, 204);
  assert.equal(await removed.text(), '');
  assert.equal((await item.GET(request(path, 'GET', alice), context)).status, 404);
});

function upload(cookie: string, name: string, file: BlobPart) {
  const form = new FormData();
  form.append('file', new Blob([file]), name);
  return new Request(`${origin}/api/documents/import`, { method: 'POST', headers: { Origin: origin, Cookie: cookie }, body: form });
}

function wordFixture() {
  const ns = 'http://schemas.openxmlformats.org';
  return zipSync({
    '[Content_Types].xml': strToU8(`<Types xmlns="${ns}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`),
    '_rels/.rels': strToU8(`<Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`),
    'word/document.xml': strToU8(`<w:document xmlns:w="${ns}/wordprocessingml/2006/main"><w:body><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Fictional field notes</w:t></w:r></w:p></w:body></w:document>`),
  });
}

test('imports local DOCX, Markdown, plain text, and HTML as new sanitized documents', async () => {
  const importer = await import('../../src/app/api/documents/import/route');
  const alice = await signIn('alice');
  const cases = [
    { name: 'Field notes.docx', input: Uint8Array.from(wordFixture()), expected: /<strong>Fictional field notes<\/strong>/ },
    { name: 'Field notes.md', input: '# Brief\n\n**Fictional** details', expected: /<h1>Brief<\/h1>\s*<p><strong>Fictional<\/strong>/ },
    { name: 'Field notes.txt', input: 'A & B\r\n<p>literal</p>', expected: /A &amp; B<br\s*\/?>&lt;p&gt;literal&lt;\/p&gt;/ },
    { name: 'Field notes.html', input: '<h2>Brief</h2><img src="https://example.invalid/remote.png">', expected: /^<h2>Brief<\/h2>$/ },
  ];
  const ids = new Set<string>();
  for (const { name, input, expected } of cases) {
    const { document } = await json<{ document: Doc }>(importer.POST(upload(alice, name, input)), 201);
    assert.equal(document.title, 'Field notes');
    assert.equal(document.role, 'owner');
    assert.match(document.html, expected);
    ids.add(document.id);
  }
  assert.equal(ids.size, cases.length);
  assert.equal((await importer.POST(upload(alice, 'notes.docx', 'not a DOCX'))).status, 422);
  assert.equal((await importer.POST(upload(alice, 'notes.pdf', 'unsupported format'))).status, 415);
});

test('rejects excessive request bodies and enforces upload and expanded DOCX limits', async () => {
  const importer = await import('../../src/app/api/documents/import/route');
  const alice = await signIn('alice');
  const stream = new ReadableStream({ start(controller) {
    for (let i = 0; i < 5; i++) controller.enqueue(new Uint8Array(1024));
    controller.close();
  } });
  const raw = new Request(`${origin}/api/session`, {
    method: 'POST', body: stream, headers: { Origin: origin, 'Content-Type': 'application/json' },
    duplex: 'half',
  } as RequestInit & { duplex: 'half' });
  assert.match((await json<{ error: string }>(session.POST(raw), 413)).error, /too large/i);
  const tooLarge = new Uint8Array(2 * 1024 * 1024 + 1);
  assert.equal((await importer.POST(upload(alice, 'large.txt', tooLarge))).status, 413);
  const overLimit = zipSync({ 'word/document.xml': strToU8(' '.repeat(2 * 1024 * 1024 + 1)), '[Content_Types].xml': strToU8('<Types/>') });
  assert.match((await json<{ error: string }>(importer.POST(upload(alice, 'large.docx', Uint8Array.from(overLimit))), 413)).error, /expanded/i);
});

test('a viewer can export readable UTF-8 text without exposing link destinations', async () => {
  const collection = await import('../../src/app/api/documents/route');
  const item = await import('../../src/app/api/documents/[id]/route');
  const sharing = await import('../../src/app/api/documents/[id]/shares/[userId]/route');
  const exporting = await import('../../src/app/api/documents/[id]/export/route');
  const alice = await signIn('alice');
  const bob = await signIn('bob');
  const carol = await signIn('carol');
  const { document: { id, revision } } = await json<{ document: Doc }>(
    collection.POST(request('documents', 'POST', alice, { title: 'Café / notes' })), 201,
  );
  const path = `documents/${id}`;
  const context = docContext(id);
  const html = '<h1>Heading &amp; café</h1><p><a href="https://example.invalid/hidden">Reference</a><br>Next line</p><ol start="3"><li><p>First</p></li><li><p>Second</p></li></ol>';
  assert.equal((await item.PATCH(request(path, 'PATCH', alice, { revision, html }), context)).status, 200);
  assert.equal((await sharing.PUT(request(`${path}/shares/bob`, 'PUT', alice, { role: 'viewer' }), shareContext(id, 'bob'))).status, 200);
  const result = await exporting.GET(request(`${path}/export`, 'GET', bob), context);
  assert.equal(result.status, 200);
  assert.match(result.headers.get('Content-Type') ?? '', /^text\/plain; charset=utf-8$/);
  assert.match(result.headers.get('Content-Disposition') ?? '', /^attachment;.*Caf%C3%A9%20_%20notes\.txt$/);
  assert.equal(await result.text(), 'Heading & café\n\nReference\nNext line\n\n3. First\n4. Second\n');
  assert.equal((await exporting.GET(request(`${path}/export`, 'GET', carol), context)).status, 404);
});

test('document quota leaves storage reusable after its owner removes a document', async () => {
  const collection = await import('../../src/app/api/documents/route');
  const item = await import('../../src/app/api/documents/[id]/route');
  const carol = await signIn('carol');
  const created: string[] = [];
  for (let i = 0; i < 50; i++) {
    const { document } = await json<{ document: Doc }>(collection.POST(request('documents', 'POST', carol, {})), 201);
    assert.equal(document.title, 'Untitled document');
    created.push(document.id);
  }
  // A quota failure is not a stale revision; the editor reserves 409 for conflicts.
  assert.match((await json<{ error: string }>(collection.POST(request('documents', 'POST', carol)), 422)).error, /quota/i);
  const id = created[0];
  assert.equal((await item.DELETE(request(`documents/${id}`, 'DELETE', carol), docContext(id))).status, 204);
  assert.equal((await collection.POST(request('documents', 'POST', carol))).status, 201);
});
