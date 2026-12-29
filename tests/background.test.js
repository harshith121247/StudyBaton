import assert from 'node:assert/strict';
import { test } from 'node:test';

const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

/** Stands in for the parts of Chrome that background.js uses. */
function createChrome() {
  const listeners = {};
  const stored = {};
  const tab = { id: 1, status: 'loading', url: 'https://claude.ai/new' };
  const calls = [];
  const on = (name) => ({ addListener: (listener) => (listeners[name] = listener) });
  const chrome = {
    runtime: {
      id: 'me',
      onMessage: on('message'),
      getPlatformInfo: async () => ({ os: 'mac' }),
    },
    tabs: {
      create: async ({ url }) => ({ ...Object.assign(tab, { url }) }),
      get: async () => ({ ...tab }),
      onUpdated: on('updated'),
      onRemoved: on('removed'),
    },
    storage: {
      session: {
        get: async (key) => ({ [key]: stored[key] }),
        set: async (items) => Object.assign(stored, items),
        remove: async (key) => delete stored[key],
      },
    },
    scripting: {
      executeScript: ({ func, args }) =>
        new Promise((resolve) => {
          const finish = (result) => resolve([{ result }]);
          calls.push({ name: func.name, argument: args[0], finish });
          if (func.name === 'showNotice') {
            finish();
          }
        }),
    },
  };
  return { chrome, listeners, stored, tab, calls };
}

const fake = createChrome();
globalThis.chrome = fake.chrome;
await import('../extension/background.js');

const names = () => fake.calls.map(({ name }) => name);
const lastCall = () => fake.calls.at(-1);

async function startHandoff(destinationId = 'claude') {
  fake.calls.length = 0;
  fake.tab.status = 'loading';
  const message = {
    type: 'continue-in-chat',
    destinationId,
    text: 'chat',
    files: [],
    isCopied: true,
  };
  await new Promise((resolve) => {
    fake.listeners.message(message, { id: 'me' }, resolve);
  });
  fake.listeners.updated(1, { status: 'complete' });
  await tick();
}

test('fills once, tells the user and forgets the chat', async () => {
  await startHandoff();
  assert.deepEqual(names(), ['fillChat']);
  assert.equal(lastCall().argument.text, 'chat');
  lastCall().finish('filled');
  await tick();
  assert.match(lastCall().argument.title, /ready/);
  assert.deepEqual(fake.stored, {});

  fake.listeners.updated(1, { status: 'complete' });
  await tick();
  assert.deepEqual(names(), ['fillChat', 'showNotice']);
});

test('asks to sign in even when the page changes while it is still filling', async () => {
  await startHandoff();
  const fill = lastCall();
  fake.tab.url = 'https://claude.ai/login';
  fake.listeners.updated(1, { url: fake.tab.url });
  fake.listeners.updated(1, { status: 'complete' });
  fill.finish('page_changed');
  await tick();
  assert.deepEqual(names(), ['fillChat', 'showNotice']);
  assert.match(lastCall().argument.title, /Sign in/);

  // After signing in, the chat is still there and is filled in.
  fake.tab.url = 'https://claude.ai/new';
  fake.listeners.updated(1, { url: fake.tab.url });
  await tick();
  assert.equal(lastCall().name, 'fillChat');
  lastCall().finish('filled');
  await tick();
  assert.deepEqual(fake.stored, {});
});

test('ignores messages from elsewhere and forgets the chat when the tab closes', async () => {
  const message = { type: 'continue-in-chat', destinationId: 'claude', text: 'x' };
  assert.equal(
    fake.listeners.message(message, { id: 'other' }, () => {}),
    false,
  );

  await startHandoff();
  lastCall().finish(null);
  await fake.listeners.removed(1);
  assert.deepEqual(fake.stored, {});
});

test('opens Gemini and fills it in when you choose it', async () => {
  await startHandoff('gemini');
  assert.equal(fake.tab.url, 'https://gemini.google.com/app');
  assert.deepEqual(names(), ['fillChat']);
  assert.match(lastCall().argument.selectors[0], /ql-editor/);
  assert.equal(lastCall().argument.path, '/app');
  lastCall().finish('filled');
  await tick();
  assert.match(lastCall().argument.title, /ready/);
  assert.deepEqual(fake.stored, {});
});

test('waits while you sign in to Google, and never fills in another site', async () => {
  await startHandoff('gemini');
  const fill = lastCall();
  fake.tab.url = 'https://accounts.google.com/signin';
  fake.listeners.updated(1, { url: fake.tab.url });
  fill.finish(null);
  await tick();
  // Claude is a site we may fill in, but this chat was meant for Gemini.
  fake.tab.url = 'https://claude.ai/new';
  fake.listeners.updated(1, { url: fake.tab.url });
  await tick();
  assert.deepEqual(names(), ['fillChat']);

  fake.tab.url = 'https://gemini.google.com/app';
  fake.listeners.updated(1, { url: fake.tab.url });
  await tick();
  assert.deepEqual(names(), ['fillChat', 'fillChat']);
  lastCall().finish('filled');
  await tick();
  assert.deepEqual(fake.stored, {});
});

test('opens nothing for a site it does not know', async () => {
  const message = { type: 'continue-in-chat', destinationId: 'elsewhere', text: 'x' };
  const answer = await new Promise((resolve) => {
    fake.listeners.message(message, { id: 'me' }, resolve);
  });
  assert.deepEqual(answer, { isOpened: false });
  assert.deepEqual(fake.stored, {});
});
