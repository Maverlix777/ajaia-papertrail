import assert from 'node:assert/strict';
import test from 'node:test';

import { cx, firstName, initials, roleLabel, timeAgo } from '../../src/components/utils.ts';
import { exportText, plainText } from '../../src/lib/server/export.ts';

const wrongTypes = [undefined, null, 42, {}];

test('name helpers return empty strings for empty and whitespace-only names', () => {
  for (const name of ['', ' \t\n ']) {
    assert.equal(firstName(name), '');
    assert.equal(initials(name), '');
  }
});

test('name helpers throw TypeError on non-string names', () => {
  for (const name of wrongTypes) {
    const message = name == null ? /reading 'trim'/ : /trim is not a function/;
    assert.throws(() => firstName(name), { name: 'TypeError', message });
    assert.throws(() => initials(name), { name: 'TypeError', message });
  }
});

test('roleLabel falls back to View only for unknown runtime roles', () => {
  for (const role of ['', ' \t ', 'admin', ...wrongTypes]) {
    assert.equal(roleLabel(role), 'View only');
  }
});

test('cx drops falsy parts and stringifies truthy numbers and objects', () => {
  assert.equal(cx('', false, undefined, null, 0), '');
  assert.equal(cx(' ', 42, {}), '  42 [object Object]');
});

test('timeAgo returns an empty string for unparseable ISO values', () => {
  const originalNow = Date.now;
  Date.now = () => Date.UTC(2025, 2, 1, 0, 1);
  try {
    for (const iso of ['', ' \t ', 'not-a-date', '2025-13-01T00:00:00Z', undefined, null, {}]) {
      assert.equal(timeAgo(iso), '');
    }
  } finally {
    Date.now = originalNow;
  }
});

test('timeAgo accepts an ISO date with a day that rolls into the next month', () => {
  const originalNow = Date.now;
  Date.now = () => Date.UTC(2025, 2, 1, 0, 1);
  try {
    assert.equal(timeAgo('2025-02-29T00:00:00Z'), '1 min ago');
  } finally {
    Date.now = originalNow;
  }
});

test('plainText returns an empty string for empty and whitespace-only HTML', () => {
  for (const html of ['', ' \t\n ']) {
    assert.equal(plainText(html), '');
  }
});

test('plainText throws TypeError on non-string HTML', () => {
  for (const html of wrongTypes) {
    const message = html == null ? /reading 'matchAll'/ : /matchAll is not a function/;
    assert.throws(() => plainText(html), { name: 'TypeError', message });
  }
});

test('plainText tolerates missing closing tags and discards a stray opening bracket', () => {
  assert.equal(plainText('<p><strong>unfinished'), 'unfinished');
  assert.equal(plainText('left < right'), 'left right');
  assert.equal(plainText('unfinished <span'), 'unfinished span');
});

test('plainText replaces out-of-range entities and preserves non-hex entity text', () => {
  assert.equal(plainText('<p>&#0; &#x110000; &#xZZ;</p>'), '\uFFFD \uFFFD &#xZZ;');
});

test('plainText starts ordered lists at one when the start attribute is nonnumeric', () => {
  assert.equal(plainText('<ol start="abc"><li>first</li><li>second</li></ol>'), '1. first\n2. second');
});

test('plainText returns a string for an unclosed paragraph with five MiB of text', () => {
  const body = 'x'.repeat(5 * 1024 * 1024);
  assert.equal(plainText(`<p>${body}`), body);
});

test('exportText uses the default filename for an empty title and returns an empty body', async () => {
  const response = exportText({ title: '', html: ' \t\n ' });
  assert.equal(response.headers.get('Content-Disposition'), `attachment; filename="document.txt"; filename*=UTF-8''document.txt`);
  assert.equal(await response.text(), '');
});

test('exportText replaces titles consisting solely of control characters or slashes', async () => {
  for (const title of ['\0\r\n\u007f', '/\\//']) {
    const response = exportText({ title, html: '<p>body</p>' });
    assert.equal(response.headers.get('Content-Disposition'), `attachment; filename="____.txt"; filename*=UTF-8''____.txt`);
    assert.equal(await response.text(), 'body\n');
  }
});

test('exportText throws TypeError on non-string titles with valid HTML', () => {
  for (const title of wrongTypes) {
    const message = title == null ? /reading 'replace'/ : /replace is not a function/;
    assert.throws(() => exportText({ title, html: '<p>body</p>' }), { name: 'TypeError', message });
  }
});
