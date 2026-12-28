import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { JSDOM } from 'jsdom';
import { collectChat } from '../../extension/page/collect-chat.js';

const TURN_HEIGHT = 500;
const VIEW_HEIGHT = 800;
const OPTIONS = {
  layouts: [
    {
      selector: '[data-turn-key]',
      idAttribute: 'data-turn-key',
      loadsWhileScrolling: true,
    },
  ],
  renderWaitMs: 1,
  drawLimitMs: 1000,
  olderMessagesWaitMs: 120,
  timeLimitMs: 5000,
};
const GLOBALS = ['document', 'window', 'getComputedStyle'];

afterEach(() => GLOBALS.forEach((name) => delete globalThis[name]));

/**
 * Imitates a long ChatGPT page: only turns near the view are on the page, and turns
 * before `loadedFrom` arrive a moment after you reach the top.
 */
function openLongChat({
  turns,
  turnHeight = TURN_HEIGHT,
  loadedFrom = 0,
  fromBottom = false,
  stuckAt = 0,
  startAt = Infinity,
  drawDelayMs = 0,
  nearby = 0, // how far outside the view turns are still drawn
  snapsBack = false,
  keepsNewest = false, // the newest turn is always on the page
  noticeAbove = 0, // height of the area above the first turn, with a notice in it
  change = () => {},
}) {
  const { window } = new JSDOM('<title>Long chat</title><div id="scroller"></div>', {
    url: 'https://chat.example/c/long',
  });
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
  const height = () => noticeAbove + (turns - first) * turnHeight;
  const maxOffset = () => height() - VIEW_HEIGHT;

  function draw() {
    scroller.replaceChildren();
    if (noticeAbove > 0) {
      const notice = document.createElement('p');
      notice.textContent = 'What are you working on?';
      const top = -offset;
      notice.getBoundingClientRect = () => ({ top, bottom: top + noticeAbove, width: 9 });
      scroller.append(notice);
    }
    // Added newest first, to prove the order comes from position and not from the HTML.
    for (let turn = turns - 1; turn >= first; turn -= 1) {
      const top = noticeAbove + (turn - first) * turnHeight - offset;
      const isPinned = keepsNewest && turn === turns - 1;
      if (isPinned || (top < VIEW_HEIGHT + nearby && top + turnHeight > -nearby)) {
        const block = document.createElement('div');
        block.setAttribute('data-turn-key', `t${turn}`);
        block.textContent = `turn ${turn}`;
        const drawnAt = offset;
        block.getBoundingClientRect = () => {
          const topNow = top + drawnAt - offset;
          return { top: topNow, bottom: topNow + turnHeight };
        };
        change(block, turn);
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
    offset = snapsBack ? maxOffset() : Math.min(Math.max(wanted, stuckAt), maxOffset());
    if (drawDelayMs === 0) {
      draw();
    } else {
      setTimeout(draw, drawDelayMs);
    }
    if (offset === 0 && first > 0) {
      setTimeout(() => {
        const added = Math.min(first, 4);
        first -= added;
        offset += added * turnHeight;
        draw();
      }, 60);
    }
  };

  offset = Math.min(startAt, maxOffset());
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
  Object.assign(globalThis, { document: window.document, window });
  const capture = await collectChat({ ...OPTIONS, drawLimitMs: 20 });
  assert.deepEqual(capture.blocks, []);
});

test('never claims to be complete when scrolling gets stuck half way', async () => {
  openLongChat({ turns: 30, stuckAt: 4000 });
  const capture = await collectChat(OPTIONS);
  assert.equal(capture.reachedStart, false);
});

test('reports a gap when a message has no id to follow', async () => {
  openLongChat({
    turns: 6,
    change: (block, turn) => turn === 2 && block.setAttribute('data-turn-key', ''),
  });
  const capture = await collectChat(OPTIONS);
  assert.equal(capture.hasGap, true);
});

test('opening the popup again joins the reading that is already running', async () => {
  const scroller = openLongChat({ turns: 40 });
  const topBefore = scroller.scrollTop;
  const first = collectChat(OPTIONS);
  await new Promise((resolve) => setTimeout(resolve, 20));
  const second = await collectChat(OPTIONS);

  assert.deepEqual(idsOf(second), allTurns(40));
  assert.equal(await first, second);
  assert.equal(scroller.scrollTop, topBefore);
});

test('remembers a finished reading until the chat changes', async () => {
  const scroller = openLongChat({ turns: 20 });
  const first = await collectChat(OPTIONS);
  let scrolls = 0;
  const realScrollTo = scroller.scrollTo;
  scroller.scrollTo = (position) => {
    scrolls += 1;
    realScrollTo(position);
  };
  assert.equal(await collectChat(OPTIONS), first);
  assert.equal(scrolls, 0);

  // A new message means the old reading is out of date.
  scroller.firstElementChild.setAttribute('data-turn-key', 'new');
  assert.notEqual(await collectChat(OPTIONS), first);
  assert.ok(scrolls > 0);
});

test('reads again when asked to, or when the first reading was cut short', async () => {
  openLongChat({ turns: 40 });
  const cutShort = collectChat(OPTIONS);
  const { window } = globalThis;
  setTimeout(() => window.dispatchEvent(new window.Event('wheel')), 30);
  assert.equal((await cutShort).reachedStart, false);

  const complete = await collectChat(OPTIONS);
  assert.deepEqual(idsOf(complete), allTurns(40));
  const again = await collectChat({ ...OPTIONS, readAgain: true });
  assert.notEqual(again, complete);
  assert.deepEqual(idsOf(again), allTurns(40));
});

test('keeps the newest messages when you start in the middle of a slow page', async () => {
  openLongChat({ turns: 12, startAt: 4700, drawDelayMs: 15 });
  const capture = await collectChat({ ...OPTIONS, renderWaitMs: 10 });
  assert.deepEqual(idsOf(capture), allTurns(12));
  assert.equal(capture.hasGap, false);
});

test('reports missing messages when the page only shows blank space for them', async () => {
  openLongChat({
    turns: 12,
    change: (block, turn) => turn < 6 && queueMicrotask(() => block.remove()),
  });
  const capture = await collectChat({ ...OPTIONS, drawLimitMs: 30 });
  assert.equal(capture.reachedStart, false);
});

test('reads a page that holds the whole chat without scrolling it', async () => {
  // The signed-out page jumps back to the end whenever code scrolls it.
  const scroller = openLongChat({ turns: 10, nearby: Infinity, snapsBack: true });
  let scrolls = 0;
  scroller.scrollTo = () => {
    scrolls += 1;
  };
  const layouts = [{ ...OPTIONS.layouts[0], loadsWhileScrolling: false }];
  const capture = await collectChat({ ...OPTIONS, layouts });
  assert.deepEqual(idsOf(capture), allTurns(10));
  assert.equal(capture.reachedStart, true);
  assert.equal(scrolls, 0);
});

test('still scrolls when part of such a page is missing', async () => {
  openLongChat({ turns: 30 });
  const layouts = [{ ...OPTIONS.layouts[0], loadsWhileScrolling: false }];
  const capture = await collectChat({ ...OPTIONS, layouts });
  assert.deepEqual(idsOf(capture), allTurns(30));
  assert.equal(capture.reachedStart, true);
});

const PICTURE_LAYOUT = {
  ...OPTIONS.layouts[0],
  questionSelector: '[data-question]',
  contentSelector: 'img, [data-text]',
  busySelector: '[role="progressbar"]',
};

const QUESTION_HEIGHT = 100;

/**
 * Turns whose picture starts loading only when the question itself is on screen, not
 * just its answer. A spinner shows until then.
 */
function latePictures(
  delayMs,
  { withText = false, height = QUESTION_HEIGHT, every = 1 } = {},
) {
  const loaded = new Set();
  return (block, turn) => {
    if (turn % every !== 0) {
      return;
    }
    const question = globalThis.document.createElement('div');
    question.setAttribute('data-question', '');
    question.getBoundingClientRect = () => {
      const { top } = block.getBoundingClientRect();
      return { top, bottom: top + height };
    };
    block.append(question);
    const text = withText ? '<p data-text>explain</p>' : '';
    const show = () => {
      loaded.add(turn);
      question.innerHTML = `${text}<img alt="slide.png">`;
    };
    if (loaded.has(turn)) {
      show();
      return;
    }
    question.innerHTML = `${text}<i role="progressbar"></i>`;
    const { top, bottom } = question.getBoundingClientRect();
    if (top < VIEW_HEIGHT && bottom > 0) {
      setTimeout(show, delayMs);
    }
  };
}

test('waits for pictures that load later than the text', async () => {
  openLongChat({ turns: 12, change: latePictures(30) });
  const capture = await collectChat({ ...OPTIONS, layouts: [PICTURE_LAYOUT] });
  assert.deepEqual(idsOf(capture), allTurns(12));
  assert.equal(capture.blocks.filter((html) => html.includes('<img')).length, 12);
});

test('goes back for pictures that were too slow the first time', async () => {
  openLongChat({ turns: 12, change: latePictures(60) });
  const capture = await collectChat({
    ...OPTIONS,
    layouts: [PICTURE_LAYOUT],
    drawLimitMs: 20,
  });
  assert.equal(capture.blocks.filter((html) => html.includes('<img')).length, 12);
});

/** Leaves out one turn, as when the page has not drawn it yet. */
function hideTurn(hidden, isHidden) {
  return (block, turn) => {
    if (turn === hidden && isHidden()) {
      queueMicrotask(() => block.remove());
    }
  };
}

test('goes back for a message that was missing between two others', async () => {
  let timesDrawn = 0;
  const change = hideTurn(5, () => (timesDrawn += 1) <= 6);
  openLongChat({ turns: 12, nearby: 600, change });
  const capture = await collectChat({ ...OPTIONS, drawLimitMs: 20 });
  assert.deepEqual(idsOf(capture), allTurns(12));
  assert.equal(capture.hasGap, false);
});

test('warns when a message between two others never appears', async () => {
  openLongChat({ turns: 12, nearby: 600, change: hideTurn(5, () => true) });
  const capture = await collectChat({ ...OPTIONS, drawLimitMs: 20 });
  assert.equal(capture.hasGap, true);
});

test('waits for screenshots that have text next to them', async () => {
  openLongChat({ turns: 12, change: latePictures(40, { withText: true }) });
  const capture = await collectChat({ ...OPTIONS, layouts: [PICTURE_LAYOUT] });
  assert.equal(capture.blocks.filter((html) => html.includes('<img')).length, 12);
});

test('does not use up its patience while the question is still off screen', async () => {
  openLongChat({ turns: 6, nearby: 2000, change: latePictures(60) });
  const capture = await collectChat({
    ...OPTIONS,
    layouts: [PICTURE_LAYOUT],
    drawLimitMs: 25,
    pictureLimitMs: 200,
  });
  assert.equal(capture.blocks.filter((html) => html.includes('<img')).length, 6);
});

test('gives no false warning when tall screenshots push other messages away', async () => {
  openLongChat({
    turns: 14,
    turnHeight: 900,
    change: latePictures(30, { height: 850, every: 2 }),
  });
  const capture = await collectChat({ ...OPTIONS, layouts: [PICTURE_LAYOUT] });
  assert.deepEqual(idsOf(capture), allTurns(14));
  assert.equal(capture.hasGap, false);
});

test('checks the end again, in case the newest message was slow to appear', async () => {
  let hasSeenStart = false;
  const change = (block, turn) => {
    hasSeenStart = hasSeenStart || turn === 0;
    if (turn === 11 && !hasSeenStart) {
      queueMicrotask(() => block.remove());
    }
  };
  openLongChat({ turns: 12, startAt: 2000, change });
  const capture = await collectChat({ ...OPTIONS, drawLimitMs: 20 });
  assert.deepEqual(idsOf(capture), allTurns(12));
});

test('turns careful when a picture without a spinner arrives late', async () => {
  // The first pictures arrive while their question is still on the page, so they are
  // noticed. The reader then has to find the ones it missed.
  const loaded = new Set();
  const change = (block, turn) => {
    const question = globalThis.document.createElement('div');
    question.setAttribute('data-question', '');
    question.getBoundingClientRect = () => {
      const { top } = block.getBoundingClientRect();
      return { top, bottom: top + QUESTION_HEIGHT };
    };
    const show = () => {
      loaded.add(turn);
      question.innerHTML = '<p data-text>explain</p><img alt="slide.png">';
    };
    question.innerHTML = '<p data-text>explain</p>';
    if (loaded.has(turn)) {
      show();
    } else {
      setTimeout(show, turn % 3 === 0 ? 15 : 60);
    }
    block.append(question);
  };
  openLongChat({ turns: 15, change });
  const capture = await collectChat({
    ...OPTIONS,
    layouts: [PICTURE_LAYOUT],
    settleMs: 5,
    carefulSettleMs: 120,
  });
  assert.deepEqual(idsOf(capture), allTurns(15));
  assert.equal(capture.blocks.filter((html) => html.includes('<img')).length, 15);
});

test('reports progress while reading', async () => {
  const counts = [];
  globalThis.chrome = {
    runtime: { sendMessage: async (message) => counts.push(message.count) },
  };
  openLongChat({ turns: 12 });
  await collectChat(OPTIONS);
  delete globalThis.chrome;
  assert.equal(counts.at(-1), 12);
  assert.deepEqual(
    counts,
    [...counts].sort((a, b) => a - b),
  );
});

const ANSWER_LAYOUT = { ...OPTIONS.layouts[0], answerSelector: '[data-answer]' };

test('goes back for an answer that was drawn after its question', async () => {
  const seen = new Map();
  const change = (block, turn) => {
    const visits = seen.get(turn) ?? 0;
    seen.set(turn, visits + 1);
    if (turn !== 1 || visits > 4) {
      block.insertAdjacentHTML('beforeend', '<p data-answer>the answer</p>');
    }
  };
  openLongChat({ turns: 10, change });
  const capture = await collectChat({ ...OPTIONS, layouts: [ANSWER_LAYOUT] });
  assert.deepEqual(idsOf(capture), allTurns(10));
  assert.equal(capture.blocks.filter((html) => html.includes('data-answer')).length, 10);
});

test('finishes when a question never gets an answer', async () => {
  const change = (block, turn) => {
    if (turn !== 4 && turn !== 9) {
      block.insertAdjacentHTML('beforeend', '<p data-answer>the answer</p>');
    }
  };
  openLongChat({ turns: 10, change });
  const capture = await collectChat({ ...OPTIONS, layouts: [ANSWER_LAYOUT] });
  assert.deepEqual(idsOf(capture), allTurns(10));
  assert.equal(capture.reachedStart, true);
});

const DRAWN_LATER_LAYOUT = {
  ...ANSWER_LAYOUT,
  answerPartSelector: '[data-drawn-later]',
  labelSelector: '[data-label]',
};

// The answer's box is there from the start, with only its hidden label in it.
function emptyAnswers(delayFor) {
  const drawn = new Set();
  return (block, turn) => {
    block.insertAdjacentHTML(
      'beforeend',
      '<div data-answer><h4 data-label>ChatGPT said:</h4><div data-drawn-later></div></div>',
    );
    block.querySelector('[data-answer]').getBoundingClientRect = () => {
      const { top, bottom } = block.getBoundingClientRect();
      return { top: top + 100, bottom };
    };
    const show = () => {
      drawn.add(turn);
      block.querySelector('[data-drawn-later]').innerHTML = '<p>the words</p>';
    };
    const delay = delayFor(turn);
    if (drawn.has(turn)) {
      show();
    } else if (delay !== Infinity) {
      setTimeout(show, delay);
    }
  };
}
const answersIn = (capture) =>
  capture.blocks.filter((html) => html.includes('the words')).length;

test('waits for the words of an answer, not only for its empty box', async () => {
  openLongChat({ turns: 10, change: emptyAnswers((turn) => (turn % 3 === 0 ? 150 : 0)) });
  const capture = await collectChat({ ...OPTIONS, layouts: [DRAWN_LATER_LAYOUT] });
  assert.deepEqual(idsOf(capture), allTurns(10));
  assert.equal(answersIn(capture), 10);
});

test('finishes when the words of an answer never appear', async () => {
  openLongChat({ turns: 6, change: emptyAnswers((turn) => (turn === 2 ? Infinity : 0)) });
  const capture = await collectChat({
    ...OPTIONS,
    pictureLimitMs: 200,
    layouts: [DRAWN_LATER_LAYOUT],
  });
  assert.equal(capture.reachedStart, true);
  assert.equal(answersIn(capture), 5);
});

test('reads an answer whose words are in a closed-off part of the page', async () => {
  const closed = new WeakMap();
  globalThis.chrome = {
    dom: { openOrClosedShadowRoot: (element) => closed.get(element) ?? null },
    runtime: { sendMessage: async () => {} },
  };
  const change = (block, turn) => {
    emptyAnswers(() => Infinity)(block, turn);
    const part = block.querySelector('[data-drawn-later]');
    const root = part.attachShadow({ mode: turn % 2 ? 'open' : 'closed' });
    root.innerHTML = '<style>p { color: red }</style><p>the words</p>';
    closed.set(part, root);
  };
  openLongChat({ turns: 6, change });
  const capture = await collectChat({ ...OPTIONS, layouts: [DRAWN_LATER_LAYOUT] });
  delete globalThis.chrome;
  assert.equal(answersIn(capture), 6);
  assert.ok(capture.blocks.every((html) => !html.includes('color: red')));
});

test('notes the size of an answer that stays empty', async () => {
  openLongChat({ turns: 3, change: emptyAnswers((turn) => (turn === 1 ? Infinity : 0)) });
  const capture = await collectChat({
    ...OPTIONS,
    pictureLimitMs: 100,
    layouts: [DRAWN_LATER_LAYOUT],
  });
  const noted = capture.blocks.filter((html) => html.includes('data-study-baton-note'));
  assert.equal(noted.length, 1);
  assert.match(noted[0], /data-study-baton-note="[^"]*height \d+/);
});

