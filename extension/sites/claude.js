// Everything that is specific to Claude's website lives in this file.

const HOST = 'claude.ai';

/** @type {import('./destinations.js').Destination} */
export const claude = {
  id: 'claude',
  name: 'Claude',
  newChatAddress: `https://${HOST}/new`,
  // Ways to find the message box, best one first.
  messageBoxSelectors: [
    '[data-testid="chat-input"][contenteditable="true"]',
    '[data-cds="ChatComposerEditor"] [contenteditable="true"]',
    '.ProseMirror[contenteditable="true"]',
  ],
  host: HOST,
  signInPath: /^\/(login|signup|register|oauth|sso|magic-link|onboarding)\b/,
};
