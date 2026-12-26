// Everything that is specific to Claude's website lives in this file.

const CLAUDE_HOST = 'claude.ai';

export const NEW_CHAT_ADDRESS = `https://${CLAUDE_HOST}/new`;

// Ways to find the message box, best one first.
export const MESSAGE_BOX_SELECTORS = [
  '[data-testid="chat-input"][contenteditable="true"]',
  '[data-cds="ChatComposerEditor"] [contenteditable="true"]',
  '.ProseMirror[contenteditable="true"]',
];

/**
 * @param {string | undefined} address
 * @returns {boolean}
 */
export function isClaudePage(address) {
  return (
    Boolean(address) && URL.canParse(address) && new URL(address).host === CLAUDE_HOST
  );
}

/**
 * True on the pages you see while signed out, where there is no message box.
 *
 * @param {string} address
 * @returns {boolean}
 */
export function isSignInPage(address) {
  return /^\/(login|signup|register|oauth|sso|magic-link|onboarding)\b/.test(
    new URL(address).pathname,
  );
}
