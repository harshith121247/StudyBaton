import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeResult, isExpired } from '../../extension/core/pending.js';

const details = { name: 'Gemini', files: '', isCopied: true, pasteKeys: 'Cmd + V' };

test('a waiting handoff is thrown away after 15 minutes', () => {
  const pending = { createdAt: 0 };
  assert.equal(isExpired(pending, 14 * 60 * 1000), false);
  assert.equal(isExpired(pending, 16 * 60 * 1000), true);
});

test('the notice says what to do next', () => {
  assert.match(describeResult('filled', details).help, /press Send yourself\.$/);
  assert.match(describeResult('filled', { ...details, files: 'a.png' }).help, /a\.png\./);
  assert.match(describeResult('sign_in', details).title, /Sign in to Gemini/);
  assert.match(describeResult('failed', details).help, /press Cmd \+ V/);
});

test('never tells you to paste when nothing was copied', () => {
  const { help } = describeResult('failed', { ...details, isCopied: false });
  assert.doesNotMatch(help, /Cmd/);
  assert.match(help, /click Copy/);
});
