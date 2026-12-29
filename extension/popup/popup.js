import { countMessages, previewText, listFiles } from '../core/conversation.js';
import { buildHandoff, countWords, recentFiles } from '../core/handoff.js';
import { collectChat } from '../page/collect-chat.js';
import { getPageType, LAYOUTS, parseChat } from '../sites/chatgpt.js';
import { DESTINATIONS, findDestination } from '../sites/destinations.js';

const PREVIEW_LENGTH = 140;

const READ_OPTIONS = {
  layouts: LAYOUTS,
  renderWaitMs: 50,
  drawLimitMs: 1500,
  settleMs: 120,
  carefulSettleMs: 400,
  pictureLimitMs: 6000,
  olderMessagesWaitMs: 5000,
  timeLimitMs: 300000,
};

const STATUS = {
  reading: {
    title: 'Reading your chat…',
    help: 'The page will scroll by itself. Long chats can take a minute or more. If this window closes, click the icon again to see the result.',
  },
  readingAgain: {
    title: 'Reading once more…',
    help: 'Some messages were missed the first time.',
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

let isReading = false;

const find = (id) => document.getElementById(id);

function showStatus({ title, help }) {
  find('status-title').textContent = title;
  find('status-help').textContent = help;
}

async function readChat(tabId, readAgain) {
  let result = await runInPage(tabId, readAgain);
  // The page can change while we read, for example when this window is closed and opened
  // again. If that made us miss messages, a fresh start usually finds them.
  if (result.hasGap && result.reachedStart) {
    showStatus(STATUS.readingAgain);
    const second = await runInPage(tabId, true);
    const isBetter = !second.hasGap || second.blocks.length > result.blocks.length;
    result = second.reachedStart && isBetter ? second : result;
  }

  const parser = new DOMParser();
  return parseChat(result, (html) => parser.parseFromString(html, 'text/html'));
}

async function runInPage(tabId, readAgain) {
  // Chrome runs collectChat inside the ChatGPT page and hands back what it returns.
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId },
    func: collectChat,
    args: [{ ...READ_OPTIONS, readAgain }],
  });
  if (!result) {
    throw new Error('The page returned nothing');
  }
  return result;
}

function showConversation(conversation) {
  const count = countMessages(conversation);
  showStatus({
    title: count.total === 1 ? '1 message found' : `${count.total} messages found`,
    help: `${conversation.title} · ${count.user} from you, ${count.assistant} from ChatGPT`,
  });

  // textContent shows chat text as plain text, so nothing inside a chat can run here.
  find('warnings').replaceChildren(
    ...conversation.warnings.map((warning) => createElement('li', warning)),
  );
  find('warnings').hidden = conversation.warnings.length === 0;

  find('report').hidden = conversation.problemReport === '';
  find('report-text').textContent = conversation.problemReport;
  find('copy-report').onclick = async () => {
    await navigator.clipboard.writeText(conversation.problemReport);
    find('copy-report').textContent = 'Copied';
  };

  find('messages').replaceChildren(
    ...conversation.messages.map((message) => {
      const item = document.createElement('li');
      item.append(
        createElement('strong', message.role === 'user' ? 'You' : 'ChatGPT'),
        createElement('span', previewText(message.text, PREVIEW_LENGTH)),
      );
      return item;
    }),
  );
  showHandoff(conversation);
}

function createElement(name, text) {
  const element = document.createElement(name);
  element.textContent = text;
  return element;
}

