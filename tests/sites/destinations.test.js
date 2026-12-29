import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { claude } from '../../extension/sites/claude.js';
import {
  DESTINATIONS,
  findDestination,
  isPageOf,
  isSignInPage,
} from '../../extension/sites/destinations.js';
import { gemini } from '../../extension/sites/gemini.js';

test('finds a destination by its id', () => {
  assert.equal(findDestination('gemini'), gemini);
  assert.equal(findDestination('elsewhere'), null);
  assert.equal(findDestination(undefined), null);
});

test('only the site itself counts as its page', () => {
  assert.equal(isPageOf(claude, claude.newChatAddress), true);
  assert.equal(isPageOf(claude, 'https://claude.ai.example.org/new'), false);
  assert.equal(isPageOf(claude, 'https://accounts.google.com/?next=claude.ai'), false);
  assert.equal(isPageOf(claude, gemini.newChatAddress), false);
  assert.equal(isPageOf(gemini, gemini.newChatAddress), true);
  assert.equal(isPageOf(gemini, 'https://accounts.google.com/signin'), false);
  assert.equal(isPageOf(gemini, undefined), false);
  assert.equal(isPageOf(gemini, 'about:blank'), false);
});

test('recognises the sign-in pages', () => {
  assert.equal(isSignInPage(claude, 'https://claude.ai/login?returnTo=%2Fnew'), true);
  assert.equal(isSignInPage(claude, 'https://claude.ai/magic-link#abc'), true);
  assert.equal(isSignInPage(claude, claude.newChatAddress), false);
  assert.equal(isSignInPage(claude, 'https://claude.ai/chat/login'), false);
  assert.equal(isSignInPage(gemini, gemini.newChatAddress), false);
});

test('the extension may open exactly the sites it can fill in', () => {
  const manifest = JSON.parse(
    readFileSync(new URL('../../extension/manifest.json', import.meta.url)),
  );
  assert.deepEqual(
    manifest.host_permissions,
    DESTINATIONS.map(({ host }) => `https://${host}/*`),
  );
});

test("finds Gemini's message box and not its hidden paste box", () => {
  const { document } = new JSDOM(`<rich-textarea>
    <div class="ql-clipboard" contenteditable="true"></div>
    <div class="ql-editor ql-blank" contenteditable="true" role="textbox"></div>
  </rich-textarea>`).window;
  for (const selector of gemini.messageBoxSelectors) {
    const found = [...document.querySelectorAll(selector)];
    assert.equal(found.length, 1);
    assert.equal(found[0].getAttribute('role'), 'textbox');
  }
});
