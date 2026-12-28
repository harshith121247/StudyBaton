// Describes parts of a page that could not be read, so the reader can be fixed. The words
// are hidden: only the page's building blocks remain.

const MAX_EXAMPLES = 6;
const MAX_LENGTH = 4000;

// These say how the page is built and never hold a person's words.
const SAFE_ATTRIBUTES = ['class', 'role', 'type', 'dir', 'aria-hidden', 'hidden'];

/** Sizes that collect-chat.js adds to an empty answer. It holds no words from the chat. */
const OUR_NOTE = 'data-study-baton-note';

/**
 * @param {Element[]} elements
 * @returns {string} empty when there is nothing to report
 */
export function describeProblems(elements) {
  const descriptions = new Set(elements.map(describe));
  return [...descriptions].slice(0, MAX_EXAMPLES).join('\n\n');
}

function describe(element) {
  const copy = element.cloneNode(true);
  [copy, ...copy.querySelectorAll('*')].forEach(hideWords);
  return copy.outerHTML.replace(/<!--.*?-->/gs, '').slice(0, MAX_LENGTH);
}

function hideWords(element) {
  for (const { name, value } of [...element.attributes]) {
    if (name === OUR_NOTE) {
      continue;
    }
    const shown = SAFE_ATTRIBUTES.includes(name) ? value : mask(value);
    element.setAttribute(name, shown.slice(0, 40));
  }
  for (const node of element.childNodes) {
    if (node.nodeType === 3) {
      node.data = mask(node.data).slice(0, 30);
    }
  }
}

/** Keeps spaces and symbols, so 'Slide 3.png' becomes 'xxxxx 0.xxx'. */
function mask(text) {
  return text.replace(/\p{L}/gu, 'x').replace(/\p{N}/gu, '0');
}
