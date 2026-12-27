import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { JSDOM } from 'jsdom';
import { fillClaude } from '../../extension/page/fill-claude.js';

const GLOBALS = ['document', 'window', 'DataTransfer', 'ClipboardEvent'];
const OPTIONS = {
  text: 'line one\nline two',
  selectors: ['.box'],
  timeLimitMs: 1500,
  path: '/new',
};

afterEach(() => GLOBALS.forEach((name) => delete globalThis[name]));

/** A page with a message box. onPaste says what its editor does with pasted text. */
function openPage(onPaste, html = '<main><div class="box" tabindex="0"></div></main>') {
  const { window } = new JSDOM(html, { url: 'https://claude.ai/new' });
  const { document } = window;
  // jsdom has no layout and no clipboard, so stand in for both.
  window.Element.prototype.getClientRects = () => [{}];
  Object.assign(globalThis, {
    window,
    document,
    DataTransfer: class {
      setData(type, value) {
        this[type] = value;
      }
      getData(type) {
        return this[type];
      }
    },
    ClipboardEvent: class {
      constructor(type, { clipboardData, ...options }) {
        return Object.assign(new window.Event(type, options), { clipboardData });
      }
    },
  });
  const pasted = [];
  document.addEventListener('paste', (event) => {
    pasted.push(event.clipboardData.getData('text/plain'));
    onPaste?.(event, document.querySelector('.box'));
  });
  return { document, window, pasted };
}

test('pastes the whole text once', async () => {
  const { pasted } = openPage((event, box) => {
    event.preventDefault();
    box.textContent = event.clipboardData.getData('text/plain');
  });
  assert.equal(await fillClaude(OPTIONS), 'filled');
  assert.deepEqual(pasted, [OPTIONS.text]);
});

test('accepts text that becomes an attachment next to the box', async () => {
  const { document } = openPage((event) => {
    event.preventDefault();
    setTimeout(() => document.querySelector('main').append('PASTED'), 300);
  });
  assert.equal(await fillClaude(OPTIONS), 'filled');
});

test('waits for a box that appears late and an editor that starts late', async () => {
  let isReady = false;
  const { document, pasted } = openPage((event, box) => {
    if (isReady) {
      event.preventDefault();
      box.textContent = 'done';
    }
  }, '<main></main>');
  setTimeout(() => {
    document.querySelector('main').innerHTML = '<div class="box"></div>';
  }, 200);
  setTimeout(() => {
    isReady = true;
  }, 700);
  assert.equal(await fillClaude(OPTIONS), 'filled');
  assert.ok(pasted.length >= 1);
});

test('says so when it cannot fill, and never pastes twice into a slow editor', async () => {
  openPage(null, '<main></main>');
  assert.equal(await fillClaude({ ...OPTIONS, timeLimitMs: 300 }), 'no_message_box');

  const { pasted } = openPage((event) => event.preventDefault());
  assert.equal(await fillClaude(OPTIONS), 'not_accepted');
  assert.equal(pasted.length, 1);
});

test('stops when the page moves on', async () => {
  const { window } = openPage(null);
  setTimeout(() => window.history.pushState({}, '', '/login'), 300);
  assert.equal(await fillClaude(OPTIONS), 'page_changed');
});

test('notices at once when the page had already moved on before it started', async () => {
  const { window } = openPage(null);
  window.history.pushState({}, '', '/login');
  const startedAt = performance.now();
  assert.equal(await fillClaude(OPTIONS), 'page_changed');
  assert.ok(performance.now() - startedAt < 200);
});