// Once, the page jumps far up and ignores the next few scrolls back down.
function jumpOnce(scroller) {
  const realScrollTo = scroller.scrollTo;
  let before = Infinity;
  let ignored = 0;
  let hasJumped = false;
  scroller.scrollTo = ({ top }) => {
    if (!hasJumped && top < before && top > 1500 && top < 2600) {
      hasJumped = true;
      ignored = 4;
      realScrollTo({ top: top - 1400 });
      return;
    }
    if (ignored > 0 && top > scroller.scrollTop) {
      ignored -= 1;
      return;
    }
    before = top;
    realScrollTo({ top });
  };
}

test('goes back for messages the page jumped over, without a false warning', async () => {
  const scroller = openLongChat({ turns: 20 });
  jumpOnce(scroller);
  const capture = await collectChat({ ...OPTIONS, drawLimitMs: 30 });
  assert.deepEqual(idsOf(capture), allTurns(20));
  assert.equal(capture.hasGap, false);
});

test('describes where messages are missing', async () => {
  openLongChat({ turns: 12, nearby: 600, change: hideTurn(5, () => true) });
  const capture = await collectChat({ ...OPTIONS, drawLimitMs: 20 });
  assert.equal(capture.gaps.length, 2);
  assert.match(capture.gaps[0], /note="gap after block 5 of 11, space \d+"/);
});

