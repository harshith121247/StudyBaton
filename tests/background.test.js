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
      create: async () => ({ ...tab }),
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

async function startHandoff() {
  fake.calls.length = 0;
  Object.assign(fake.tab, { status: 'loading', url: 'https://claude.ai/new' });
  const message = { type: 'continue-in-claude', text: 'chat', files: [], isCopied: true };
  await new Promise((resolve) => {
    fake.listeners.message(message, { id: 'me' }, resolve);
  });
  fake.listeners.updated(1, { status: 'complete' });
  await tick();
}

test('fills once, tells the user and forgets the chat', async () => {
  await startHandoff();
  assert.deepEqual(names(), ['fillClaude']);
  assert.equal(lastCall().argument.text, 'chat');
  lastCall().finish('filled');
  await tick();
  assert.match(lastCall().argument.title, /ready/);
  assert.deepEqual(fake.stored, {});

  fake.listeners.updated(1, { status: 'complete' });
  await tick();
  assert.deepEqual(names(), ['fillClaude', 'showNotice']);
});

test('asks to sign in even when the page changes while it is still filling', async () => {
  await startHandoff();
  const fill = lastCall();
  fake.tab.url = 'https://claude.ai/login';
  fake.listeners.updated(1, { url: fake.tab.url });
  fake.listeners.updated(1, { status: 'complete' });
  fill.finish('page_changed');
  await tick();
  assert.deepEqual(names(), ['fillClaude', 'showNotice']);
  assert.match(lastCall().argument.title, /Sign in/);

  // After signing in, the chat is still there and is filled in.
  fake.tab.url = 'https://claude.ai/new';
  fake.listeners.updated(1, { url: fake.tab.url });
  await tick();
  assert.equal(lastCall().name, 'fillClaude');
  lastCall().finish('filled');
  await tick();
  assert.deepEqual(fake.stored, {});
});

test('ignores messages from elsewhere and forgets the chat when the tab closes', async () => {
  const message = { type: 'continue-in-claude', text: 'x', files: [], isCopied: true };
  assert.equal(
    fake.listeners.message(message, { id: 'other' }, () => {}),
    false,
  );

  await startHandoff();
  lastCall().finish(null);
  await fake.listeners.removed(1);
  assert.deepEqual(fake.stored, {});
});
