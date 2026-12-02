import { expect, test } from '@playwright/test';

test('formatting round-trips through the editor at phone width', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Continue as Alice').click();
  const [created] = await Promise.all([
    page.waitForResponse(r => r.url() === `${origin}/api/documents` && r.request().method() === 'POST'),
    button('New document').click(),
  ]);
  expect(created.status()).toBe(201);
  const { document: { id } } = await created.json() as { document: { id: string } };
  try {
    const editor = page.getByRole('textbox', { name: 'Document body', exact: true });
    await expect(editor).toBeEditable();
    const title = page.getByRole('textbox', { name: 'Document title', exact: true });
    const heading = `Layout check ${id.slice(0, 8)}`;
    await title.fill(heading);
    await editor.fill('Day plan');
    await button('Heading 2').click();
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await button('Italic').click();
    await page.keyboard.insertText('Prepare');
    await button('Italic').click();
    await page.keyboard.insertText(' and ');
    await button('Underline').click();
    await page.keyboard.insertText('review');
    await button('Underline').click();
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await page.keyboard.insertText('Check agenda');
    await button('Bullet list').click();
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.keyboard.insertText('Confirm crew');
    await button('Numbered list').click();
    await button('Save').click();
    await expect(page.getByRole('status')).toHaveText('Saved');
    await page.reload();
    await expect(title).toHaveValue(heading);
    await expect(editor.locator('h2')).toHaveText('Day plan');
    await expect(editor.locator('em')).toHaveText('Prepare');
    await expect(editor.locator('u')).toHaveText('review');
    await expect(editor.locator('ul li')).toHaveText('Check agenda');
    await expect(editor.locator('ol li')).toHaveText('Confirm crew');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await button('Back to documents').click();
    await expect(button(heading)).toBeVisible();
    await button(heading).click();
    await expect(editor.locator('h2')).toHaveText('Day plan');
  } finally {
    const removed = await page.request.delete(`/api/documents/${encodeURIComponent(id)}`, { headers: { Origin: origin } });
    expect([204, 404]).toContain(removed.status());
  }
});