test('keeps the order when the page jumps while the newest message stays on it', async () => {
  const scroller = openLongChat({ turns: 20, keepsNewest: true });
  jumpOnce(scroller);
  const capture = await collectChat({ ...OPTIONS, drawLimitMs: 30 });
  assert.deepEqual(idsOf(capture), allTurns(20));
  assert.equal(capture.hasGap, false);
});

test('keeps the order around missing messages while the newest stays on the page', async () => {
  openLongChat({
    turns: 16,
    nearby: 600,
    keepsNewest: true,
    change: hideTurn(9, () => true),
  });
  const capture = await collectChat({ ...OPTIONS, drawLimitMs: 20 });
  assert.deepEqual(
    idsOf(capture),
    allTurns(16).filter((id) => id !== 't9'),
  );
  assert.equal(capture.hasGap, true);
});

test('copies an answer that is finished and removed at the same moment', async () => {
  const change = (block, turn) => {
    emptyAnswers((number) => (number === 4 ? Infinity : 0))(block, turn);
    if (turn === 4) {
      setTimeout(() => {
        block.querySelector('[data-drawn-later]').innerHTML = '<p>the words</p>';
        block.remove();
      }, 40);
    }
  };
  openLongChat({ turns: 10, change });
  const capture = await collectChat({
    ...OPTIONS,
    pictureLimitMs: 100,
    drawLimitMs: 60,
    layouts: [DRAWN_LATER_LAYOUT],
  });
  assert.equal(answersIn(capture), 10);
});

