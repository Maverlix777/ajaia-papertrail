import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const title = (page: Page) => page.getByLabel('Document title', { exact: true });
const editor = (page: Page) => page.locator('.tiptap');
const entry = (page: Page, name: string) => button(page, name);

async function openDocument(page: Page, name: string) {
  await entry(page, name).click();
  await expect(title(page)).toHaveValue(name);
}

async function refreshDocument(page: Page, name: string) {
  await page.reload();
  await expect(title(page).or(entry(page, name)).first()).toBeVisible();
  if (!(await title(page).isVisible()) || await title(page).inputValue() !== name) await openDocument(page, name);
  await expect(title(page)).toHaveValue(name);
}

async function downloadText(page: Page) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    button(page, 'Export text').or(page.getByRole('link', { name: 'Export text', exact: true })).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.txt$/i);
  const path = await download.path();
  expect(path).not.toBeNull();
  return readFile(path!, 'utf8');
}

test('Alice saves formatting, imports DOCX and shares it with read-only Bob', async ({ page: alice, browser, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const runId = randomBytes(5).toString('hex');
  const original = `E2E Harbor Light Notes ${runId}`;
  const imported = `E2E Harbor Briefing ${runId}`;
  const tracks: Promise<void>[] = [];
  const owned = new Set<string>();
  alice.on('response', (response) => {
    const url = new URL(response.url());
    if (url.origin !== origin || !/^\/api\/(documents(?:\/import)?|import)\/?$/.test(url.pathname) ||
      response.request().method() !== 'POST' || !response.ok()) return;
    tracks.push((async () => {
      const data = await response.json();
      const id: unknown = (data.document ?? data.doc ?? data).id;
      if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(id)) throw new Error('Creation returned no safe document ID for cleanup.');
      owned.add(id);
    })());
    // Observe parsing errors immediately; assert them in finally, not as unhandled rejections.
    void tracks.at(-1)!.catch(() => {});
  });
  const bobContext = await browser.newContext({ baseURL, acceptDownloads: true });
  const bob = await bobContext.newPage();
  try {
    await test.step('Alice starts a new document and saves an actual bold run', async () => {
      await alice.goto('/');
      await button(alice, 'Continue as Alice').click();
      await button(alice, 'New document').click();
      await title(alice).fill(original);
      await editor(alice).fill('Crew update: ');
      await button(alice, 'Bold').click();
      await alice.keyboard.insertText('East pier');
      await expect(editor(alice).locator('strong')).toHaveText('East pier');
      await button(alice, 'Save').click();
      await expect(alice.getByText('Saved', { exact: true })).toBeVisible();
    });

    await test.step('A fresh page load returns Alice’s title, text and bold mark', async () => {
      await refreshDocument(alice, original);
      await expect(editor(alice)).toHaveText('Crew update: East pier');
      await expect(editor(alice).locator('strong')).toHaveText('East pier');
    });

    await test.step('Import a unique DOCX under its filename as a separate new document', async () => {
      await alice.locator('input[type=file]').setInputFiles({
        name: `${imported}.docx`,
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        buffer: await readFile(join(process.cwd(), 'samples', 'harbor-briefing.docx')),
      });
      await expect(title(alice)).toHaveValue(imported);
      await expect(editor(alice).getByRole('heading', { name: 'Harbor Light briefing', exact: true })).toBeVisible();
      await expect(editor(alice).locator('strong')).toContainText('Friday tide watch.');
      await expect(editor(alice)).not.toContainText('Crew update');
      await refreshDocument(alice, imported);
      await expect(editor(alice)).toContainText('Bring the paper tide chart');
      await expect(editor(alice).locator('strong')).toContainText('Friday tide watch.');
      await Promise.all(tracks);
      expect(owned.size).toBe(2);
    });

    await test.step('Alice grants Bob viewer access to the imported document', async () => {
      await button(alice, 'Share').click();
      const dialog = alice.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await dialog.getByLabel('Collaborator', { exact: true }).selectOption('bob');
      await dialog.getByLabel('Access level', { exact: true }).selectOption('viewer');
      const [grant] = await Promise.all([
        alice.waitForResponse((res) => {
          const url = new URL(res.url());
          return url.origin === origin && /\/api\/documents\/[^/]+\/shares\/bob$/.test(url.pathname) && res.request().method() === 'PUT';
        }),
        dialog.getByRole('button', { name: 'Grant access', exact: true }).click(),
      ]);
      expect(grant.ok()).toBe(true);
    });

    await test.step('Bob finds that DOCX in his own session and can export but not edit', async () => {
      await bob.goto('/');
      await button(bob, 'Continue as Bob').click();
      await expect(bob.getByRole('heading', { name: 'Shared with me', exact: true })).toBeVisible();
      await expect(entry(bob, imported)).toBeVisible();
      await expect(entry(bob, original)).toHaveCount(0);
      await openDocument(bob, imported);
      await refreshDocument(bob, imported);
      await expect(editor(bob)).toHaveAttribute('contenteditable', 'false');
      await expect(title(bob)).not.toBeEditable();
      await expect(button(bob, 'Save')).toHaveCount(0);
      await expect(button(bob, 'Share')).toHaveCount(0);
      await expect(editor(bob)).toContainText('Meet at the east pier at nine.');
      const text = await downloadText(bob);
      expect(text).toContain('Harbor Light briefing');
      expect(text).toContain('Meet at the east pier at nine.');
      expect(text).not.toMatch(/<\/?(?:p|h1|strong)\b/i);
    });
  } finally {
    await bobContext.close();
    // Do not reauthenticate with a competing browser state or delete by title. Only IDs created by this page.
    const parsed = await Promise.allSettled(tracks);
    const cleanup = await Promise.allSettled([...owned].map(async (id) => {
      const path = `/api/documents/${encodeURIComponent(id)}`;
      const outcome = await alice.evaluate(async (target) => {
        const options = { redirect: 'error' as const, signal: AbortSignal.timeout(8_000), cache: 'no-store' as const };
        const removed = await fetch(target, { ...options, method: 'DELETE' });
        const after = await fetch(target, options);
        return [removed.status, after.status];
      }, path);
      return [204, 404].includes(outcome[0]) && outcome[1] === 404;
    }));
    const cleanupFailures = cleanup.filter((result) => result.status !== 'fulfilled' || !result.value).length;
    const parseFailures = parsed.filter((result) => result.status === 'rejected').length;
    expect(cleanupFailures + parseFailures, 'all documents created by the test were removed').toBe(0);
  }
});
