// Everything that is specific to ChatGPT lives in this file. If ChatGPT changes
// its addresses or page layout, this is the only file that should need fixing.

import { ReadError } from '../core/errors.js';
import { htmlToMarkdown } from './html-to-markdown.js';
import { describeProblems } from './problem-report.js';

const CHATGPT_HOST = 'chatgpt.com';

// The part of the address just before a chat's id. Chats made while signed out use 'uc'.
const CHAT_PATHS = ['c', 'uc'];

/**
 * ChatGPT has several page layouts at the moment, and different people get different
 * ones. For each: how to find one block of the chat, what identifies that block, and
 * whether older messages are only fetched once you scroll up to them. Where questions can
 * hold pictures, also how to tell that a question has finished loading.
 */
export const LAYOUTS = [
  // Signed in, since autumn 2026: one block holds a question and its answer.
  {
    selector: '[data-turn-key]',
    idAttribute: 'data-turn-key',
    messagesPerBlock: 2,
    loadsWhileScrolling: true,
    questionSelector: '[data-transcript-key^="user-message-"]',
    answerSelector: '[data-turn-response="answer"]',
    answerPartSelector: '[data-dil-response]',
    labelSelector: '[data-conversation-role]',
    chatIdAttribute: 'data-response-annotation-conversation',
    answerIdAttribute: 'data-response-annotation-target',
    contentSelector: 'img, canvas, video, [data-user-message-bubble]',
    busySelector: [
      '[role="progressbar"], [aria-busy="true"]',
      '[class*="animate-spin"], [class*="animate-pulse"]',
      '[class*="shimmer"], [class*="skeleton"], [class*="spinner"]',
    ].join(','),
  },
  // Signed out, since autumn 2026: one block per message, all on the page at once.
  {
    selector: 'li[data-message-role]',
    idAttribute: 'id',
    loadsWhileScrolling: false,
  },
  // The older layout: one block per message.
  {
    selector: '[data-testid^="conversation-turn-"]',
    idAttribute: 'data-testid',
    loadsWhileScrolling: true,
  },
  {
    selector: '[data-message-author-role]',
    idAttribute: 'data-message-id',
    loadsWhileScrolling: true,
  },
];

const MESSAGE_SELECTOR = [
  '[data-transcript-key^="user-message-"]',
  '[data-turn-response="answer"]',
  '[data-message-role="user"], [data-message-role="assistant"]',
  '[data-message-author-role="user"], [data-message-author-role="assistant"]',
].join(',');

// Where the actual words are, inside a message.
const USER_TEXT_SELECTOR = '[data-user-message-bubble]';
const ASSISTANT_TEXT_SELECTOR = [
  '[data-markdown-text-style="assistant-message"]:not([data-markdown-text-tone="tertiary"])',
  '[data-assistant-markdown-root]',
  '.markdown',
].join(',');
const NOT_WORDS_SELECTOR = [
  'time, script, style, img',
  '.sr-only, [role="tooltip"]',
  '[data-conversation-role], [data-message-attribution]',
  '[data-markdown-copy="exclude"], [data-message-content-controls]',
].join(',');
const THINKING_SELECTOR = '[data-assistant-reasoning-summary]';

const FILE_NAME =
  /^[^\n/\\]{1,150}\.(pptx?|pdf|docx?|xlsx?|csv|txt|md|ipynb|py|js|java|c|cpp|zip|png|jpe?g|webp|heic)$/i;

/** What ChatGPT writes under a file's name. */
const FILE_LABEL = /^(pdf|presentation|document|spreadsheet|file)$/i;

/**
 * Works out what kind of page an address points to.
 *
 * - 'chat': a saved ChatGPT chat, such as https://chatgpt.com/c/abc123
 * - 'chatgpt': somewhere else on ChatGPT, such as its home page
 * - 'other': any other site
 *
 * @param {string | undefined} address
 * @returns {'chat' | 'chatgpt' | 'other'}
 */
export function getPageType(address) {
  // Chrome gives us no address for some pages, such as its own settings.
  if (!address || !URL.canParse(address)) {
    return 'other';
  }

  const url = new URL(address);
  if (url.hostname !== CHATGPT_HOST) {
    return 'other';
  }

  // '/g/my-gpt/c/abc123' becomes ['g', 'my-gpt', 'c', 'abc123'].
  // A chat's address ends with 'c' (or 'uc') followed by the chat's id.
  const parts = url.pathname.split('/').filter((part) => part !== '');
  const isChat = CHAT_PATHS.includes(parts.at(-2));

  return isChat ? 'chat' : 'chatgpt';
}

/**
 * Turns the copied page blocks into a Conversation.
 *
 * @param {{ title: string, blocks: string[], reachedStart: boolean, hasGap: boolean, gaps?: string[], mayBeOtherChat?: boolean }} capture
 * @param {(html: string) => Document} parseHtml
 * @returns {import('../core/conversation.js').Conversation}
 */
