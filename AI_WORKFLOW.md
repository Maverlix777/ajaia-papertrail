# AI workflow and provenance

## Before vs. inside the timer

Before the assessment there was a private Papertrail practice prototype based on the expected product category, not the official timed brief. It already contained the Next.js/Tiptap workspace, SQLite/API and demo session implementation, import and sharing logic, roles, export and revision guard, sample files, and baseline tests and video tooling. The current brief permits AI tools and does not prohibit reuse. The first commit in this repository is a disclosed snapshot of that work; **its commit timestamp is not the creation date of the underlying code**.

The timed work was to map the actual brief, verify the baseline, fix draft recovery and validation behavior, write a browser regression, deploy a separate assessment build and database, make a new recorded walkthrough, and prepare reviewer materials. No existing training database or other private development history is included.

## Tools and division of work

I used Night Shift to coordinate OpenAI Codex-family and Anthropic Claude-family assistants. One lane focused on editor state and a regression for stale-save recovery; a second wrote and timed the English walkthrough; an independent review lane examined the code and flow. The orchestration pass controlled the requirement checklist, integration, tests, release scope and evidence. Most of the code is AI-generated or AI-assisted, not hand-typed. Piper synthesizes the English narration; the frames are from the actual app in Chrome.

## Outputs changed or rejected

- The baseline acted on “Load latest version” before it knew whether the replacement was available. I kept the current editor and its unsaved text mounted until the fetch succeeds, then verified the failure path still allows a formatted copy to be saved.
- I separated quota validation from HTTP 409 stale revisions so a full demo workspace doesn't incorrectly look like a simultaneous edit.
- I did not expand to live co-editing or present the seeded identity picker as real sign-in. Role checks and revision protection are not a collaborative text-merging protocol.
- I replaced the practice walkthrough narration, removed practice-only packaging/deployment instructions from the reviewer repository, and used a new clean source snapshot instead of publishing the training repository.

## Verification

Unit tests exercise route behavior with isolated SQLite state. Playwright follows a normal editor/import/share journey in actual Chrome and tests a failed conflict reload against a local test database. The review package records the local and hosted checks separately. The release video uses real actions (including reload, sharing as two identities, and export); caption text and voice are not a substitute for a working demo. See [SUBMISSION.md](SUBMISSION.md) for the evidence summary.
