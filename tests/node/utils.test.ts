import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cx, firstName, initials, roleLabel, timeAgo } from '../../src/components/utils.ts';

test('firstName returns the first word of a name', () => {
  assert.equal(firstName('Ada Lovelace'), 'Ada');
  assert.equal(firstName('Ada'), 'Ada');
});

test('initials handles one word, two words, extra spaces, and an empty name', () => {
  assert.equal(initials('ada'), 'A');
  assert.equal(initials('ada lovelace'), 'AL');
  assert.equal(initials('  ada   lovelace  '), 'AL');
  assert.equal(initials(''), '');
});

test('roleLabel returns a label for each document role', () => {
  assert.equal(roleLabel('owner'), 'Owner');
  assert.equal(roleLabel('editor'), 'Can edit');
  assert.equal(roleLabel('viewer'), 'View only');
});

test('cx joins class names and filters out falsy values', () => {
  assert.equal(cx('button', false, null, '', undefined, 'active'), 'button active');
});

test('timeAgo returns an empty string for an invalid ISO date', () => {
  assert.equal(timeAgo('invalid ISO date'), '');
});

test('timeAgo formats recent times by elapsed seconds, minutes, hours, and days', (t) => {
  const now = Date.UTC(2026, 0, 15, 12);
  t.mock.method(Date, 'now', () => now);

  assert.equal(timeAgo(new Date(now - 10_000).toISOString()), 'just now');
  assert.equal(timeAgo(new Date(now - 5 * 60_000).toISOString()), '5 min ago');
  assert.equal(timeAgo(new Date(now - 3 * 3_600_000).toISOString()), '3 h ago');
  assert.equal(timeAgo(new Date(now - 2 * 86_400_000).toISOString()), '2 d ago');
});
