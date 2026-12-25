/**
 * Copies the HTML of every message in the chat that is open in the page.
 *
 * Chrome runs this function INSIDE the ChatGPT page, so it cannot use imports or
 * anything else defined outside its own body.
 *
 * ChatGPT keeps only part of a long chat on the page and loads the rest while you
 * scroll. So this starts at the newest message, scrolls up step by step, copies
 * what appears, and finally puts the page back where it was.
 *
 * @param {{
 *   layouts: { selector: string, idAttribute: string }[],
 *   renderWaitMs: number,
 *   olderMessagesWaitMs: number,
 *   timeLimitMs: number
 * }} options
 * @returns {Promise<{
 *   title: string,
 *   blocks: string[],
 *   reachedStart: boolean,
 *   hasGap: boolean
 * }>}
 */
export async function collectChat(options) {
  const POLL_MS = 50;
  const startedAt = performance.now();

  /** Block id → its copied HTML. A block is one message, or one question + answer. */
  const copies = new Map();
  /** Block ids, oldest first. */
  let order = [];
  let hasGap = false;
  let userTookOver = false;

  const layout = options.layouts.find(({ selector }) => document.querySelector(selector));
  if (!layout) {
    return { title: document.title, blocks: [], reachedStart: true, hasGap };
  }

  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  async function waitUntil(isReady, limitMs) {
    const deadline = performance.now() + limitMs;
    while (!isReady() && performance.now() < deadline) {
      await wait(POLL_MS);
    }
    return isReady();
  }

  // The blocks on the page right now, from top to bottom as you see them.
  function visibleBlocks() {
    return [...document.querySelectorAll(layout.selector)]
      .filter((block) => !block.parentElement?.closest(layout.selector))
      .map((block) => ({
        id: block.getAttribute(layout.idAttribute),
        top: block.getBoundingClientRect().top,
        block,
      }))
      .filter(({ id }) => id)
      .sort((a, b) => a.top - b.top);
  }

  function copyBlock(id, block) {
    const textLength = block.textContent.length;
    const previous = copies.get(id);
    // A block can be half empty at first, so keep the fullest copy we have seen.
    if (previous && previous.textLength >= textLength) {
      return;
    }
    const clone = block.cloneNode(true);
    clone.querySelectorAll('svg, script, style').forEach((element) => element.remove());
    copies.set(id, { textLength, html: clone.outerHTML });
  }

  function copyVisibleBlocks() {
    const visible = visibleBlocks();
    const ids = visible.map(({ id }) => id);
    visible.forEach(({ id, block }) => copyBlock(id, block));

    const known = new Set(order);
    if (ids.length === 0 || ids.every((id) => known.has(id))) {
      return;
    }

    const firstShared = ids.findIndex((id) => known.has(id));
    if (firstShared === -1) {
      // Nothing links this view to the last one, so something may be missing.
      hasGap = hasGap || order.length > 0;
      order = [...ids, ...order];
      return;
    }

    // Put each new block next to a neighbour whose place we already know.
    order.splice(order.indexOf(ids[firstShared]), 0, ...ids.slice(0, firstShared));
    for (let i = firstShared + 1; i < ids.length; i += 1) {
      if (!known.has(ids[i])) {
        order.splice(order.indexOf(ids[i - 1]) + 1, 0, ids[i]);
      }
    }
  }

  function findScroller() {
    let element = document.querySelector(layout.selector).parentElement;
    while (element && element !== document.body) {
      const { overflowY } = getComputedStyle(element);
      const canScroll = overflowY === 'auto' || overflowY === 'scroll';
      if (canScroll && element.scrollHeight > element.clientHeight + 1) {
        return element;
      }
      element = element.parentElement;
    }
    const page = document.scrollingElement;
    return page.scrollHeight > page.clientHeight + 1 ? page : null;
  }

  const finish = (reachedStart) => ({
    title: document.title,
    blocks: order.map((id) => copies.get(id).html),
    reachedStart,
    hasGap,
  });

  copyVisibleBlocks();
  const scroller = findScroller();
  if (!scroller) {
    return finish(true);
  }

  // Some layouts count scrolling from the bottom (0 is the newest message, and older
  // ones are negative). Subtracting always moves towards older messages in both.
  const scrollTo = (top) => scroller.scrollTo({ top, behavior: 'instant' });
  const countsFromBottom = getComputedStyle(scroller).flexDirection === 'column-reverse';
  const distanceFromEnd = scroller.scrollHeight - scroller.scrollTop;
  const originalTop = scroller.scrollTop;

  // If the user clicks, types or scrolls, let them have the page back at once.
  const stop = () => {
    userTookOver = true;
  };
  const userEvents = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
  userEvents.forEach((name) => window.addEventListener(name, stop, { passive: true }));

  let reachedStart = false;
  try {
    scrollTo(scroller.scrollHeight);
    await wait(options.renderWaitMs);
    order = [];
    copyVisibleBlocks();

    while (!userTookOver && performance.now() - startedAt < options.timeLimitMs) {
      const topBefore = scroller.scrollTop;
      const heightBefore = scroller.scrollHeight;
      scrollTo(topBefore - Math.max(scroller.clientHeight * 0.7, 200));
      await wait(options.renderWaitMs);

      // Wait for this part to be drawn before copying it.
      await waitUntil(() => {
        const visible = visibleBlocks();
        return (
          visible.some(({ id }) => order.includes(id)) &&
          visible.every(({ block }) => block.textContent.trim() !== '')
        );
      }, 1000);
      copyVisibleBlocks();

      if (scroller.scrollTop < topBefore) {
        continue;
      }

      // We are at the top. Older messages may still be on their way.
      const moreArrived = await waitUntil(
        () => scroller.scrollHeight !== heightBefore || userTookOver,
        options.olderMessagesWaitMs,
      );
      copyVisibleBlocks();
      if (!moreArrived) {
        reachedStart = true;
        break;
      }
    }
  } finally {
    userEvents.forEach((name) => window.removeEventListener(name, stop));
    if (!userTookOver) {
      scrollTo(countsFromBottom ? originalTop : scroller.scrollHeight - distanceFromEnd);
    }
  }

  return finish(reachedStart);
}
