import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const title = (page: Page) => page.getByRole('textbox', { name: 'Document title', exact: true });
const body = (page: Page) => page.getByRole('textbox', { name: 'Document body', exact: true });

test('a failed conflict reload keeps the formatted draft available to save as a copy', async ({ page, context, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  test.skip(!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin), 'Use a local test database.');
  const createdIds = new Set<string>();
  async function createVia(action: () => Promise<void>) {
    const [response] = await Promise.all([
      page.waitForResponse((res) => res.url() === `${origin}/api/documents` && res.request().method() === 'POST'),
      action(),
    ]);
    expect(response.status()).toBe(201);
    const { document: { id } } = await response.json() as { document: { id: string } };
    createdIds.add(id);
    return id;
  }

  try {
    await page.goto('/');
    await button(page, 'Continue as Alice').click();
    const id = await createVia(() => button(page, 'New document').click());
    await expect(body(page)).toBeEditable();
    const endpoint = `${origin}/api/documents/${encodeURIComponent(id)}`;

    const otherTab = await context.newPage();
    await otherTab.goto(`/?doc=${encodeURIComponent(id)}`);
    await body(otherTab).fill('A newer saved version');
    const [newer] = await Promise.all([
      otherTab.waitForResponse((res) => res.url() === endpoint && res.request().method() === 'PATCH'),
      button(otherTab, 'Save').click(),
    ]);
    expect(newer.status()).toBe(200);
    await expect(otherTab.getByRole('status')).toHaveText('Saved');

    await title(page).fill('My working title');
    await body(page).fill('Working ');
    await button(page, 'Bold').click();
    await page.keyboard.insertText('draft');
    await button(page, 'Save').click();
    const conflict = page.getByRole('alert').filter({ hasText: 'Someone saved a newer version.' });
    await expect(conflict).toBeVisible();

    // Another owner tab removes the original before the stale editor can reload it.
    const deleted = await otherTab.request.delete(endpoint, { headers: { Origin: origin } });
    expect(deleted.status()).toBe(204);

    const [reload] = await Promise.all([
      page.waitForResponse((res) => res.url() === endpoint && res.request().method() === 'GET'),
      button(page, 'Load latest version').click(),
    ]);
    expect(reload.status()).toBe(404);
    await expect(title(page), 'a failed reload must leave the unsaved title in the editor').toHaveValue('My working title');
    await expect(body(page).locator('strong')).toHaveText('draft');
    await expect(conflict).toContainText('Couldn’t load the latest version.');

    await createVia(() => button(page, 'Keep my edits as a copy').click());
    await expect(title(page)).toHaveValue('My working title (my copy)');
    await page.reload();
    await expect(title(page)).toHaveValue('My working title (my copy)');
    await expect(body(page)).toHaveText('Working draft');
    await expect(body(page).locator('strong')).toHaveText('draft');
  } finally {
    for (const id of createdIds) {
      const response = await page.request.delete(`/api/documents/${encodeURIComponent(id)}`, {
        headers: { Origin: origin },
        maxRedirects: 0,
      });
      expect([204, 404]).toContain(response.status());
    }
  }
});
