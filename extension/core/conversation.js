// The one shape every chat is turned into. Code after this point does not need
// to know which site a chat came from.

/**
 * @typedef {{ role: 'user' | 'assistant', text: string }} Message
 * @typedef {{
 *   source: 'chatgpt',
 *   title: string,
 *   messages: Message[],
 *   attachments: string[],
 *   warnings: string[],
 *   problemReport: string
 * }} Conversation
 */

/**
 * @param {Conversation} conversation
 * @returns {{ total: number, user: number, assistant: number }}
 */
export function countMessages(conversation) {
  const user = conversation.messages.filter((message) => message.role === 'user').length;
  const total = conversation.messages.length;
  return { total, user, assistant: total - user };
}

/**
 * Shortens a message to one line for a list.
 *
 * @param {string} text
 * @param {number} maxLength
 * @returns {string}
 */
export function previewText(text, maxLength) {
  const oneLine = text.replace(/\s+/g, ' ').trim();
  // Spreading splits by whole characters, so an emoji is never cut in half.
  const characters = [...oneLine];
  if (characters.length <= maxLength) {
    return oneLine;
  }
  return `${characters
    .slice(0, maxLength - 1)
    .join('')
    .trimEnd()}…`;
}

const FILES_SHOWN = 3;

/**
 * @param {string[]} files
 * @returns {string}
 */
export function summariseFiles(files) {
  const shown = files.slice(0, FILES_SHOWN).join(', ');
  const hidden = files.length - FILES_SHOWN;
  const count = files.length === 1 ? '1 file' : `${files.length} files`;
  return `${count}: ${shown}${hidden > 0 ? ` and ${hidden} more` : ''}`;
}