export function parseChat(capture, parseHtml) {
  if (capture.blocks.length === 0) {
    throw new ReadError('no_messages_found');
  }

  const messages = [];
  const attachments = new Set();
  let readable = 0;
  let notLoaded = 0;
  let unanswered = 0;
  let blockBefore = null;
  const unreadable = [];
  /** Parts of the page that go into the problem report. */
  const problems = [];

  for (const [index, block] of capture.blocks.entries()) {
    const page = parseHtml(block);
    const found = findMessages(page);

    // Two questions in a row, from different blocks, mean that an answer is missing.
    if (
      messages.at(-1)?.role === 'user' &&
      found[0] &&
      messageRole(found[0]) === 'user'
    ) {
      messages.push({ role: 'assistant', text: '[No answer was found here]' });
      unanswered += 1;
      problems.push(withoutQuestion(blockBefore));
    }
    blockBefore = page.body;

    if (found.length === 0) {
      unreadable.push(page.body);
    }
    for (const element of found) {
      const role = messageRole(element);
      const files = role === 'user' ? findFileNames(element) : [];
      files.forEach((name) => attachments.add(name));

      const text = messageText(element, role);
      const isLoading = element.matches('[data-still-loading]');
      if (isLoading) {
        notLoaded += 1;
      }

      if (text !== '' || files.length > 0) {
        const names = files.length > 0 ? `[Attached: ${files.join(', ')}]` : '';
        readable += 1;
        messages.push({
          role,
          text: [text, names].filter((part) => part !== '').join('\n'),
          ...(files.length > 0 && { files }),
        });
      } else if (element.querySelector('img, canvas, video')) {
        const count = element.querySelectorAll('img, canvas, video').length;
        readable += 1;
        messages.push({
          role,
          text: count === 1 ? '[1 image attached]' : `[${count} images attached]`,
        });
      } else if (isLoading) {
        readable += 1;
        messages.push({ role, text: '[Pictures or files that did not load]' });
      } else {
        unreadable.push(element);
        messages.push({ role, text: '[This message could not be read]' });
      }
    }

    // The answer may be there without the marks we know. After the last question there can
    // also be a notice, for example about the limit, and that is not an answer.
    const isLast = index === capture.blocks.length - 1;
    if (!isLast && found.length > 0 && messages.at(-1).role === 'user') {
      const text = textOutsideMessages(page);
      if (text !== '') {
        messages.push({ role: 'assistant', text });
      }
    }
  }

  if (readable === 0) {
    throw new ReadError('page_layout_changed');
  }

  return {
    source: 'chatgpt',
    title: cleanTitle(capture.title),
    messages: messages.map((message) =>
      message.role === 'assistant'
        ? { ...message, text: removeSourceLabels(message.text, attachments) }
        : message,
    ),
    attachments: [...attachments],
    warnings: listWarnings(capture, unreadable.length, notLoaded, unanswered),
    problemReport: describeProblems([
      ...(capture.gaps ?? []).map((gap) => parseHtml(gap).body.firstElementChild),
      ...unreadable,
      ...problems,
    ]),
  };
}

function findMessages(document) {
  return [...document.querySelectorAll(MESSAGE_SELECTOR)].filter(
    (element) => !element.parentElement?.closest(MESSAGE_SELECTOR),
  );
}

/** The rest of the block shows best where its answer might be. */
function withoutQuestion(block) {
  const copy = block.cloneNode(true);
  copy.querySelectorAll(MESSAGE_SELECTOR).forEach((message) => message.replaceChildren());
  return copy;
}

/** Reads whatever is in a block besides the messages we recognise. */
function textOutsideMessages(page) {
  const copy = page.body.cloneNode(true);
  copy
    .querySelectorAll(`${MESSAGE_SELECTOR}, ${THINKING_SELECTOR}`)
    .forEach((element) => element.remove());
  return htmlToMarkdown(copy);
}

/**
 * ChatGPT puts the name of a file below the parts it took from that file, such as
 * 'paper.pdf' or 'paper.pdf+2', and sometimes leaves a mark of its own in the text.
 */