test('finishes when there is a tall area with a notice above the first message', async () => {
  openLongChat({ turns: 8, nearby: 5000, noticeAbove: 2000 });
  const started = performance.now();
  const capture = await collectChat({ ...OPTIONS, drawLimitMs: 20 });
  assert.deepEqual(idsOf(capture), allTurns(8));
  assert.equal(capture.reachedStart, true);
  assert.ok(performance.now() - started < 3000);
});

test('waits for a short chat that is still loading', async () => {
  const { document } = Object.assign(globalThis, {
    window: new JSDOM('<title>Short</title><main></main>').window,
  }).window;
  Object.assign(globalThis, {
    document,
    getComputedStyle: () => ({ overflowY: 'visible', flexDirection: 'row' }),
  });
  const add = (turn) => {
    const block = document.createElement('div');
    block.setAttribute('data-turn-key', `t${turn}`);
    block.innerHTML = `question ${turn}<div data-answer><p data-drawn-later></p></div>`;
    const top = turn * 100;
    block.getBoundingClientRect = () => ({ top, bottom: top + 100, left: 0 });
    document.querySelector('main').prepend(block);
    setTimeout(() => {
      block.querySelector('[data-drawn-later]').textContent = 'the words';
    }, 80);
  };
  add(1);
  setTimeout(() => add(0), 40);
  const capture = await collectChat({
    ...OPTIONS,
    renderWaitMs: 10,
    layouts: [DRAWN_LATER_LAYOUT],
  });
  assert.deepEqual(idsOf(capture), ['t0', 't1']);
  assert.equal(answersIn(capture), 2);
});

