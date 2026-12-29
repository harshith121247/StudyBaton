// Everything that is specific to Gemini's website lives in this file.

const HOST = 'gemini.google.com';

/** @type {import('./destinations.js').Destination} */
export const gemini = {
  id: 'gemini',
  name: 'Gemini',
  newChatAddress: `https://${HOST}/app`,
  // Ways to find the message box, best one first. The page also has a hidden editable box
  // of its own for pasting (.ql-clipboard), so "any editable box" is not good enough.
  messageBoxSelectors: [
    'rich-textarea .ql-editor[contenteditable="true"]',
    '.ql-editor[contenteditable="true"]',
  ],
  host: HOST,
  // Signing in happens on accounts.google.com, which StudyBaton cannot see. It waits until
  // the tab comes back to Gemini.
  signInPath: null,
};
