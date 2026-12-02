// One short on-screen beat per recorded action. Text is also the caption source.
// Each beat is [chapter, headline, note, narration lines]. Keep claims to what the footage or the repository shows.
// Stage length comes from the synthesized audio, so a beat must stay long enough for its timed action in video.mjs.
export const beats = {
  intro: ['01 / WRITE', 'Papertrail — shared documents', 'Real Chrome footage • synthesized English narration', [
    'This is Papertrail, a small document editor with sharing. It’s the real app in Chrome, with fictional sample files and a synthesized voice.',
    'One disclosure first. Most of this code comes from a practice build I made before the timer started. The brief allows AI and doesn’t prohibit reuse, so I’ll be specific at the end.',
  ]],
  signin: ['01 / WRITE', 'Choose the owner demo user', 'Alice • separate demo session', [
    'I start as Alice. Sign-in is a picker with three seeded demo people and no passwords. It makes ownership and sharing easy to review, but it is not real authentication.',
  ]],
  create: ['01 / WRITE', 'Start with an empty document', 'New document → title → first paragraph', [
    'Alice creates a document and gives it a title. The scenario is a fictional crew planning a visit to the east pier. I’ll type a short first line in the editor, then start formatting.',
  ]],
  format: ['01 / WRITE', 'Apply rich-text formatting', 'Bold is checked on the actual editor markup', [
    'Next, the Bold control for the words East pier. The change applies to the text entered next, so the lead-in stays regular weight.',
  ]],
  save: ['02 / PERSIST', 'Save Alice’s draft', 'The interface must report Saved', [
    'Edits autosave after typing stops. I’ll click Save too, then reload. The indicator shows what the interface believes. The reload shows what the server really returns.',
  ]],
  reload: ['02 / PERSIST', 'Reload → reopen if needed', 'Title, body and bold should all survive', [
    'After the reload, the title and both pieces of text are still there, and East pier is still bold. That’s the difference between a momentary editor state and a saved document.',
  ]],
  import: ['03 / IMPORT', 'Import an original Word fixture', 'DOCX → a new document; does not overwrite the draft', [
    'Now I import a Word file written for this walkthrough. It becomes a separate document, and in this simple fixture the heading and the bold opening phrase both come through.',
  ]],
  inspect: ['03 / IMPORT', 'Review the converted document', 'Simple formatting, not Word layout fidelity', [
    'The title comes from the filename and the body from the file. This shows basic content and formatting. It is not a promise that every Word layout will look identical.',
  ]],
  chooser: ['04 / SHARE', 'Pick who can open this document', 'Alice → Share → Bob → Viewer', [
    'Alice opens Share, picks Bob, and sets the access level to Viewer. That grant covers only this briefing. Her earlier draft stays private.',
  ]],
  grant: ['04 / SHARE', 'Grant viewer access', 'Viewer can open and export, but cannot edit', [
    'With person and role chosen, Alice grants access. To see what Bob really receives, I switch to a second browser context instead of changing names inside the same tab.',
  ]],
  bobSignIn: ['04 / SHARE', 'Switch to Bob’s browser context', 'Independent Chrome cookies and session state', [
    'This is Bob’s session, with its own cookies. Under Shared with me, the briefing appears. Bob doesn’t see Alice’s private draft anywhere in his documents.',
  ]],
  viewer: ['05 / VERIFY', 'Open the briefing as a viewer', 'The title and editor are not editable for Bob', [
    'Bob opens the briefing. He can read the heading and the body, but he can’t change them. The toolbar, Save and Share are gone for a viewer.',
  ]],
  export: ['05 / VERIFY', 'Export and check the download', 'Plain text contains the briefing with no HTML tags', [
    'Read-only doesn’t mean locked in. Bob can export a plain text copy.',
    'The recording script checks the downloaded file for the briefing title and the meeting instructions, not just a button click.',
  ]],
  design: ['06 / DECISIONS', 'Decision: the server owns permissions', 'Owner can revoke • viewer and editor roles only', [
    'Now the decisions. The server decides who can read or write, from a signed session cookie. The browser never decides. A document you can’t read looks like it doesn’t exist.',
    'Roles stay small: owner, viewer or editor, and the owner can revoke access at any time.',
  ]],
  decisions: ['06 / DECISIONS', 'Decision: one current revision', 'SQLite • stale-save guard • sanitized rich text', [
    'Storage is one SQLite database in a single Next.js process: lightweight and easy to review. Each save carries the revision it edited.',
    'If that’s stale, the server refuses the write. The editor keeps your text and offers to save a copy or load the latest. All rich text passes one allowlist sanitizer.',
  ]],
  scope: ['07 / CUT', 'Intentionally deprioritized', 'No real-time co-editing • no accounts • no history', [
    'What I cut on purpose: live co-editing and presence, real accounts and email invitations, comments, and version history. Sharing is asynchronous.',
    'Word import covers simple structure, not page layout, and export is plain text. I chose depth on a few things over shallow coverage of everything.',
  ]],
  qa: ['08 / TESTS', 'Testing: persistence → sharing → export', 'Unit and browser tests, plus this recorded run', [
    'Testing: unit tests cover sessions, permissions, stale revisions, import limits and export. A Playwright test follows the path you just saw, using uniquely named documents that it removes afterwards.',
    'Results for the submitted build are in the submission notes, not claimed here.',
  ]],
  ai: ['09 / AI', 'How AI was used — and what was reused', 'Practice baseline before Start • review, fixes, demo and packaging inside the window', [
    'Now AI and provenance. AI coding agents wrote most of this code: OpenAI Codex and Anthropic Claude models, coordinated in a workflow I call Night Shift. I’m not presenting it as hand-typed.',
    'The baseline was built before the timer started, and it’s disclosed as such. Inside the window I reviewed it, fixed usability problems, built a separate demo environment, added tests, and produced this walkthrough.',
    'I accepted output only after running the real app in a browser, and I rejected claims of real-time collaboration. With two to four more hours: real sign-in, version history, and concurrent-edit tests.',
  ]],
};
