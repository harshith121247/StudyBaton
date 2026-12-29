// The service worker: the part of the extension that keeps working after the popup closes.
// Chrome may stop it at any time, so what it must remember lives in chrome.storage.session,
// which is kept in memory and emptied when the browser closes.

import { listFiles } from './core/conversation.js';
import { describeResult, isExpired } from './core/pending.js';
import { fillChat } from './page/fill-chat.js';
import { showNotice } from './page/show-notice.js';
import { findDestination, isPageOf, isSignInPage } from './sites/destinations.js';

const FILL_TIME_LIMIT_MS = 20000;

/** Tabs being filled right now, so that one handoff is never pasted twice. */
const busyTabs = new Set();
/** Tabs that changed page while they were being filled. */
const changedTabs = new Set();

const keyFor = (tabId) => `handoff-${tabId}`;
const forget = (tabId) => chrome.storage.session.remove(keyFor(tabId));

async function findPending(tabId) {
  const key = keyFor(tabId);
  const pending = (await chrome.storage.session.get(key))[key];
  if (pending && isExpired(pending, Date.now())) {
    await forget(tabId);
    return null;
  }
  return pending ?? null;
}

async function openChat({ destinationId, text, files, isCopied }) {
  const { newChatAddress } = findDestination(destinationId);
  const tab = await chrome.tabs.create({ url: newChatAddress });
  await chrome.storage.session.set({
    [keyFor(tab.id)]: {
      tabId: tab.id,
      destinationId,
      text,
      files,
      isCopied,
      createdAt: Date.now(),
    },
  });
  // The page may have finished loading before we saved the handoff.
  const { status } = await chrome.tabs.get(tab.id);
  if (status === 'complete') {
    fillTab(tab.id);
  }
}

async function runInTab(tabId, func, argument) {
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId },
    func,
    args: [argument],
  });
  return result;
}

async function fillTab(tabId) {
  if (busyTabs.has(tabId)) {
    changedTabs.add(tabId);
    return;
  }
  busyTabs.add(tabId);
  changedTabs.delete(tabId);
  try {
    const pending = await findPending(tabId);
    const { url } = await chrome.tabs.get(tabId);
    const destination = findDestination(pending?.destinationId);
    if (!destination || !isPageOf(destination, url)) {
      return;
    }
    if (isSignInPage(destination, url)) {
      // Keep the handoff. We come back here when the page changes after signing in.
      await notify(tabId, 'sign_in', pending);
      return;
    }

    const result = await runInTab(tabId, fillChat, {
      text: pending.text,
      selectors: destination.messageBoxSelectors,
      // Chrome can report the old address for a moment after the page has moved on.
      path: new URL(url).pathname,
      timeLimitMs: FILL_TIME_LIMIT_MS,
    });
    const { url: urlAfter } = await chrome.tabs.get(tabId);
    const isSignedOut =
      isPageOf(destination, urlAfter) && isSignInPage(destination, urlAfter);
    const isPageChanged = !result || result === 'page_changed';
    if (isPageChanged || (result !== 'filled' && isSignedOut)) {
      // The page moved on while we waited, for example to the sign-in page.
      return;
    }
    await forget(tabId);
    await notify(tabId, result === 'filled' ? 'filled' : 'failed', pending);
  } catch {
    // The page changed or closed while we worked. If the handoff is still waiting, the
    // next change of the tab tries again.
  } finally {
    busyTabs.delete(tabId);
    // This must stay inside `finally`: the early returns above skip anything after it.
    if (changedTabs.has(tabId)) {
      fillTab(tabId);
    }
  }
}

async function notify(tabId, result, pending) {
  const { os } = await chrome.runtime.getPlatformInfo();
  const message = describeResult(result, {
    name: findDestination(pending.destinationId).name,
    files: listFiles(pending.files),
    isCopied: pending.isCopied,
    pasteKeys: os === 'mac' ? 'Cmd + V' : 'Ctrl + V',
  });
  await runInTab(tabId, showNotice, message);
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || message.type !== 'continue-in-chat') {
    return false;
  }
  openChat(message).then(
    () => sendResponse({ isOpened: true }),
    () => sendResponse({ isOpened: false }),
  );
  // Tells Chrome that the answer comes later.
  return true;
});

chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (change.status === 'complete' || change.url) {
    fillTab(tabId);
  }
});

chrome.tabs.onRemoved.addListener(forget);
