import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { JSDOM } from 'jsdom';
import { collectChat } from '../../extension/page/collect-chat.js';

const TURN_HEIGHT = 500;
const VIEW_HEIGHT = 800;
const OPTIONS = {
  layouts: [{ selector: '[data-turn-key]', idAttribute: 'data-turn-key' }],
  renderWaitMs: 1,
  olderMessagesWaitMs: 120,
  timeLimitMs: 5000,
};
const GLOBALS = ['document', 'window', 'getComputedStyle'];

afterEach(() => GLOBALS.forEach((name) => delete globalThis[name]));

/**
 * Imitates a long ChatGPT page: only turns near the view are on the page, and turns
 * before `loadedFrom` arrive a moment after you reach the top.
 */
function openLongChat({ turns, loadedFrom = 0, fromBottom = false }) {
  const { window } = new JSDOM('<title>Long chat</title><div id="scroller"></div>');
  const { document } = window;
  Object.assign(globalThis, {
    document,
    window,
    getComputedStyle: (element) =>
      element.id === 'scroller'
        ? { overflowY: 'auto', flexDirection: fromBottom ? 'column-reverse' : 'column' }
        : { overflowY: 'visible', flexDirection: 'row' },
  });

  const scroller = document.getElementById('scroller');
  let first = loadedFrom;
  let offset = 0; // distance scrolled from the oldest loaded turn
  const height = () => (turns - first) * TURN_HEIGHT;
  const maxOffset = () => height() - VIEW_HEIGHT;

  function draw() {
    scroller.replaceChildren();
    // Added newest first, to prove the order comes from position and not from the HTML.
    for (let turn = turns - 1; turn >= first; turn -= 1) {
      const top = (turn - first) * TURN_HEIGHT - offset;
      if (top < VIEW_HEIGHT && top + TURN_HEIGHT > 0) {
        const block = document.createElement('div');
        block.setAttribute('data-turn-key', `t${turn}`);
        block.textContent = `turn ${turn}`;
        block.getBoundingClientRect = () => ({ top });
        scroller.append(block);
      }
    }
  }

  Object.defineProperties(scroller, {
    clientHeight: { value: VIEW_HEIGHT },
    scrollHeight: { get: height },
    scrollTop: { get: () => (fromBottom ? offset - maxOffset() : offset) },
  });
  scroller.scrollTo = ({ top }) => {
    const wanted = fromBottom ? top + maxOffset() : top;
    offset = Math.min(Math.max(wanted, 0), maxOffset());
    draw();
    if (offset === 0 && first > 0) {
      setTimeout(() => {
        const added = Math.min(first, 4);
        first -= added;
        offset += added * TURN_HEIGHT;
        draw();
      }, 60);
    }
  };

  offset = maxOffset();
  draw();
  return scroller;
}

const idsOf = (capture) => capture.blocks.map((html) => html.match(/"(t\d+)"/)[1]);
const allTurns = (count) => Array.from({ length: count }, (_, index) => `t${index}`);

for (const fromBottom of [false, true]) {
  const direction = fromBottom ? 'from the bottom' : 'from the top';

  test(`collects a long chat that scrolls ${direction}`, async () => {
    const scroller = openLongChat({ turns: 30, loadedFrom: 18, fromBottom });
    const distanceFromEnd = scroller.scrollHeight - scroller.scrollTop;
    const topBefore = scroller.scrollTop;

    const capture = await collectChat(OPTIONS);

    assert.deepEqual(idsOf(capture), allTurns(30));
    assert.equal(capture.reachedStart, true);
    assert.equal(capture.hasGap, false);
    // The page is back where the user left it.
    if (fromBottom) {
      assert.equal(scroller.scrollTop, topBefore);
    } else {
      assert.equal(scroller.scrollHeight - scroller.scrollTop, distanceFromEnd);
    }
  });
}

test('stops when the user takes over, and reports that it is incomplete', async () => {
  openLongChat({ turns: 200 });
  const { window } = globalThis;
  setTimeout(() => window.dispatchEvent(new window.Event('wheel')), 30);
  const capture = await collectChat(OPTIONS);
  assert.equal(capture.reachedStart, false);
  assert.ok(capture.blocks.length < 200);
});

test('returns no blocks on a page without messages', async () => {
  const { window } = new JSDOM('<title>Empty</title>');
  globalThis.document = window.document;
  const capture = await collectChat(OPTIONS);
  assert.deepEqual(capture.blocks, []);
});
