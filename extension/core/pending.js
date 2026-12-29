// A handoff that is waiting to be put into its new chat.

const LIFETIME_MS = 15 * 60 * 1000;

/**
 * @typedef {{
 *   tabId: number,
 *   destinationId: string,
 *   text: string,
 *   files: string[],
 *   isCopied: boolean,
 *   createdAt: number
 * }} Pending
 */

/**
 * Old handoffs are thrown away, so one never appears in a chat long after you asked.
 *
 * @param {Pending} pending
 * @param {number} now
 * @returns {boolean}
 */
export function isExpired(pending, now) {
  return now - pending.createdAt > LIFETIME_MS;
}

/**
 * The words shown on the page of the new chat.
 *
 * @param {'filled' | 'sign_in' | 'failed'} result
 * @param {{ name: string, files: string, isCopied: boolean, pasteKeys: string }} details
 * @returns {{ title: string, help: string }}
 */
export function describeResult(result, { name, files, isCopied, pasteKeys }) {
  const attach = files === '' ? '' : ` Attach any files you still need: ${files}.`;
  if (result === 'filled') {
    return {
      title: 'Your study chat is ready',
      help: `Check it, then press Send yourself.${attach}`,
    };
  }
  if (result === 'sign_in') {
    return {
      title: `Sign in to ${name} first`,
      help: 'StudyBaton will then fill in your study chat.',
    };
  }
  return {
    title: "Couldn't fill in the message box",
    help: isCopied
      ? `Your study chat is copied. Click the message box and press ${pasteKeys}.${attach}`
      : 'Go back to ChatGPT, open StudyBaton and click Copy.',
  };
}
