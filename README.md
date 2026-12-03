# Papertrail

A small document workspace built around one workflow: write or import a document, save it, and share it with a teammate without sending another copy.

**[Public demo (not verified)](https://docs.kolobovdjp.org/)** · [Submission](SUBMISSION.md) · [Architecture](ARCHITECTURE.md) · [AI workflow](AI_WORKFLOW.md)

## Try it in two browser windows

1. Choose **Continue as Alice**. Select **New document**, give it a unique title, and type a sentence. Try bold, italic, underline, H1–H3, and bulleted or numbered lists. Click **Save** or wait for **Saved**, then refresh to verify the result.
2. Select **Import file** and upload [`samples/harbor-briefing.docx`](samples/harbor-briefing.docx). It becomes a new editable document, leaving your earlier draft untouched. The sample folder also contains Markdown and plain text.
3. On the imported document, click **Share** → **Bob Chen** → **Can view** → **Grant access**.
4. In a fresh Chrome window/profile, choose **Continue as Bob**. Under **Shared with me**, open the imported document. It is read-only; Alice's other draft is absent. Try **Export text**. As Alice, grant **Can edit** instead or revoke the grant; reopen as Bob to check the result.

Alice Morgan, Bob Chen and Carol Reyes are seeded identities. Anyone with access to the app can choose any demo identity. **Use synthetic content in a shared deployment.** For a separate workspace, run locally against your own SQLite database.

## Run locally

Requires Node.js **22.13+** and npm. A platform without a prebuilt SQLite binary may also need Python, make, and a C/C++ compiler.

```sh
npm ci
npm run dev
# Open http://localhost:3487
```

Development creates `data/papertrail.sqlite`; restart or refresh does not delete it. `npm run build` produces the production build. For `npm start`, set `APP_ORIGIN` to the exact browser-facing origin (e.g. `http://localhost:3487`), `DB_PATH` to a writable private SQLite file path, and `SESSION_SECRET` to a newly generated random value (`openssl rand -hex 32`). Do not check in credentials or database files. A public deployment needs HTTPS, one writable persistent volume and one app process.

## Run tests

Run the negative-path suite from the repository root. It uses Node's test runner and needs no dependency install, network access, or running app.

```sh
node --experimental-strip-types --test tests/negative/negative-path.test.mjs
```

Run `npm ci` before using these commands. They were not verified here.

- `npm test` runs Vitest tests in `tests/unit` against isolated SQLite state.
- `npm run test:e2e` runs Playwright tests in `tests/e2e` with Google Chrome (`/usr/bin/google-chrome`). Start the app with `npm run dev` in another shell first. The default target is `http://localhost:3487`.
- `npm run typecheck` runs TypeScript without emitting build files.

## Repository layout

| Path | Contents |
| --- | --- |
| `src/app` | Next.js pages, layout and styles |
| `src/app/api` | Route handlers for sessions, documents, sharing, import, export and health |
| `src/lib/server` | SQLite persistence, session and access checks, import, sanitization and text export |
| `src/components` | Workspace UI, editor and sharing controls |
| `tests/unit` | Vitest route tests |
| `tests/e2e` | Playwright browser tests |
| `tests/negative` | Offline negative-path tests for helpers and text export |
| `samples` | Synthetic text, Markdown and DOCX samples and the DOCX generator |
| `scripts` | Walkthrough recording, media processing and narration tooling |

## Import and export

| Upload | Behavior |
| --- | --- |
| `.txt` | UTF-8 paragraphs and line breaks |
| `.md` / `.markdown` | Basic headings, lists and inline formatting |
| `.docx` | Basic headings, paragraphs, lists and inline formatting; not exact Word layout |
| `.html` / `.htm` | Supported text structure after sanitization; no scripts, images or embedded media |

Uploads are capped at **2 MiB** and stored rich text at **256 KiB** per document. The app surfaces unsupported or oversized files without replacing the current draft. Export is UTF-8 **plain text**, not a lossless markup export.

## Scope

Sharing is asynchronous: reopen or refresh to see another person's changes. The server checks access on each request. Stale saves never overwrite a newer revision; the editor keeps the working draft visible and lets you save a copy. There is no real identity verification, email invitation, real-time co-editing, comments, presence, or version timeline. The app warns about navigation while changes remain unsaved; do not rely on an unsaved draft surviving a tab close.
