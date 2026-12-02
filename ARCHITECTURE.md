# Architecture

```text
Chrome / React workspace  ── HTTPS ──►  Next.js route handlers
Tiptap editor   ◄────── JSON / HTML ──   session → access → mutation
                                           import → sanitizer
                                                      │
                                                      ▼
                                            SQLite (WAL)
```

## Key decisions

- **One server with durable storage.** A Next.js app serves the React workspace and API. SQLite stores `documents(id, owner_id, title, html, revision, updated_at)` and `shares(document_id, user_id, role)`. The latter has a composite key and a foreign key with cascade deletion. This is enough for a small asynchronous demo and avoids requiring a paid service.
- **Server-side access.** An expiring, signed HttpOnly cookie represents the selected demo identity. Application logic enforces owner/viewer/editor roles on reads and mutations. Access without a grant returns 404; a viewer cannot write and only an owner can grant, revoke or delete. This demonstrates authorization, not real authentication. State-changing requests check the configured application origin.
- **Asynchronous editing.** The UI debounces saves and sends the revision it edited. A transactional write checks the previous revision; stale writes return 409 without modifying persisted data. The working editor stays mounted until a requested replacement actually loads. Users can save a separate copy on a conflict instead of discarding their draft.
- **Document, not file, as the unit of work.** TXT, Markdown and DOCX become editable HTML. One server-side allowlist sanitizes uploaded and edited content; original files aren't retained. Request and rich-text sizes, DOCX entry count and decompression output, and document quotas are bounded. External file retrieval in DOCX conversion is disabled. Export uses the same permission gate and returns plain text.

## Routes

| Route | Responsibility |
| --- | --- |
| `/api/session` | Read, select or clear a demo identity |
| `/api/documents` | List owned/shared documents or create one |
| `/api/documents/:id` | Read, save/rename, or owner-delete |
| `/api/documents/import` | Upload and convert into a new document |
| `/api/documents/:id/shares/:userId` | Owner grant/update/revoke |
| `/api/documents/:id/export` | Authorized UTF-8 text download |
| `/api/health` | Process liveness; not a database readiness probe |

## Tradeoffs and next 2–4 hours

Real sign-in and per-reviewer workspace isolation would come first (seeded identity selection is intentionally public). Next, add targeted tests around simultaneous edits and role changes, then add a minimal revision snapshot at successful saves. Presence and live co-editing would stay out of this iteration: a protocol for merging edits has a different complexity and failure model than the app's single-authoritative-revision approach.