const CHAT_LAYOUT = { ...OPTIONS.layouts[0], chatIdAttribute: 'data-chat' };

// A page at /c/new-chat. `show` replaces its messages, like ChatGPT does when you click
// another chat.
function openShortChats() {
  const { window } = new JSDOM('<title>New</title><main></main>', {
    url: 'https://chat.example/c/new-chat',
  });
  const { document } = window;
  Object.assign(globalThis, {
    document,
    window,
    getComputedStyle: () => ({ overflowY: 'visible', flexDirection: 'row' }),
  });
  const show = (...chats) => {
    const blocks = chats.flatMap(({ chat, isHidden = false }) =>
      [0, 1].map((turn) => {
        const block = document.createElement('div');
        block.setAttribute('data-turn-key', `${chat}-${turn}`);
        block.innerHTML = `question<p data-chat="${chat}">answer in ${chat}</p>`;
        block.checkVisibility = () => !isHidden;
        const top = isHidden ? 0 : turn * 100;
        block.getBoundingClientRect = () => ({ top, bottom: top + 100, left: 0 });
        return block;
      }),
    );
    document.querySelector('main').replaceChildren(...blocks);
  };
  return { show, window };
}
const SHORT_OPTIONS = { ...OPTIONS, renderWaitMs: 5, layouts: [CHAT_LAYOUT] };
const NEW_CHAT = ['new-chat-0', 'new-chat-1'];
const keysOf = ({ blocks }) =>
  blocks.map((html) => html.match(/data-turn-key="([^"]+)"/)[1]);

