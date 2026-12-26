import { countMessages, previewText, summariseFiles } from '../core/conversation.js';
import { collectChat } from '../page/collect-chat.js';
import { getPageType, LAYOUTS, parseChat } from '../sites/chatgpt.js';

const PREVIEW_LENGTH = 140;

const READ_OPTIONS = {
  layouts: LAYOUTS,
  renderWaitMs: 50,
  drawLimitMs: 1500,
  settleMs: 400,
  pictureLimitMs: 6000,
  olderMessagesWaitMs: 5000,
  timeLimitMs: 300000,
};

const STATUS = {
  reading: {
    title: 'Reading your chat…',
    help: 'The page will scroll by itself. Long chats can take a few minutes. Keep this window open.',
  },
  chatgpt: {
    title: 'No chat open yet',
    help: 'You are on ChatGPT. Open the chat you want to continue.',
  },
  other: {
    title: 'This is not a ChatGPT chat',
    help: 'Open your chat on chatgpt.com, then click this icon again.',
  },
  no_messages_found: {
    title: 'No messages found',
    help: 'Wait until the chat has loaded, then click this icon again.',
  },
  page_layout_changed: {
    title: "Couldn't read this chat",
    help: 'ChatGPT may have changed its page. StudyBaton needs an update.',
  },
  unknown_error: {
    title: "Couldn't read this chat",
    help: 'Refresh the ChatGPT page, then click this icon again.',
  },
};

const find = (id) => document.getElementById(id);

function showStatus({ title, help }) {
  find('status-title').textContent = title;
  find('status-help').textContent = help;
}

async function readChat(tabId) {
  // Chrome runs collectChat inside the ChatGPT page and hands back what it returns.
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId },
    func: collectChat,
    args: [READ_OPTIONS],
  });
  if (!result) {
    throw new Error('The page returned nothing');
  }

  const parser = new DOMParser();
  return parseChat(result, (html) => parser.parseFromString(html, 'text/html'));
}

function showConversation(conversation) {
  const count = countMessages(conversation);
  showStatus({
    title: count.total === 1 ? '1 message found' : `${count.total} messages found`,
    help: `${conversation.title} · ${count.user} from you, ${count.assistant} from ChatGPT`,
  });

  // textContent shows chat text as plain text, so nothing inside a chat can run here.
  for (const warning of conversation.warnings) {
    const item = document.createElement('li');
    item.textContent = warning;
    find('warnings').append(item);
  }
  find('warnings').hidden = conversation.warnings.length === 0;

  find('report').hidden = conversation.problemReport === '';
  find('report-text').textContent = conversation.problemReport;
  find('copy-report').addEventListener('click', async () => {
    await navigator.clipboard.writeText(conversation.problemReport);
    find('copy-report').textContent = 'Copied';
  });

  find('files').textContent = summariseFiles(conversation.attachments);
  find('files').hidden = conversation.attachments.length === 0;

  for (const message of conversation.messages) {
    const speaker = document.createElement('strong');
    speaker.textContent = message.role === 'user' ? 'You' : 'ChatGPT';
    const text = document.createElement('span');
    text.textContent = previewText(message.text, PREVIEW_LENGTH);

    const item = document.createElement('li');
    item.append(speaker, text);
    find('messages').append(item);
  }
  find('messages').hidden = false;
}

async function start() {
  // tabs.query always returns a list, so [tab] takes the first item out of it.
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const pageType = getPageType(tab?.url);
  if (pageType !== 'chat') {
    showStatus(STATUS[pageType]);
    return;
  }

  showStatus(STATUS.reading);
  try {
    showConversation(await readChat(tab.id));
  } catch (error) {
    showStatus(STATUS[error.code] ?? STATUS.unknown_error);
  }
}

start();
