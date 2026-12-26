import { splitIntoBlocks } from './clean.js';

/** The last messages are always kept word for word. Six is about three exchanges. */
export const RECENT_MESSAGES = 6;

// Sizes are in characters. 30,000 characters are roughly 5,000 words of English.
const COMPACT_BUDGET = 30000;
const SMALLEST_ANSWER = 240;
const LONGEST_OLD_QUESTION = 1500;
const LONGEST_TOPIC_LIST = 300;

/**
 * Shortens the older part of a chat. Questions are kept, because they show what the
 * student was thinking. Long older answers give up space first.
 *
 * @param {import('./conversation.js').Message[]} messages
 * @returns {import('./conversation.js').Message[]} same order and same number of messages
 */
export function compactMessages(messages) {
  const older = messages.slice(0, -RECENT_MESSAGES);
  const recent = messages.slice(-RECENT_MESSAGES);

  const questionsDone = older.map((message) =>
    message.role === 'user'
      ? { ...message, text: shortenQuestion(message.text) }
      : message,
  );
  const answers = questionsDone.filter((message) => message.role === 'assistant');
  const fixedSize =
    totalLength(recent) +
    totalLength(questionsDone.filter(({ role }) => role === 'user'));
  const spaceForAnswers = Math.max(0, COMPACT_BUDGET - fixedSize);

  // In an extremely long chat the oldest answers have to go completely.
  const answersThatFit = Math.floor(spaceForAnswers / SMALLEST_ANSWER);
  const leftOut = new Set(answers.slice(0, Math.max(0, answers.length - answersThatFit)));
  const kept = answers.filter((answer) => !leftOut.has(answer));
  const limit = findLimit(
    kept.map((answer) => answer.text.length),
    spaceForAnswers,
  );

  const shorter = questionsDone.map((message) => {
    if (message.role === 'user') {
      return message;
    }
    const text = leftOut.has(message)
      ? '[older answer left out]'
      : shortenAnswer(message.text, limit);
    return { ...message, text };
  });
  return [...shorter, ...recent];
}

const totalLength = (messages) =>
  messages.reduce((total, message) => total + message.text.length, 0);

/**
 * Finds the longest an answer may be so that all of them fit. Short answers stay whole and
 * leave their unused space to the long ones.
 */
function findLimit(lengths, space) {
  let spaceLeft = space;
  const sorted = [...lengths].sort((a, b) => a - b);
  for (const [index, length] of sorted.entries()) {
    const fairShare = Math.floor(spaceLeft / (sorted.length - index));
    if (length > fairShare) {
      return Math.max(fairShare, SMALLEST_ANSWER);
    }
    spaceLeft -= length;
  }
  return Infinity;
}

function shortenQuestion(text) {
  if (text.length <= LONGEST_OLD_QUESTION) {
    return text;
  }
  return `${cutAtSentence(text, LONGEST_OLD_QUESTION)}\n[older message shortened]`;
}

/**
 * Keeps the start of an answer and lists the headings of what was cut, so the reader still
 * knows which topics were covered.
 */
function shortenAnswer(text, limit) {
  if (text.length <= limit) {
    return text;
  }

  const blocks = splitIntoBlocks(text);
  const kept = [];
  let used = 0;
  while (blocks.length > 0 && used + blocks[0].length <= limit) {
    used += blocks[0].length;
    kept.push(blocks.shift());
  }
  // A heading or a line like 'Example:' says nothing without the part that follows it.
  while (kept.length > 0 && (isHeading(kept.at(-1)) || kept.at(-1).endsWith(':'))) {
    blocks.unshift(kept.pop());
  }
  const isPlainText = blocks.length > 0 && !/^\s*([`~|$#]|[-*] |\d+\. )/.test(blocks[0]);
  if (kept.length === 0 && isPlainText) {
    kept.push(cutAtSentence(blocks.shift(), limit));
  }

  const topics = blocks.filter(isHeading).map((heading) =>
    heading
      .split('\n')[0]
      .replace(/^#+\s*|\*\*/g, '')
      .trim(),
  );
  return [...kept, `[older answer shortened]${describeTopics(topics)}`].join('\n\n');
}

const isHeading = (block) => /^#{1,6}\s/.test(block);

function describeTopics(topics) {
  const fitting = [];
  let length = 0;
  for (const topic of topics) {
    length += topic.length;
    if (length > LONGEST_TOPIC_LIST) {
      break;
    }
    fitting.push(topic);
  }
  return fitting.length === 0 ? '' : ` It also covered: ${fitting.join('; ')}`;
}

function cutAtSentence(text, limit) {
  const start = text.slice(0, limit);
  const sentenceEnd = Math.max(
    ...['. ', '! ', '? ', '.\n', '\n'].map((end) => start.lastIndexOf(end)),
  );
  if (sentenceEnd > limit / 2) {
    return start.slice(0, sentenceEnd + 1).trimEnd();
  }
  const wordEnd = start.lastIndexOf(' ');
  return `${start.slice(0, wordEnd > 0 ? wordEnd : limit).trimEnd()}…`;
}
