const CODE_FENCE = /^\s*(`{3,}|~{3,})/;

/**
 * Splits text into paragraphs, lists, tables and code blocks. A code block or a formula
 * stays in one piece even when it has empty lines inside.
 *
 * @param {string} text
 * @returns {string[]}
 */
export function splitIntoBlocks(text) {
  const blocks = [];
  let lines = [];
  let fence = null;
  let isInFormula = false;

  const finishBlock = () => {
    if (lines.length > 0) {
      blocks.push(lines.join('\n'));
    }
    lines = [];
  };

  for (const line of text.split('\n')) {
    const mark = line.match(CODE_FENCE)?.[1];
    if (fence === null && mark) {
      fence = mark;
    } else if (fence !== null && mark?.startsWith(fence)) {
      fence = null;
    } else if (fence === null && line.trim() === '$$') {
      isInFormula = !isInFormula;
    }

    if (line.trim() === '' && fence === null && !isInFormula) {
      finishBlock();
    } else {
      lines.push(fence === null ? line.trimEnd() : line);
    }
  }
  finishBlock();
  return blocks;
}

/**
 * Removes extra empty lines and spaces, without touching code.
 *
 * @param {string} text
 * @returns {string}
 */
export function cleanText(text) {
  return splitIntoBlocks(text).join('\n\n');
}
