import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { LAYOUTS } from '../../extension/sites/chatgpt.js';

/** Stands in for the browser's own HTML reader. */
export function parseHtml(html) {
  return new JSDOM(html).window.document;
}

/** Loads a sample page as if collectChat had copied it from ChatGPT. */
export function captureFixture(name) {
  const file = new URL(`../../fixtures/${name}`, import.meta.url);
  const document = parseHtml(readFileSync(file, 'utf8'));
  const { selector } = LAYOUTS.find((layout) => document.querySelector(layout.selector));
  return {
    title: document.title,
    blocks: [...document.querySelectorAll(selector)].map((block) => block.outerHTML),
    reachedStart: true,
    hasGap: false,
  };
}