function removeSourceLabels(text, fileNames) {
  const cleaned = text
    .split('\n')
    .filter((line) => !fileNames.has(line.trim().replace(/\s*\+\d+$/, '')))
    .join('\n')
    .replace(/[ \t]*:codex-annotation\b/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return cleaned || text;
}

function messageRole(element) {
  const isUser = element.matches(
    '[data-transcript-key^="user-message-"], [data-message-role="user"], [data-message-author-role="user"]',
  );
  return isUser ? 'user' : 'assistant';
}

function messageText(message, role) {
  message.querySelectorAll(THINKING_SELECTOR).forEach((element) => element.remove());

  if (role === 'user') {
    const options = { keepLineBreaks: true };
    const bubble = message.querySelector(USER_TEXT_SELECTOR);
    const bubbleText = bubble ? htmlToMarkdown(bubble, options) : '';
    return bubbleText || textOutsideBubble(message, options) || anyText(message);
  }

  // An answer can come in several parts.
  const parts = [...message.querySelectorAll(ASSISTANT_TEXT_SELECTOR)].filter(
    (part) => !part.parentElement?.closest(ASSISTANT_TEXT_SELECTOR),
  );
  const sources = parts.length > 0 ? parts : [message];
  return sources
    .map((source) => htmlToMarkdown(source))
    .filter((text) => text !== '')
    .join('\n\n');
}

/** Some messages keep their words outside the bubble. File names there are not words. */
function textOutsideBubble(message, options) {
  const copy = message.cloneNode(true);
  copy.querySelectorAll('time').forEach((element) => element.remove());
  for (const element of copy.querySelectorAll('*')) {
    const isLabel =
      element.children.length === 0 && FILE_NAME.test(element.textContent.trim());
    if (isLabel || element.matches('img')) {
      element.remove();
    }
  }
  return htmlToMarkdown(copy, options);
}

/** The last try: any words at all, even inside buttons, except labels and controls. */
function anyText(message) {
  const copy = message.cloneNode(true);
  copy.querySelectorAll(NOT_WORDS_SELECTOR).forEach((element) => element.remove());
  const text = copy.textContent.replace(/\s+/g, ' ').trim();
  if (FILE_NAME.test(text)) {
    return '';
  }
  // When you select part of the chat and ask about it, that part follows in “ ”.
  return text.replace(/(\S)\s*“([^“]+)”$/, '$1\n\n[Quoted: “$2”]');
}

/** Finds names of files the user attached, looking only outside the typed text. */
function findFileNames(message) {
  const names = new Set();

  try {
    const listed = JSON.parse(message.getAttribute('data-message-attachments') ?? '[]');
    listed.forEach((file) => file.name && names.add(file.name));
  } catch {
    // Not the format we expected. The search below may still find the names.
  }

  // A long name can be cut into pieces, and its last piece also looks like a file name.
  const pieces = new Set();
  for (const element of message.querySelectorAll('*')) {
    if (element.closest(USER_TEXT_SELECTOR) || pieces.has(element)) {
      continue;
    }
    const found = ['aria-label', 'title', 'alt']
      .map((name) => element.getAttribute(name)?.trim() ?? '')
      .concat(fileNameInText(element))
      .filter((text) => FILE_NAME.test(text));
    found.forEach((name) => names.add(name));
    if (found.includes(element.textContent.trim())) {
      element.querySelectorAll('*').forEach((piece) => pieces.add(piece));
    }

    const name = nameWithoutEnding(element);
    if (name !== '') {
      names.add(name);
    }
  }
  return [...names];
}

/** Reads a name from one element, or from pieces such as "Unit 5 File sys" + "tems.pptx". */
function fileNameInText(element) {
  const pieces = [...element.children];
  const isCutInPieces =
    pieces.length > 1 &&
    pieces.every((piece) => piece.children.length === 0) &&
    pieces
      .slice(0, -1)
      .map((piece) => piece.textContent.trim())
      .every((text) => text !== '' && !FILE_NAME.test(text) && !FILE_LABEL.test(text));
  return pieces.length === 0 || isCutInPieces ? element.textContent.trim() : '';
}

/** Finds a name shown without its ending, such as "Unit 6 Security" above "Presentation". */
function nameWithoutEnding(label) {
  const text = label.textContent.trim();
  const name = label.previousElementSibling?.textContent.trim() ?? '';
  const isUseful = name !== '' && name.length <= 150 && !FILE_NAME.test(name);
  return label.children.length === 0 && FILE_LABEL.test(text) && isUseful
    ? `${name} (${text})`
    : '';
}

function cleanTitle(title) {
  // 'ChatGPT' or 'ChatGPT: …' is the site's own title, not the name of this chat.
  if (/^ChatGPT\s*(:|$)/.test(title)) {
    return 'Untitled chat';
  }
  return (
    title.replace(/^ChatGPT\s*[-–|]\s*|\s*[-–|]\s*ChatGPT$/g, '').trim() ||
    'Untitled chat'
  );
}

function listWarnings(capture, unreadable, notLoaded, unanswered) {
  const warnings = [];
  if (capture.mayBeOtherChat) {
    warnings.push(
      'These messages may belong to another chat. If so, refresh the page and try again.',
    );
  }
  if (!capture.reachedStart) {
    warnings.push(
      'Reading stopped before the start of the chat, so older messages are missing.',
    );
  }
  if (capture.hasGap) {
    warnings.push('Some messages in the middle of the chat may be missing.');
  }
  if (unreadable > 0) {
    warnings.push(
      unreadable === 1
        ? '1 message could not be read.'
        : `${unreadable} messages could not be read.`,
    );
  }
  if (unanswered > 0) {
    warnings.push(
      `${unanswered === 1 ? '1 question has' : `${unanswered} questions have`} no answer. If you see one in ChatGPT, press Read the chat again.`,
    );
  }
  if (notLoaded > 0) {
    const who = notLoaded === 1 ? '1 message has' : `${notLoaded} messages have`;
    warnings.push(
      `${who} pictures that did not load. Scroll to it in ChatGPT, wait for them, then try again.`,
    );
  }
  return warnings;
}
