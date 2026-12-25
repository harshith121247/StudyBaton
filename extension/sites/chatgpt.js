// Everything that is specific to ChatGPT lives in this file. If ChatGPT changes
// its addresses or page layout, this is the only file that should need fixing.

const CHATGPT_HOST = 'chatgpt.com';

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
  // A chat always has 'c' followed by the chat's id at the end.
  const parts = url.pathname.split('/').filter((part) => part !== '');
  const isChat = parts.length >= 2 && parts.at(-2) === 'c';

  return isChat ? 'chat' : 'chatgpt';
}
