// Turns a piece of a web page into readable text (Markdown), keeping code, lists,
// tables and maths. Markdown is plain text that both people and AI models read well.

const ELEMENT = 1;
const TEXT = 3;

const SKIPPED = [
  'script',
  'style',
  'svg',
  'button:not([role="checkbox"])',
  'input:not([type="checkbox"])',
  '[hidden]',
  '[aria-hidden="true"]',
  '.sr-only',
  '[data-markdown-copy="exclude"]',
  '[role="tooltip"], [data-message-content-controls]',
  // The 'You said:' and 'ChatGPT said:' labels.
  '[data-message-attribution], [data-conversation-role]',
].join(',');

const CODE = 'pre, [data-code-block], [data-conversation-component$="-code"]';

const BLOCKS = [
  'address, article, blockquote, details, div, dl, figure, h1, h2, h3, h4, h5, h6, hr',
  'ol, p, pre, section, table, ul',
  CODE,
  '[data-math-display="true"], .katex-display',
].join(',');

/**
 * @param {Element} element
 * @param {{ keepLineBreaks?: boolean }} [options] keepLineBreaks is for text a person
 *   typed, where a new line in the page's text is a real new line.
 * @returns {string}
 */
export function htmlToMarkdown(element, { keepLineBreaks = false } = {}) {
  return renderBlocks(element, keepLineBreaks).join('\n\n').trim();
}

/** Renders everything inside an element as a list of paragraphs, tables, and so on. */
function renderBlocks(parent, keepLineBreaks) {
  const blocks = [];
  let line = '';

  const finishLine = () => {
    const text = tidyInline(line, keepLineBreaks);
    if (text !== '') {
      blocks.push(text);
    }
    line = '';
  };

  for (const node of parent.childNodes) {
    if (isBlock(node)) {
      finishLine();
      blocks.push(...renderBlock(node, keepLineBreaks).filter((text) => text !== ''));
    } else {
      line = joinInline(line, renderInline(node, keepLineBreaks), node);
    }
  }
  finishLine();
  return blocks;
}

function isBlock(node) {
  if (node.nodeType !== ELEMENT || node.matches(SKIPPED) || isCodeLabel(node)) {
    return false;
  }
  return node.matches(BLOCKS) || node.querySelector(BLOCKS) !== null;
}

/** Some pages show the language, such as 'cpp', in its own box just before the code. */
function isCodeLabel(element) {
  const code = element.nextElementSibling;
  return (
    code?.localName === 'pre' &&
    code.querySelector('[data-code-language]')?.getAttribute('data-code-language') ===
      element.textContent.trim()
  );
}

/** @returns {string[]} */
function renderBlock(element, keepLineBreaks) {
  // ChatGPT stores the original text of some blocks, such as diagrams.
  const originalText = element.getAttribute('data-markdown-copy-text');
  if (originalText) {
    return [originalText.trim()];
  }

  const math = renderMath(element);
  if (math !== null) {
    return [math];
  }

  const tag = element.localName;
  if (element.matches(CODE)) {
    return [renderCode(element)];
  }
  if (/^h[1-6]$/.test(tag)) {
    const text = tidyInline(renderChildren(element, false), false);
    return text === '' ? [] : [`${'#'.repeat(Number(tag[1]))} ${text}`];
  }
  if (tag === 'ul' || tag === 'ol') {
    return [renderList(element, keepLineBreaks)];
  }
  if (tag === 'table') {
    return [renderTable(element)];
  }
  if (tag === 'blockquote') {
    const text = renderBlocks(element, keepLineBreaks).join('\n\n');
    return [text.replace(/^/gm, '> ').replace(/^> $/gm, '>')];
  }
  if (tag === 'hr') {
    return ['---'];
  }
  return renderBlocks(element, keepLineBreaks);
}

function renderChildren(element, keepLineBreaks) {
  return [...element.childNodes].reduce(
    (line, child) => joinInline(line, renderInline(child, keepLineBreaks), child),
    '',
  );
}

/** ChatGPT can split one bold name into several bold pieces. Makes them one again. */
function joinInline(line, piece, node) {
  const isBold = (part) => ['strong', 'b'].includes(part?.localName);
  const isSplitName =
    isBold(node) &&
    isBold(node.previousSibling) &&
    line.endsWith('**') &&
    piece.startsWith('**');
  return isSplitName ? line.slice(0, -2) + piece.slice(2) : line + piece;
}

function renderInline(node, keepLineBreaks) {
  if (node.nodeType === TEXT) {
    return keepLineBreaks ? node.data : node.data.replace(/\s+/g, ' ');
  }
  if (node.nodeType !== ELEMENT || node.matches(SKIPPED) || isCodeLabel(node)) {
    return '';
  }

  const math = renderMath(node);
  if (math !== null) {
    return math;
  }

  // Newer ChatGPT pages mark inline code with an attribute instead of a <code> tag.
  if (node.getAttribute('data-markdown-copy') === 'inline-code') {
    return inlineCode(node.textContent);
  }

  const inside = () => renderChildren(node, keepLineBreaks);
  switch (node.localName) {
    case 'br':
      return '\n';
    case 'strong':
    case 'b':
      return wrap(inside(), '**');
    case 'em':
    case 'i':
      return wrap(inside(), '*');
    case 'del':
    case 's':
      return wrap(inside(), '~~');
    case 'code':
      return inlineCode(node.textContent);
    case 'a':
      return renderLink(node, inside());
    case 'img':
      return node.getAttribute('alt') ? `[Image: ${node.getAttribute('alt')}]` : '';
    case 'button':
    case 'input':
      return isTicked(node) ? '[x] ' : '[ ] ';
    default:
      return inside();
  }
}

