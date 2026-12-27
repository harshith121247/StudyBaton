import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  isClaudePage,
  isSignInPage,
  NEW_CHAT_ADDRESS,
} from '../../extension/sites/claude.js';

test('only claude.ai itself counts as Claude', () => {
  assert.equal(isClaudePage(NEW_CHAT_ADDRESS), true);
  assert.equal(isClaudePage('https://claude.ai.example.org/new'), false);
  assert.equal(isClaudePage('https://accounts.google.com/?next=claude.ai'), false);
  assert.equal(isClaudePage(undefined), false);
  assert.equal(isClaudePage('about:blank'), false);
});

test('recognises the sign-in pages', () => {
  assert.equal(isSignInPage('https://claude.ai/login?returnTo=%2Fnew'), true);
  assert.equal(isSignInPage('https://claude.ai/magic-link#abc'), true);
  assert.equal(isSignInPage(NEW_CHAT_ADDRESS), false);
  assert.equal(isSignInPage('https://claude.ai/chat/login'), false);
});
