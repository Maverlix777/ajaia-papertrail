import assert from 'node:assert/strict';
import { test } from 'node:test';
import { exportText, plainText } from '../../src/lib/server/export.ts';

test('plainText separates paragraphs and headings', () => {
  assert.equal(plainText('<h2>Title</h2><p>First</p><p>Second</p>'), 'Title\n\nFirst\n\nSecond');
});

test('plainText renders line breaks and horizontal rules', () => {
  assert.equal(plainText('<p>First<br>Second</p><hr><p>Third</p>'), 'First\nSecond\n\n---\n\nThird');
});

test('plainText renders nested unordered and ordered lists with a custom start', () => {
  const html = '<ul><li>Outer<ol start="3"><li>Inner<ul><li>Nested</li></ul></li>'
    + '<li>Next</li></ol></li><li>Last</li></ul>';
  assert.equal(plainText(html), '- Outer\n  3. Inner\n    - Nested\n  4. Next\n- Last');
});

test('plainText preserves whitespace in preformatted code', () => {
  const html = '<p>Code:</p><pre><code>one  two\n    three\t four</code></pre>';
  assert.equal(plainText(html), 'Code:\n\none  two\n    three\t four');
});

test('plainText separates cells with tabs and rows with newlines', () => {
  const html = '<table><tr><th>Name</th><th>Role</th></tr>'
    + '<tr><td>Ada</td><td>Editor</td></tr></table>';
  assert.equal(plainText(html), 'Name\tRole\nAda\tEditor');
});

test('plainText decodes named, decimal, and hexadecimal entities', () => {
  assert.equal(plainText('<p>&amp; &lt; &#65; &#x41; a&nbsp;b</p>'), '& < A A a b');
});

test('exportText returns text with a trailing newline and attachment headers', async () => {
  const res = exportText({ title: 'Notes/2026', html: '<p>Exported body</p>' });

  assert.equal(await res.text(), 'Exported body\n');
  assert.equal(res.headers.get('Content-Type'), 'text/plain; charset=utf-8');
  assert.equal(
    res.headers.get('Content-Disposition'),
    `attachment; filename="Notes_2026.txt"; filename*=UTF-8''Notes_2026.txt`,
  );
});