test('waits until the chat you left is gone', async () => {
  const { show } = openShortChats();
  show({ chat: 'old-chat' });
  setTimeout(() => show({ chat: 'new-chat' }), 200);
  const capture = await collectChat(SHORT_OPTIONS);
  assert.deepEqual(keysOf(capture), NEW_CHAT);
  assert.equal(capture.mayBeOtherChat, false);
});

test('leaves out another chat that is still on the page, hidden or not', async () => {
  for (const isHidden of [true, false]) {
    const { show } = openShortChats();
    show({ chat: 'old-chat', isHidden }, { chat: 'new-chat' });
    assert.deepEqual(keysOf(await collectChat(SHORT_OPTIONS)), NEW_CHAT);
  }
});

test('warns when the messages seem to belong to another chat', async () => {
  const { show } = openShortChats();
  show({ chat: 'old-chat' });
  const capture = await collectChat({ ...SHORT_OPTIONS, otherChatWaitMs: 100 });
  assert.equal(capture.blocks.length, 2);
  assert.equal(capture.mayBeOtherChat, true);
});

test('stops when you open another chat while it reads', async () => {
  openLongChat({ turns: 100 });
  const { window } = globalThis;
  setTimeout(() => window.history.pushState({}, '', '/c/another'), 40);
  const capture = await collectChat(OPTIONS);
  assert.equal(capture.reachedStart, false);
  assert.ok(capture.blocks.length < 100);
});

