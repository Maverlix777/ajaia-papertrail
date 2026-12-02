# Papertrail — Ajaia submission

- **Live app:** https://docs.kolobovdjp.org/
- **Repository:** https://github.com/Maverlix777/ajaia-papertrail
- **Single reviewer package:** https://github.com/Maverlix777/ajaia-papertrail/releases/tag/v1.0.0 (source ZIP, walkthrough, and release notes; no sign-in required). This is a public GitHub package rather than a Google Drive folder.
- **Walkthrough:** [Download the narrated MP4](https://github.com/Maverlix777/ajaia-papertrail/releases/download/v1.0.0/walkthrough.mp4) · [plain URL](WALKTHROUGH_URL.txt)

## Included

| Path | Contents |
| --- | --- |
| `src/`, `public/`, `package*.json` | Next.js app, editor, API, persistence, styles and the dependency lock |
| `README.md`, `.env.example` | Local setup, seeded identities, import types and review steps |
| `ARCHITECTURE.md` | Storage, authorization, revision guard, import decisions and scope |
| `AI_WORKFLOW.md` | Tools, work division, output changed/rejected, provenance, verification |
| `tests/`, `samples/` | Route tests, Chrome browser journeys and original synthetic fixtures |
| `scripts/`, `WALKTHROUGH_URL.txt` | Reproducible English walkthrough pipeline and published video URL |

## Review in 90 seconds

Select **Continue as Alice** (no password), create a document, rename it, add formatting and save. Refresh to see it persist. Use **Import file** with the included DOCX sample or any synthetic `.txt`. Open the new document's **Share** dialog and grant **Bob Chen → Can view**. Choose **Continue as Bob** in a fresh browser profile, then open the document from **Shared with me**. He can read and export but cannot save edits or manage access. Use unique titles and made-up content; the demo's identity picker and data are public. Carol Reyes is another seeded identity without a password.

Local setup: Node.js 22.13+, `npm ci`, then `npm run dev`; open `http://localhost:3487` and see [README](README.md) for the test commands.

## Verified

- 8/8 automated Vitest tests; TypeScript check and production build passed.
- 3/3 Playwright tests against an isolated local production build: the two-identity editor/import/share path, a phone-width formatting round trip, and formatted draft recovery after a failed stale-revision reload.
- 2/2 applicable Playwright tests against the public HTTPS deployment; the destructive conflict fixture is local-only. Hosted readiness was also checked by exercising the product, not just the process-health endpoint.

## Scope, limits and provenance

Working: create, rename, edit, save/reopen, rich text, file-to-document import, durable ownership and viewer/editor sharing, text export, and refusal to overwrite newer revisions. No simultaneous text merging, real sign-in, private reviewer workspaces, comments, presence or version history; DOCX import is not layout-exact. With another 2–4 hours: isolate reviewers behind authentic identities, test concurrency and role changes more thoroughly, and add a minimal revision snapshot. I would still defer live co-editing.

The initial commit imports a private **pre-timer practice prototype**, including most app code, baseline tests and video tooling. The timed work scoped it against the actual brief, added a draft-recovery fix and regression, corrected validation handling and import labels, added formatting coverage, deployed a separate build/database, and made this video and reviewer package. AI agents contributed materially. [AI workflow](AI_WORKFLOW.md) breaks down what was reused and how it was verified.
