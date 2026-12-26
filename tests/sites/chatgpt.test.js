import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getPageType } from '../../extension/sites/chatgpt.js';

test('recognises a normal chat', () => {
  assert.equal(getPageType('https://chatgpt.com/c/abc123'), 'chat');
});

test('ignores extra bits at the end of the address', () => {
  assert.equal(getPageType('https://chatgpt.com/c/abc123/?model=x#top'), 'chat');
});

test('recognises a chat inside a custom GPT or project', () => {
  assert.equal(getPageType('https://chatgpt.com/g/my-gpt/c/abc123'), 'chat');
});

test('recognises a chat made while signed out', () => {
  assert.equal(getPageType('https://chatgpt.com/uc/abc123'), 'chat');
});

test('ChatGPT pages without an open chat are not chats', () => {
  assert.equal(getPageType('https://chatgpt.com/'), 'chatgpt');
  assert.equal(getPageType('https://chatgpt.com/c/'), 'chatgpt');
});

test('other sites are not ChatGPT, even with a similar address', () => {
  assert.equal(getPageType('https://claude.ai/chat/abc123'), 'other');
  assert.equal(getPageType('https://chatgpt.com.example.org/c/abc123'), 'other');
  assert.equal(
    getPageType('https://example.org/?next=https://chatgpt.com/c/abc'),
    'other',
  );
});

test('a missing or broken address does not crash', () => {
  assert.equal(getPageType(undefined), 'other');
  assert.equal(getPageType('not an address'), 'other');
});