const RENAMED_LAYOUT = {
  ...ANSWER_LAYOUT,
  questionSelector: '[data-question]',
  contentSelector: '[data-text]',
  busySelector: '.spinner',
  answerIdAttribute: 'data-answer-id',
};

test('knows a message again when its block gets another name', async () => {
  // While older messages load, an answer can be there without its question, in a block
  // with a temporary name.
  const visits = new Map();
  const change = (block, turn) => {
    visits.set(turn, (visits.get(turn) ?? 0) + 1);
    const isHalf = turn % 5 === 2 && visits.get(turn) < 3;
    const answer = `<p data-answer data-answer-id="m${turn}">answer ${turn}.</p>`;
    block.innerHTML = isHalf
      ? answer
      : `<div data-question><p data-text>question ${turn}.</p></div>${answer}`;
    if (isHalf) {
      block.setAttribute('data-turn-key', `temporary-${turn}`);
    }
  };
  openLongChat({ turns: 14, change });
  const capture = await collectChat({ ...OPTIONS, layouts: [RENAMED_LAYOUT] });
  const text = capture.blocks.join('');
  const numbers = (word) =>
    [...text.matchAll(new RegExp(`${word} (\\d+)\\.`, 'g'))].map((match) => +match[1]);
  const all = Array.from({ length: 14 }, (_, turn) => turn);
  assert.deepEqual(numbers('question'), all);
  assert.deepEqual(numbers('answer'), all);
  assert.equal(capture.hasGap, false);
});

test('reads again after a click stopped the second look', async () => {
  let isBlocked = true;
  const change = (block, turn) => {
    if (turn !== 3 || !isBlocked) {
      block.insertAdjacentHTML('beforeend', '<p data-answer>the words</p>');
    }
  };
  openLongChat({ turns: 10, change });
  const options = { ...OPTIONS, pictureLimitMs: 150, layouts: [ANSWER_LAYOUT] };
  const first = collectChat(options);
  const { window } = globalThis;
  const click = setInterval(() => {
    // The first look is over once the page is back at the newest message.
    window.dispatchEvent(new window.Event('pointerdown'));
  }, 450);
  const stopped = await first;
  clearInterval(click);
  assert.equal(answersIn(stopped), 9);
  isBlocked = false;
  assert.equal(answersIn(await collectChat(options)), 10);
});

test('says what it left out when messages are missing', async () => {
  const change = (block, turn) => {
    if (turn === 6) {
      block.checkVisibility = () => false;
    }
  };
  openLongChat({ turns: 12, turnHeight: 400, change });
  const capture = await collectChat(OPTIONS);
  assert.equal(capture.hasGap, true);
  assert.match(
    capture.gaps.join(''),
    /note="left out: 1 hidden, 0 with another chat id"/,
  );
});

test('reads again instead of showing a result with missing messages twice', async () => {
  let isHidden = true;
  openLongChat({ turns: 12, turnHeight: 400, change: hideTurn(6, () => isHidden) });
  const options = { ...OPTIONS, drawLimitMs: 20 };
  assert.equal((await collectChat(options)).hasGap, true);
  isHidden = false;
  const second = await collectChat(options);
  assert.equal(second.hasGap, false);
  assert.equal(second.blocks.length, 12);
});