/** Shows the text for the new chat and keeps it up to date with the goal and the chosen size. */
function showHandoff(conversation) {
  const form = find('handoff');
  const build = (mode) => buildHandoff(conversation, { mode, goal: find('goal').value });
  const buildChosen = () => build(form.elements.mode.value);

  const chosenDestination = () => findDestination(form.elements.destination.value);

  const refresh = () => {
    const { name } = chosenDestination();
    find('continue').textContent = `Continue in ${name}`;
    find('preview-title').textContent = `See what ${name} will get`;
    find('files').textContent = describeFiles(conversation, name);
    find('preview').textContent = buildChosen();
    find('next-step').textContent = '';
  };
  form.oninput = refresh;
  refresh();

  const compactWords = countWords(build('compact'));
  const fullWords = countWords(build('full'));
  find('compact-size').textContent = describeSize(compactWords);
  find('full-size').textContent = describeSize(fullWords);
  // A short chat is the same in both sizes, so there is nothing to choose.
  find('sizes').hidden = compactWords >= fullWords;

  find('files').hidden = conversation.attachments.length === 0;

  form.onsubmit = (event) => {
    event.preventDefault();
    rememberDestination(chosenDestination());
    continueInChat(chosenDestination(), buildChosen(), recentFiles(conversation));
  };
  find('copy').onclick = async () => {
    find('next-step').textContent = (await copyText(buildChosen()))
      ? `Copied. Open a new chat in ${chosenDestination().name}, paste it and send.`
      : "Couldn't copy. Use Download instead.";
  };
  find('download').onclick = () => {
    downloadText(buildChosen(), `StudyBaton ${conversation.title}`);
    find('next-step').textContent =
      `Downloaded. Attach the file to a new chat in ${chosenDestination().name}.`;
  };
  form.hidden = false;
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Hands over to background.js, because this popup closes when the new tab opens. */
async function continueInChat({ id, name }, text, files) {
  find('continue').disabled = true;
  find('next-step').textContent = `Opening ${name}…`;
  // Copy as well, so you can still paste if the message box cannot be filled in.
  const isCopied = await copyText(text);
  const message = {
    type: 'continue-in-chat',
    destinationId: id,
    text,
    files,
    isCopied,
  };
  const answer = await chrome.runtime.sendMessage(message).catch(() => null);

  find('continue').disabled = false;
  if (answer?.isOpened) {
    find('next-step').textContent = `${name} is open in a new tab.`;
  } else {
    find('next-step').textContent = isCopied
      ? `Couldn't open ${name}. The text is copied, so open a new chat there and paste it.`
      : `Couldn't open ${name}. Use Download instead.`;
  }
}

function describeSize(words) {
  const rounded = words < 1000 ? words : Math.round(words / 100) * 100;
  return `about ${rounded.toLocaleString('en')} words`;
}

function describeFiles(conversation, name) {
  const recent = recentFiles(conversation);
  const note = `${name} gets the names of your files, not the files.`;
  return recent.length === 0
    ? `${note} Attach any that you still need.`
    : `${note} Attach these again, from your latest messages: ${listFiles(recent)}`;
}

function downloadText(text, name) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }));
  // Keep letters and numbers of any language, and drop signs that file names cannot have.
  const safeName = name.replace(/[^\p{L}\p{M}\p{N} _-]+/gu, ' ').replace(/\s+/g, ' ');
  link.download = `${safeName.slice(0, 80).trim()}.md`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

async function readAndShow(tabId, readAgain) {
  find('handoff').hidden = true;
  find('warnings').hidden = true;
  find('report').hidden = true;
  showStatus(STATUS.reading);
  isReading = true;
  try {
    showConversation(await readChat(tabId, readAgain));
  } catch (error) {
    showStatus(STATUS[error.code] ?? STATUS.unknown_error);
  } finally {
    isReading = false;
    find('progress').hidden = true;
  }
}

// The page tells us how far it is. This line is outside the status area, so that screen
// readers do not read out every new number.
chrome.runtime.onMessage.addListener((message) => {
  if (message.type === 'reading-progress' && isReading) {
    find('progress').textContent = `${message.count} messages so far`;
    find('progress').hidden = false;
  }
});

/** Adds one choice for each place the chat can go, with your last choice selected. */
async function showDestinations() {
  const { destinationId } = await chrome.storage.local.get('destinationId');
  const chosen = findDestination(destinationId) ?? DESTINATIONS[0];
  find('destinations').append(
    ...DESTINATIONS.map(({ id, name }) => {
      const input = document.createElement('input');
      Object.assign(input, { type: 'radio', name: 'destination', value: id });
      input.defaultChecked = id === chosen.id;
      const label = document.createElement('label');
      label.append(input, createElement('span', name));
      return label;
    }),
  );
}

/** Only the name of the site is remembered, never anything from a chat. */
function rememberDestination({ id }) {
  chrome.storage.local.set({ destinationId: id });
}

async function start() {
  // tabs.query always returns a list, so [tab] takes the first item out of it.
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const pageType = getPageType(tab?.url);
  if (pageType !== 'chat') {
    showStatus(STATUS[pageType]);
    return;
  }

  await showDestinations();
  find('read-again').onclick = () => readAndShow(tab.id, true);
  await readAndShow(tab.id, false);
}

start();
