// One short on-screen beat per recorded action. Text is also the caption source.
export const beats = {
  intro: ['01 / WRITE', 'Papertrail — practice prototype', 'Real Chrome footage • synthesized English narration', [
    'This is Papertrail, a practice prototype for writing and sharing documents in a browser.',
    'You’re seeing the actual app in Chrome, with a synthesized voice and entirely fictional sample files.',
    'We’ll follow a short field briefing from a blank page to a separate reader’s session.',
  ]],
  signin: ['01 / WRITE', 'Choose the owner persona', 'Alice • separate demo session', [
    'I’ll start as Alice. These are bundled demo identities, not production accounts. The point is to make ownership and sharing easy to see without asking anyone for credentials.',
  ]],
  create: ['01 / WRITE', 'Start with an empty document', 'New document → title → first paragraph', [
    'Alice creates a document and gives it a title. In this example, her crew is planning a fictional visit to the east pier. I’ll type one short line in the editor.',
  ]],
  format: ['01 / WRITE', 'Apply rich-text formatting', 'Bold is checked on the actual editor markup', [
    'Next I’ll use the Bold control for the words East pier. The change applies to the text entered next, not to the whole paragraph. Notice that the lead-in remains regular weight.',
  ]],
  save: ['02 / PERSIST', 'Save Alice’s draft', 'The interface must report Saved', [
    'Edits can autosave while Alice types. I’ll click Save as well, then reload. The saved indicator tells us what the interface reports; the reload checks what actually comes back.',
  ]],
  reload: ['02 / PERSIST', 'Reload → reopen if needed', 'Title, body and bold should all survive', [
    'After reloading, the title and both pieces of text are still present. East pier is still bold. This is the difference between checking a momentary editor state and checking a saved document.',
  ]],
  import: ['03 / IMPORT', 'Import an original Word fixture', 'DOCX → a new document; does not overwrite the draft', [
    'Now I’ll import a Word file written for this walkthrough. The file becomes a separate document. In this simple fixture, the heading and the bold opening phrase both come through.',
  ]],
  inspect: ['03 / IMPORT', 'Review the converted document', 'Simple formatting, not Word layout fidelity', [
    'The new title comes from the filename, while the body comes from the file itself. This demonstrates basic content and formatting, not a promise that every Word layout will look identical.',
  ]],
  chooser: ['04 / SHARE', 'Pick who can open this document', 'Alice → Share → Bob → Viewer', [
    'Alice opens Share, selects Bob, and sets the access level to Viewer. That choice applies to this briefing only. Her earlier draft isn’t included in the grant.',
  ]],
  grant: ['04 / SHARE', 'Grant viewer access', 'Viewer can open and export, but cannot edit', [
    'With the recipient and role selected, Alice grants access. Instead of switching names inside the same tab, I’m going to move to a second browser context to check what Bob actually receives.',
  ]],
  bobSignIn: ['04 / SHARE', 'Switch to Bob’s browser context', 'Independent Chrome cookies and session state', [
    'This is Bob’s session, with its own cookies and storage. Under Shared with me, there is an entry for the briefing. Bob doesn’t see Alice’s private notes among his documents.',
  ]],
  viewer: ['05 / VERIFY', 'Open the briefing as a viewer', 'The title and editor are not editable for Bob', [
    'Bob opens the briefing by title. He can read the converted heading and body, but he can’t change them. The viewer role is useful when somebody needs the document without editing rights.',
  ]],
  export: ['05 / VERIFY', 'Export and check the download', 'Plain text contains the briefing with no HTML tags', [
    'Read-only doesn’t mean locked in. Bob can export a plain text copy.',
    'The walkthrough checks the downloaded file for the briefing title and meeting instructions, rather than just noticing a button click.',
  ]],
  design: ['05 / VERIFY', 'Design: document scope and roles', 'Editable owner view • read-only recipient view', [
    'The design keeps editing, importing, and sharing distinct. An import creates a new item; sharing targets that item; the recipient’s access is visible without asking them to infer it from the owner’s screen.',
  ]],
  qa: ['05 / VERIFY', 'Testing: persistence → sharing → export', 'Playwright checks the workflow in independently signed-in contexts', [
    'The browser test checks the same path: saved formatting after reload, a separate Word import, a viewer grant, and export in Bob’s session.',
    'It uses unique sample names and removes the documents it creates.',
    'That’s Papertrail: a practice prototype, demonstrated with synthetic fixtures and narration.',
  ]],
};
