import { getPageType } from '../sites/chatgpt.js';

// What the popup says for each page type.
const MESSAGES = {
  chat: {
    title: 'This is a ChatGPT chat',
    help: 'Reading the messages comes in the next phase.',
  },
  chatgpt: {
    title: 'No chat open yet',
    help: 'You are on ChatGPT. Open the chat you want to continue.',
  },
  other: {
    title: 'This is not a ChatGPT chat',
    help: 'Open your chat on chatgpt.com, then click this icon again.',
  },
};

async function showPageStatus() {
  // tabs.query always returns a list, so [tab] takes the first item out of it.
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const pageType = getPageType(tab?.url);

  document.body.dataset.page = pageType;
  document.querySelector('#status-title').textContent = MESSAGES[pageType].title;
  document.querySelector('#status-help').textContent = MESSAGES[pageType].help;
}

showPageStatus();