/** Puts marks around text but keeps outer spaces outside: ' a ' → ' **a** '. */
function wrap(text, mark) {
  const content = text.trim();
  if (content === '') {
    return text;
  }
  const start = text.slice(0, text.indexOf(content));
  const end = text.slice(start.length + content.length);
  return `${start}${mark}${content}${mark}${end}`;
}

/** Code that contains a backtick needs two of them around it. */
function inlineCode(text) {
  return wrap(text, text.includes('`') ? '``' : '`');
}

function isTicked(checkbox) {
  return (
    checkbox.getAttribute('aria-checked') === 'true' || checkbox.hasAttribute('checked')
  );
}

function renderLink(link, text) {
  const address = link.getAttribute('href') ?? '';
  const label = text.trim();
  if (label === '' || !/^https?:/.test(address) || !URL.canParse(address)) {
    return text;
  }
  const url = new URL(address);
  // ChatGPT adds this tracking tag to every link.
  if (url.searchParams.get('utm_source') === 'chatgpt.com') {
    url.searchParams.delete('utm_source');
  }
  return `[${label}](${url.href})`;
}

/** @returns {string | null} the formula, or null if the element is not maths */
function renderMath(element) {
  const isMath = element.matches('[data-math-source], .katex, .katex-display');
  if (!isMath) {
    return null;
  }
  const source =
    element.getAttribute('data-math-source') ??
    element.querySelector('annotation[encoding="application/x-tex"]')?.textContent;
  if (!source) {
    return element.textContent;
  }
  const isOnOwnLine =
    element.getAttribute('data-math-display') === 'true' ||
    element.matches('.katex-display') ||
    element.querySelector('.katex-display') !== null;
  return isOnOwnLine ? `$$\n${source.trim()}\n$$` : `$${source.trim()}$`;
}

function renderCode(element) {
  const source =
    element.querySelector('[data-code-block-source], .cm-content') ??
    element.querySelector('code') ??
    element;
  const code = codeText(source).replace(/^\n+|\s+$/g, '');

  // The fence must be longer than any run of backticks inside the code.
  const longestRun = Math.max(2, ...(code.match(/`+/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(longestRun + 1);
  return `${fence}${codeLanguage(element)}\n${code}\n${fence}`;
}

function codeText(source) {
  const lines = [...source.querySelectorAll('.cm-line')];
  if (lines.length > 0) {
    return lines.map((codeLine) => codeLine.textContent).join('\n');
  }
  const copy = source.cloneNode(true);
  copy.querySelectorAll('br').forEach((lineBreak) => lineBreak.replaceWith('\n'));
  return copy.textContent;
}

function codeLanguage(element) {
  for (const name of ['data-language', 'data-code-language']) {
    const language =
      element.getAttribute(name) ??
      element.querySelector(`[${name}]`)?.getAttribute(name);
    if (language) {
      return language;
    }
  }
  const className = element.querySelector('code')?.getAttribute('class') ?? '';
  return className.match(/language-([\w+#-]+)/)?.[1] ?? languageFromHeader(element);
}

/** The older layout only shows the language as a small label above the code. */
function languageFromHeader(element) {
  const label = [...element.querySelectorAll('div, span')].find(
    (part) =>
      part.children.length === 0 &&
      part.textContent.trim() !== '' &&
      !part.closest('code, .cm-content, button'),
  );
  const name = label?.textContent.trim().toLowerCase() ?? '';
  return /^[\w+#-]{1,20}$/.test(name) ? name : '';
}

function renderList(list, keepLineBreaks) {
  const isNumbered = list.localName === 'ol';
  const start = Number.parseInt(list.getAttribute('start'), 10);
  const firstNumber = Number.isNaN(start) ? 1 : start;
  const items = [...list.children].filter((child) => child.localName === 'li');

  return items
    .map((item, index) => {
      const mark = isNumbered ? `${firstNumber + index}. ` : '- ';
      const text = renderBlocks(item, keepLineBreaks)
        .join('\n')
        .replace(/^(\[[ x]\])\s+/, '$1 '); // keep a tick box on the same line as its text
      // Lines after the first are indented so they stay part of this item.
      return mark + text.replace(/\n(?=[^\n])/g, `\n${' '.repeat(mark.length)}`);
    })
    .join('\n');
}

function renderTable(table) {
  const rows = [...table.querySelectorAll('tr')].map((row) =>
    [...row.children].map((cell) =>
      renderBlocks(cell, false).join(' ').replace(/\s+/g, ' ').replaceAll('|', '\\|'),
    ),
  );
  if (rows.length === 0) {
    return '';
  }
  const toLine = (cells) => `| ${cells.join(' | ')} |`;
  const [header, ...body] = rows;
  return [toLine(header), toLine(header.map(() => '---')), ...body.map(toLine)].join(
    '\n',
  );
}

function tidyInline(text, keepLineBreaks) {
  const tidy = text.replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n');
  return keepLineBreaks ? tidy.trim() : tidy.replace(/ {2,}/g, ' ').trim();
}
