import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  countMessages,
  previewText,
  summariseFiles,
} from '../../extension/core/conversation.js';

test('counts messages by speaker', () => {
  const messages = [
    { role: 'user', text: 'a' },
    { role: 'assistant', text: 'b' },
    { role: 'user', text: 'c' },
  ];
  assert.deepEqual(countMessages({ messages }), { total: 3, user: 2, assistant: 1 });
});

test('previews fit on one line', () => {
  assert.equal(previewText('  short\n\ntext ', 20), 'short text');
  assert.equal(previewText('a longer piece of text', 10), 'a longer…');
});

test('previews never cut an emoji in half', () => {
  assert.equal(previewText('ab😀cd', 4), 'ab😀…');
});

test('a long list of files is shortened', () => {
  assert.equal(summariseFiles(['a.png']), '1 file: a.png');
  assert.equal(summariseFiles(['a', 'b', 'c', 'd', 'e']), '5 files: a, b, c and 2 more');
});
