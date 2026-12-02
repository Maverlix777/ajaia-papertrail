# Papertrail UI: accessible names (for E2E)

Entry: `Workspace.tsx` (client; rendered by `src/app/page.tsx`). Imports only `../lib/contracts` (relative) and `lucide-react`, `@tiptap/react`, `@tiptap/starter-kit`.

| Element | Selector / name |
| --- | --- |
| Login | buttons `Continue as Alice` / `Bob` / `Carol` |
| Create | button `New document` (sidebar; deep link `/?doc=ID`) |
| Import | `input[type=file]` (visually hidden, inside label "Import file") |
| Doc nav | `button` whose accessible name = exact doc title (aria-label) |
| Lists | headings `My documents`, `Shared with me` |
| Title | label `Document title` (input) |
| Body | `.tiptap` (also aria-label `Document body`) |
| Toolbar | `Bold` `Italic` `Underline` `Heading 1/2/3` `Bullet list` `Numbered list` (aria-pressed) |
| Save | button `Save`; status `role=status` text exactly `Saved` (others: `Unsaved changes`, `Saving…`, `Not saved`, `Conflict`) |
| Share | button `Share` (owner only) opens dialog; labels `Collaborator` (value = user id), `Access level` (`viewer`/`editor`), button `Grant access`, per-person `Revoke access for NAME`, `Close` |
| Export | link `Export text` (`/api/documents/ID/export`) |
| Delete | button `Delete document` (owner) then confirm `Delete permanently` |
| Sign out | button `Sign out` (sidebar) |

Behaviour: autosave 1.5 s after last edit, serial save queue, Ctrl/Cmd+S, `beforeunload` while dirty, 409 pauses saving and offers "Keep my edits as a copy" / "Load latest version". Viewers get read-only editor, no toolbar/Save/Share. Under 860 px the sidebar and document are separate screens (`Back to documents`).
