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
 *   layouts: {
 *     selector: string,
 *     idAttribute: string,
 *     loadsWhileScrolling: boolean,
 *     questionSelector?: string,
 *     answerSelector?: string,
 *     answerPartSelector?: string,
 *     labelSelector?: string,
 *     chatIdAttribute?: string,
 *     answerIdAttribute?: string,
 *     contentSelector?: string,
 *     busySelector?: string,
 *     messagesPerBlock?: number
 *   }[],
 *   renderWaitMs: number,
 *   drawLimitMs: number,
 *   settleMs?: number,
 *   carefulSettleMs?: number,
 *   pictureLimitMs?: number,
 *   olderMessagesWaitMs: number,
 *   otherChatWaitMs?: number,
 *   timeLimitMs: number,
 *   readAgain?: boolean
 * }} options
 * @returns {Promise<{
 *   title: string,
 *   blocks: string[],
 *   reachedStart: boolean,
 *   hasGap: boolean,
 *   gaps: string[],
 *   mayBeOtherChat: boolean,
 *   wasInterrupted: boolean
 * }>}
 */
export async function collectChat(options) {
  const POLL_MS = 25;
  // The live page had at most 186 pixels between messages or around the chat.
  const LARGEST_NORMAL_SPACE = 250;
  const EXTRA_SPACE = 60;
  // Two messages further apart than this are not neighbours.
  const FAR_APART = 1500;
  const startedAt = performance.now();
  const startPath = window.location.pathname;

  /** Block id → its copied HTML. A block is one message, or one question + answer. */
  const copies = new Map();
  /** Block ids, oldest first. */
  let order = [];
  let hasBlockWithoutId = false;
  let mustStop = false;
  /** The part of the page that scrolls. */
  let scroller = null;
  /** The messages that were on screen when we last copied. */
  let lastOnScreen = [];
  let isGoingUp = true;
  /** Turns true once a picture appears after we thought its question was complete. */
  let hasLatePictures = false;
  /** Two neighbouring block ids → the smallest empty space seen between them. */
  const spaces = new Map();
  /** Two neighbouring block ids → the HTML of whatever fills the space between them. */
  const fillings = new Map();

  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  // A popup closes as soon as you click elsewhere, but this keeps running in the page. So
  // when the popup opens again, join a reading that is under way or reuse a finished one.
  const earlierRun = window.studyBatonRun;
  if (earlierRun && !options.readAgain) {
    const isSameChat = earlierRun.path === window.location.pathname;
    const capture = isSameChat
      ? await Promise.race([earlierRun.finished, wait(options.timeLimitMs)])
      : null;
    const isUsable =
      capture?.reachedStart &&
      !capture.wasInterrupted &&
      !capture.hasGap &&
      capture.blocks.length > 0;
    if (isUsable && earlierRun.isUpToDate()) {
      return capture;
    }
  }
  if (earlierRun) {
    // Two readings at once would fight over the scroll position.
    earlierRun.stop();
    await Promise.race([earlierRun.finished, wait(2000)]);
  }

  let publish;
  window.studyBatonRun = {
    path: window.location.pathname,
    stop: () => {
      mustStop = true;
    },
    finished: new Promise((resolve) => {
      publish = resolve;
    }),
    // A new message, or an answer that has grown, means this reading is old.
    isUpToDate: () =>
      visibleBlocks().every(({ id, block }) => {
        const extraText =
          block.textContent.length - (copies.get(id)?.textLength ?? -Infinity);
        return extraText < 40;
      }),
  };
  const finish = (capture) => {
    publish(capture);
    return capture;
  };

  async function waitUntil(isReady, limitMs) {
    const deadline = performance.now() + limitMs;
    while (!isReady() && performance.now() < deadline) {
      await wait(POLL_MS);
    }
    return isReady();
  }

  // ChatGPT can keep the chat you had open before on the page, hidden.
  const isShown = (element) => element.checkVisibility?.() ?? true;
  const findShown = ({ selector }) =>
    [...document.querySelectorAll(selector)].filter(isShown);
  const findLayout = () =>
    options.layouts.find((candidate) => findShown(candidate).length > 0);
  await waitUntil(findLayout, options.drawLimitMs);
  const layout = findLayout();
  if (!layout) {
    return finish({
      title: document.title,
      blocks: [],
      reachedStart: true,
      hasGap: false,
      gaps: [],
      mayBeOtherChat: false,
      wasInterrupted: false,
    });
  }

  // Answers carry the id of their chat, which is also in the address of the page. When you
  // click another chat, the address changes first and the messages a moment later.
  const chatIdOf = (block) => {
    const { chatIdAttribute } = layout;
    const element = chatIdAttribute && block.querySelector(`[${chatIdAttribute}]`);
    return element ? element.getAttribute(chatIdAttribute) : null;
  };
  const isThisChat = (chatId) => Boolean(chatId) && startPath.includes(chatId);
  /** Turns true once an answer of this chat was seen. Then the ids can be trusted. */
  let hasSeenThisChat = false;
  const isOtherChat = (chatId) =>
    hasSeenThisChat && Boolean(chatId) && !isThisChat(chatId);
  /** Names of blocks that we did not copy, for the problem report. */
  const leftOut = { hidden: new Set(), otherChat: new Set() };

  function belongsToOtherChat(block) {
    const isOther = isOtherChat(chatIdOf(block));
    if (isOther) {
      leftOut.otherChat.add(block.getAttribute(layout.idAttribute));
    }
    return isOther;
  }

  function showsOnlyOtherChat() {
    const chatIds = findShown(layout).map(chatIdOf).filter(Boolean);
    return chatIds.length > 0 && !chatIds.some(isThisChat);
  }

  /** Answer id → the name of the block it was first seen in. */
  const blockOfAnswer = new Map();
  /** A later name of a block → its first name. */
  const firstNames = new Map();

  // ChatGPT loads older messages in batches. A batch can begin with an answer whose
  // question is not there yet. Its block gets another name once the question arrives, but
  // the id of the answer stays the same.
  function nameOf(block) {
    const ownName = block.getAttribute(layout.idAttribute);
    const name = firstNames.get(ownName) ?? ownName;
    const { answerIdAttribute } = layout;
    const answerId =
      answerIdAttribute &&
      block.querySelector(`[${answerIdAttribute}]`)?.getAttribute(answerIdAttribute);
    if (!name || !answerId) {
      return name;
    }
    const knownName = blockOfAnswer.get(answerId);
    if (!knownName) {
      blockOfAnswer.set(answerId, name);
      return name;
    }
    if (knownName !== name) {
      joinBlocks(name, knownName);
    }
    return knownName;
  }

  /** Two names turned out to be the same block. Keeps everything under the first one. */
  function joinBlocks(name, firstName) {
    firstNames.set(name, firstName);
    firstNames.forEach((target, key) => {
      if (target === name) {
        firstNames.set(key, firstName);
      }
    });
    blockOfAnswer.forEach((target, key) => {
      if (target === name) {
        blockOfAnswer.set(key, firstName);
      }
    });
    if (order.includes(firstName)) {
      order = order.filter((id) => id !== name);
    } else {
      order = order.map((id) => (id === name ? firstName : id));
    }
    if (copies.has(name)) {
      keepFuller(firstName, copies.get(name));
      copies.delete(name);
    }
    [...spaces].forEach(([pair, space]) => {
      const names = pair.split('\n');
      if (names.includes(name)) {
        const joined = names.map((id) => (id === name ? firstName : id)).join('\n');
        spaces.delete(pair);
        spaces.set(joined, Math.min(space, spaces.get(joined) ?? Infinity));
      }
    });
  }

  // The blocks on the page right now, from top to bottom as you see them.
  function visibleBlocks() {
    if (window.location.pathname !== startPath) {
      mustStop = true;
    }
    const shown = findShown(layout);
    noteHidden();
    hasSeenThisChat ||= shown.some((block) => isThisChat(chatIdOf(block)));
    const blocks = shown
      .filter((block) => !belongsToOtherChat(block))
      .filter((block) => !block.parentElement?.closest(layout.selector))
      .map((block) => ({
        id: nameOf(block),
        top: block.getBoundingClientRect().top,
        bottom: block.getBoundingClientRect().bottom,
        block,
      }));
    // Without its own id, a block cannot be told apart from the others.
    const usable = blocks.filter(({ id }) => id);
    if (new Set(usable.map(({ id }) => id)).size !== blocks.length) {
      hasBlockWithoutId = true;
    }
    return usable.sort((a, b) => a.top - b.top);
  }

  // False while a question is still an empty box, for example because its pictures are
  // loading. Pictures arrive later than text.
  function isFinished(block) {
    if (block.textContent.trim() === '') {
      return false;
    }
    return questionsIn(block).every(isLoaded) && emptyAnswers(block).length === 0;
  }

  // One block holds a question and its answer. The answer can be drawn later.
  function hasAnswer(block) {
    return !layout.answerSelector || block.querySelector(layout.answerSelector) !== null;
  }

  // A page can keep content in a "shadow root", a closed-off part that normal reading
  // skips. Returns a copy of what is in there, or null.
  function readShadowRoot(element) {
    const root =
      element.shadowRoot ?? globalThis.chrome?.dom?.openOrClosedShadowRoot?.(element);
    if (!root) {
      return null;
    }
    const content = document.createElement('div');
    [...root.children].forEach((child) => {
      const copy = child.cloneNode(true);
      addShadowRoots(child, copy);
      content.append(copy);
    });
    content.querySelectorAll('svg, script, style').forEach((part) => part.remove());
    return content;
  }

  /** Puts everything from shadow roots inside the original into its copy. */
  function addShadowRoots(original, copy) {
    const copies = [copy, ...copy.querySelectorAll('*')];
    [original, ...original.querySelectorAll('*')].forEach((element, i) => {
      const content = readShadowRoot(element);
      if (content) {
        copies[i].append(content);
      }
    });
  }

  // ChatGPT can add the box of an answer first and draw the words into it later.
  function emptyAnswers(block) {
    if (!layout.answerSelector) {
      return [];
    }
    const hasContent = (element) =>
      element.textContent.trim() !== '' ||
      element.querySelector('img, canvas, video, iframe') !== null;
    const hasShadowContent = (element) =>
      [element, ...element.querySelectorAll('*')].some((part) => {
        const content = readShadowRoot(part);
        return content !== null && hasContent(content);
      });
    const isEmpty = (element) => !hasContent(element) && !hasShadowContent(element);
    return [...block.querySelectorAll(layout.answerSelector)].filter((answer) => {
      const parts = layout.answerPartSelector
        ? [...answer.querySelectorAll(layout.answerPartSelector)]
        : [];
      const copy = answer.cloneNode(true);
      if (layout.labelSelector) {
        copy.querySelectorAll(layout.labelSelector).forEach((label) => label.remove());
      }
      // Copies have no shadow roots, so look for those in the answer itself.
      return (!hasContent(copy) && !hasShadowContent(answer)) || parts.some(isEmpty);
    });
  }

  function questionsIn(block) {
    return layout.questionSelector
      ? [...block.querySelectorAll(layout.questionSelector)]
      : [];
  }

  function isLoaded(question) {
    return (
      question.querySelector(layout.contentSelector) !== null &&
      question.querySelector(layout.busySelector) === null
    );
  }

  /** A block id, or a pair of them → when we first had to wait for it. */
  const firstSeen = new Map();

  // Some things never look finished, so do not wait for the same one forever.
  function isWorthWaitingFor(key) {
    if (!firstSeen.has(key)) {
      firstSeen.set(key, performance.now());
    }
    return performance.now() - firstSeen.get(key) < 3 * options.drawLimitMs;
  }

  // Adds what normal copying leaves out of an answer. If an answer is empty, notes its
  // size for the problem report.
  function copyAnswerParts(block, clone) {
    if (!layout.answerPartSelector) {
      return;
    }
    const copiedParts = clone.querySelectorAll(layout.answerPartSelector);
    block.querySelectorAll(layout.answerPartSelector).forEach((part, i) => {
      if (part.textContent.trim() !== '') {
        return;
      }
      addShadowRoots(part, copiedParts[i]);
      if (copiedParts[i].textContent.trim() === '') {
        const { width, height } = part.getBoundingClientRect();
        const answerHeight = part
          .closest(layout.answerSelector)
          ?.getBoundingClientRect().height;
        copiedParts[i].setAttribute(
          'data-study-baton-note',
          [
            `width ${Math.round(width)}`,
            `height ${Math.round(height)}`,
            `answer height ${Math.round(answerHeight ?? 0)}`,
            `shadow root ${readShadowRoot(part) ? 'yes' : 'no'}`,
            `parts ${part.querySelectorAll('*').length}`,
            `page ${document.visibilityState}`,
          ].join(', '),
        );
      }
    });
  }

  function copyBlock(id, block) {
    const clone = block.cloneNode(true);
    copyAnswerParts(block, clone);
    questionsIn(clone).forEach((question) => {
      if (question.querySelector(layout.busySelector)) {
        question.setAttribute('data-still-loading', '');
      }
    });
    clone.querySelectorAll('svg, script, style').forEach((element) => element.remove());
    const copy = {
      textLength: block.textContent.length,
      html: clone.outerHTML,
      isFinished: isFinished(block),
      hasAnswer: hasAnswer(block),
      hasQuestion: !layout.questionSelector || questionsIn(block).length > 0,
      chatId: chatIdOf(block),
      questionLength: questionsIn(clone).reduce(
        (total, question) => total + question.innerHTML.length,
        0,
      ),
    };
    const previous = copies.get(id);
    if (
      previous?.isFinished &&
      previous.questionLength > 0 &&
      copy.questionLength > previous.questionLength
    ) {
      hasLatePictures = true;
    }
    keepFuller(id, copy);
  }

  // A block can be half empty at first, so keep the fullest copy we have seen. Pictures
  // add no text, so with equal text the longer HTML wins.
  function keepFuller(id, copy) {
    const previous = copies.get(id);
    const isFuller = () => {
      if (copy.hasQuestion !== previous.hasQuestion) {
        return copy.hasQuestion;
      }
      if (copy.isFinished !== previous.isFinished) {
        return copy.isFinished;
      }
      if (copy.textLength !== previous.textLength) {
        return copy.textLength > previous.textLength;
      }
      return copy.html.length > previous.html.length;
    };
    if (!previous || isFuller()) {
      copies.set(id, copy);
    }
  }

  // The empty space between each message on the page and the one below it.
  function measureSpaces(blocks) {
    return blocks.slice(1).map((block, i) => {
      const above = blocks[i];
      const space = block.top - above.bottom;
      const isNormal = space <= EXTRA_SPACE || belongsTo(above, block);
      return {
        pair: `${above.id}\n${block.id}`,
        space: isNormal ? 0 : space,
        top: above.bottom,
        bottom: block.top,
      };
    });
  }

  // Chats have the same space between most messages. Clearly more than that means another
  // message probably belongs there.
  function isTooLarge(space) {
    const sorted = [...spaces.values()].sort((a, b) => a - b);
    const usual = sorted[Math.floor((sorted.length - 1) / 2)] ?? 0;
    return space > usual + EXTRA_SPACE;
  }

  // The box around a message can be taller than the message itself. That space is normal.
  function belongsTo(above, below) {
    const x = above.block.getBoundingClientRect().left + 20;
    const y = (above.bottom + below.top) / 2;
    const box = above.block.parentElement;
    const element = document.elementFromPoint?.(x, y);
    return Boolean(element && box.contains(element) && !box.contains(below.block));
  }

  // For the problem report: what is there, if it is not a message we know?
  function readBetween(above, below) {
    const x = above.block.getBoundingClientRect().left + 20;
    let element = document.elementFromPoint?.(x, (above.bottom + below.top) / 2);
    const isOutside = (part) => part.contains(above.block) || part.contains(below.block);
    if (!element || isOutside(element)) {
      return '';
    }
    while (element.parentElement && !isOutside(element.parentElement)) {
      element = element.parentElement;
    }
    const copy = element.cloneNode(true);
    copy.querySelectorAll('svg, script, style').forEach((part) => part.remove());
    return copy.outerHTML;
  }

  // Messages seen directly next to each other belong together: nothing fits in between.
  const isTogether = (above, below) =>
    !isTooLarge(spaces.get(`${above}\n${below}`) ?? Infinity);

  function startOfRun(place) {
    let start = place;
    while (start > 0 && isTogether(order[start - 1], order[start])) {
      start -= 1;
    }
    return start;
  }

  // New messages with no known one close by, because the page jumped. ChatGPT keeps the
  // newest message on the page even far away from it, so that one does not count. What was
  // on screen before, and the direction we moved in, tell where they belong.
  function placeByDirection() {
    const before = lastOnScreen.filter((id) => order.includes(id));
    if (before.length === 0 || isGoingUp) {
      return startOfRun(before.length === 0 ? 0 : order.indexOf(before[0]));
    }
    let end = order.indexOf(before.at(-1)) + 1;
    while (end < order.length && isTogether(order[end - 1], order[end])) {
      end += 1;
    }
    return end;
  }

  function copyVisibleBlocks() {
    const visible = visibleBlocks();
    const ids = visible.map(({ id }) => id);
    visible.forEach(({ id, block }) => copyBlock(id, block));
    measureSpaces(visible).forEach(({ pair, space }) => {
      if (space > FAR_APART) {
        return;
      }
      spaces.set(pair, Math.min(space, spaces.get(pair) ?? Infinity));
      if (space > 0) {
        const i = visible.findIndex(({ id }) => pair.startsWith(`${id}\n`));
        fillings.set(pair, readBetween(visible[i], visible[i + 1]));
      }
    });

    placeNewBlocks(ids);
    if (scroller) {
      lastOnScreen = visible.filter(isInView).map(({ id }) => id);
    }
  }

  // Puts every new block next to a neighbour whose place we already know.
  function placeNewBlocks(ids) {
    const known = new Set(order);
    const firstKnown = ids.findIndex((id) => known.has(id));
    if (firstKnown === -1) {
      order.splice(placeByDirection(), 0, ...ids);
      return;
    }
    if (firstKnown > 0) {
      const above = ids[firstKnown - 1];
      const below = ids[firstKnown];
      let place = placeByDirection();
      if (isTogether(above, below)) {
        place = order.indexOf(below);
      } else if (spaces.has(`${above}\n${below}`)) {
        place = startOfRun(order.indexOf(below));
      }
      order.splice(place, 0, ...ids.slice(0, firstKnown));
    }
    for (let i = firstKnown + 1; i < ids.length; i += 1) {
      if (!known.has(ids[i])) {
        order.splice(order.indexOf(ids[i - 1]) + 1, 0, ids[i]);
      }
    }
  }

  function findScroller() {
    let element = visibleBlocks()[0]?.block.parentElement;
    while (element && element !== document.body) {
      const { overflowY } = getComputedStyle(element);
      const canScroll = overflowY === 'auto' || overflowY === 'scroll';
      if (canScroll && element.scrollHeight > element.clientHeight + 1) {
        return element;
      }
      element = element.parentElement;
    }
    const page = document.scrollingElement;
    return page?.scrollHeight > page?.clientHeight + 1 ? page : null;
  }

  // Two neighbours in our list must have been seen next to each other on the page, without
  // a large space between them. Otherwise something may be missing there.
  const openPairs = () =>
    order
      .slice(1)
      .map((id, i) => `${order[i]}\n${id}`)
      .filter((pair) => isTooLarge(spaces.get(pair) ?? Infinity));
  const hasOpenSpace = () => openPairs().length > 0;

  // Our own note, plus the HTML in between. The problem report hides the words.
  function describeGap(pair) {
    const space = spaces.has(pair) ? `space ${Math.round(spaces.get(pair))}` : 'not seen';
    const position = order.indexOf(pair.split('\n')[0]) + 1;
    const note = `gap after block ${position} of ${order.length}, ${space}`;
    return `<div data-study-baton-note="${note}">${fillings.get(pair) ?? ''}</div>`;
  }
  const hasUnfinished = () => order.some((id) => !copies.get(id).isFinished);
  // The newest question may have no answer, because the limit was reached.
  const hasMissingAnswer = () =>
    order.slice(0, -1).some((id) => !copies.get(id).hasAnswer);
  const hasMissingQuestion = () => order.some((id) => !copies.get(id).hasQuestion);
  const isIncomplete = () =>
    hasUnfinished() || hasMissingAnswer() || hasMissingQuestion() || hasOpenSpace();

  // Tells the popup how far we are. Nobody may be listening, and that is fine.
  function reportProgress() {
    const count = order.length * (layout.messagesPerBlock ?? 1);
    globalThis.chrome?.runtime
      ?.sendMessage({ type: 'reading-progress', count })
      .catch(() => {});
  }

  // Waits until every message has its words and nothing has changed for a moment.
  async function waitForShortChat() {
    let sizeBefore = -1;
    let sameSince = performance.now();
    await waitUntil(() => {
      copyVisibleBlocks();
      const blocks = visibleBlocks();
      const size = blocks.reduce(
        (total, { block }) => total + 1 + block.textContent.length,
        0,
      );
      if (size !== sizeBefore) {
        sizeBefore = size;
        sameSince = performance.now();
      }
      const isStill = performance.now() - sameSince >= options.renderWaitMs * 12;
      return mustStop || findScroller() !== null || (isStill && !isIncomplete());
    }, options.pictureLimitMs ?? 1000);
  }

  function noteHidden() {
    document.querySelectorAll(layout.selector).forEach((block) => {
      if (!isShown(block)) {
        leftOut.hidden.add(block.getAttribute(layout.idAttribute));
      }
    });
  }

  // Our own note for the problem report. It holds only counts.
  function describeLeftOut() {
    const count = (names) =>
      [...names].filter((name) => !copies.has(firstNames.get(name) ?? name)).length;
    const hidden = count(leftOut.hidden);
    const otherChat = count(leftOut.otherChat);
    const note = `left out: ${hidden} hidden, ${otherChat} with another chat id`;
    return `<div data-study-baton-note="${note}"></div>`;
  }

  function createCapture(reachedStart) {
    // Something of the chat you had open before may have been copied at the very start.
    order = order.filter((id) => !isOtherChat(copies.get(id).chatId));
    const chatIds = order.map((id) => copies.get(id).chatId).filter(Boolean);
    return {
      title: document.title,
      blocks: order.map((id) => copies.get(id).html),
      reachedStart,
      hasGap: hasBlockWithoutId || hasOpenSpace(),
      gaps: [
        ...openPairs().map(describeGap),
        ...(hasOpenSpace() ? [describeLeftOut()] : []),
        ...(hasBlockWithoutId
          ? ['<div data-study-baton-note="gap, block without its own id"></div>']
          : []),
      ],
      mayBeOtherChat: chatIds.length > 0 && !chatIds.some(isThisChat),
      // Then the popup reads the chat again when it is opened the next time.
      wasInterrupted: mustStop && isIncomplete(),
    };
  }

  await waitUntil(() => !showsOnlyOtherChat(), options.otherChatWaitMs ?? 4000);
  copyVisibleBlocks();
  scroller = findScroller();
  if (!scroller) {
    // A short chat fits on the screen. Its messages may still be loading.
    await waitForShortChat();
    // Start from an empty list: something that was there while loading may be gone now.
    order = [];
    copyVisibleBlocks();
    scroller = findScroller();
  }
  if (!scroller) {
    return finish(createCapture(true));
  }

  // Some layouts count scrolling from the bottom (0 is the newest message, and older
  // ones are negative). Subtracting always moves towards older messages in both.
  const scrollTo = (top) => {
    // The page can grow while it scrolls, so its position does not tell which way we went.
    isGoingUp = top < scroller.scrollTop;
    scroller.scrollTo({ top, behavior: 'instant' });
  };
  const countsFromBottom = getComputedStyle(scroller).flexDirection === 'column-reverse';
  const distanceFromEnd = scroller.scrollHeight - scroller.scrollTop;
  const originalTop = scroller.scrollTop;
  const isAtStart = () => {
    const distance = scroller.scrollHeight - scroller.clientHeight;
    return scroller.scrollTop <= (countsFromBottom ? 2 - distance : 2);
  };

  // After a scroll the page needs a moment to swap in other messages. Until then the old
  // ones are out of view, leaving an empty space at the top of the visible area.
  function viewEdges() {
    const top =
      scroller === document.scrollingElement ? 0 : scroller.getBoundingClientRect().top;
    return { viewTop: top, viewBottom: top + scroller.clientHeight };
  }

  function isInView({ top, bottom }) {
    const { viewTop, viewBottom } = viewEdges();
    return top < viewBottom && bottom > viewTop;
  }

  // Above the first message there can be normal page text, such as a menu or a notice.
  // Bars that stay in place while scrolling do not count.
  function seesTextBeforeChat() {
    const firstBlock = visibleBlocks()[0]?.block;
    if (!firstBlock) {
      return false;
    }
    const staysInPlace = (element) => {
      for (let part = element; part && part !== scroller; part = part.parentElement) {
        if (['sticky', 'fixed'].includes(getComputedStyle(part).position)) {
          return true;
        }
      }
      return false;
    };
    return [...scroller.querySelectorAll('*')].some(
      (element) =>
        element.children.length === 0 &&
        element.textContent.trim() !== '' &&
        firstBlock.compareDocumentPosition(element) &
          window.Node.DOCUMENT_POSITION_PRECEDING &&
        isInView(element.getBoundingClientRect()) &&
        element.getBoundingClientRect().width > 0 &&
        !staysInPlace(element),
    );
  }

  function isDrawn() {
    const { viewTop } = viewEdges();
    const blocks = visibleBlocks();
    const inView = blocks.filter(isInView);
    if (inView.length === 0 && seesTextBeforeChat()) {
      return true;
    }
    const topIsFilled = isAtStart() || blocks.some(({ top }) => top <= viewTop + 60);
    return (
      inView.length > 0 &&
      topIsFilled &&
      inView.every(({ block }) => block.textContent.trim() !== '') &&
      !measureSpaces(blocks).some(
        (gap) => isInView(gap) && isTooLarge(gap.space) && isWorthWaitingFor(gap.pair),
      )
    );
  }

  // True when the messages follow each other from the start of the page to its end, with
  // no large blank space where others should be.
  function wholeChatIsDrawn() {
    const blocks = visibleBlocks();
    const { viewTop } = viewEdges();
    const hiddenHeight = scroller.scrollHeight - scroller.clientHeight;
    const scrolled = scroller.scrollTop + (countsFromBottom ? hiddenHeight : 0);
    const pageTop = viewTop - scrolled;
    const edges = [
      pageTop,
      ...blocks.flatMap(({ top, bottom }) => [top, bottom]),
      pageTop + scroller.scrollHeight,
    ];
    // edges holds pairs: the end of one thing, then the start of the next.
    const largestSpace = Math.max(
      ...edges.flatMap((edge, i) => (i % 2 === 0 ? [edges[i + 1] - edge] : [])),
    );
    return (
      largestSpace < LARGEST_NORMAL_SPACE &&
      blocks.every(({ block }) => isFinished(block))
    );
  }

  async function waitUntilDrawn() {
    await wait(options.renderWaitMs);
    return waitUntil(() => isDrawn() || mustStop, options.drawLimitMs);
  }

  if (!layout.loadsWhileScrolling && wholeChatIsDrawn()) {
    return finish(createCapture(true));
  }

  /** Question → when it came into view, and since when it has stayed the same. */
  let watched = new Map();

  // Questions on screen that are still loading or have only just changed.
  function pendingQuestions() {
    const now = performance.now();
    return visibleBlocks().flatMap(({ id, block }) =>
      questionsIn(block).filter((question, i) => {
        if (!isInView(question.getBoundingClientRect())) {
          return false;
        }
        const key = `${id}\n${i}`;
        const size = question.innerHTML.length;
        const before = watched.get(key) ?? { since: now, size, sameSince: now };
        const sameSince = before.size === size ? before.sameSince : now;
        watched.set(key, { since: before.since, size, sameSince });

        const gaveUp = now - before.since >= (options.pictureLimitMs ?? 1000);
        // Start quickly. Be careful from the moment a late picture has been seen.
        const settleMs = hasLatePictures ? options.carefulSettleMs : options.settleMs;
        const isSettled = now - sameSince >= (settleMs ?? 0);
        return !gaveUp && !(isLoaded(question) && isSettled);
      }),
    );
  }

  /** Block id → when we first had to wait for its answer. */
  let answersWaitedFor = new Map();

  // Answers on screen that are missing or still empty.
  function hasPendingAnswer() {
    const now = performance.now();
    const isPending = ({ id, block }, i, blocks) => {
      const isNewest = i === blocks.length - 1;
      const isMissing = !hasAnswer(block) && !isNewest;
      const isEmpty = emptyAnswers(block).some((answer) =>
        isInView(answer.getBoundingClientRect()),
      );
      if (!isMissing && !isEmpty) {
        return false;
      }
      if (!answersWaitedFor.has(id)) {
        answersWaitedFor.set(id, now);
      }
      return now - answersWaitedFor.get(id) < (options.pictureLimitMs ?? 1000);
    };
    return visibleBlocks()
      .filter((visible) => isInView(visible))
      .some(isPending);
  }

  async function waitForAnswers() {
    await waitUntil(
      () => !hasPendingAnswer() || mustStop,
      2 * (options.pictureLimitMs ?? 1000),
    );
  }

  // Screenshots start loading only once they are on screen, so show the whole question
  // and then wait for it.
  async function waitForQuestions(direction) {
    await waitForAnswers();
    const [question] = pendingQuestions();
    if (!question) {
      return;
    }
    const { viewTop, viewBottom } = viewEdges();
    const { top, bottom } = question.getBoundingClientRect();
    if (direction === 'up' && top < viewTop) {
      scrollTo(scroller.scrollTop - (viewTop - top) - 20);
      await wait(options.renderWaitMs);
    } else if (direction === 'down' && bottom > viewBottom && top > viewTop) {
      const distance = Math.min(bottom - viewBottom, top - viewTop);
      scrollTo(scroller.scrollTop + distance);
      await wait(options.renderWaitMs);
    }
    await waitUntil(
      () => pendingQuestions().length === 0 || mustStop,
      2 * (options.pictureLimitMs ?? 1000),
    );
  }

  // The page can grow while it draws, so keep going down until the last message on the
  // page has stayed the same a few times in a row.
  async function goToNewestMessage() {
    scrollTo(scroller.scrollHeight);
    await wait(options.renderWaitMs * 5);
    let lastId = null;
    let timesTheSame = 0;
    for (let tries = 0; tries < 20 && timesTheSame < 3 && !mustStop; tries += 1) {
      const heightBefore = scroller.scrollHeight;
      scrollTo(scroller.scrollHeight);
      await waitUntilDrawn();
      const id = visibleBlocks().at(-1)?.id;
      const isSame = id === lastId && scroller.scrollHeight === heightBefore;
      timesTheSame = isSame ? timesTheSame + 1 : 0;
      lastId = id;
    }
  }

  // Shows each unread message near the view, one at a time. When one is drawn it grows and
  // can push the others away, so moving on too soon would miss them.
  async function visitUnread(visits) {
    const findUnread = () => {
      const { viewTop, viewBottom } = viewEdges();
      const height = scroller.clientHeight;
      return visibleBlocks().find(
        ({ id, top, bottom }) =>
          copies.get(id)?.isFinished === false &&
          (visits.get(id) ?? 0) < 2 &&
          top < viewBottom + height &&
          bottom > viewTop - height,
      );
    };
    let unread = findUnread();
    while (unread && !mustStop) {
      visits.set(unread.id, (visits.get(unread.id) ?? 0) + 1);
      const [answer] = emptyAnswers(unread.block);
      const { top } = (answer ?? unread.block).getBoundingClientRect();
      const { viewTop } = viewEdges();
      scrollTo(scroller.scrollTop + top - viewTop - scroller.clientHeight * 0.4);
      await waitUntilDrawn();
      await waitForQuestions('down');
      copyVisibleBlocks();
      unread = findUnread();
    }
  }

  // The page can let go of older messages after we have read them. Then they have to load
  // again before a second look can start at the first one.
  async function goToOldestMessage() {
    const isThere = () => visibleBlocks()[0]?.id === order[0];
    for (let tries = 0; tries < 50 && !mustStop; tries += 1) {
      const heightBefore = scroller.scrollHeight;
      scrollTo(-scroller.scrollHeight);
      await waitUntilDrawn();
      const hasChanged = () => scroller.scrollHeight !== heightBefore;
      await waitUntil(
        () => isThere() || hasChanged() || mustStop,
        options.olderMessagesWaitMs,
      );
      if (isThere() || !hasChanged()) {
        return;
      }
    }
  }

  // Slow pictures and messages are usually ready the second time they come into view.
  async function goThroughAgain() {
    let stalls = 0;
    watched = new Map();
    answersWaitedFor = new Map();
    const visits = new Map();
    while (
      !mustStop &&
      stalls < 3 &&
      isIncomplete() &&
      performance.now() - startedAt < options.timeLimitMs
    ) {
      const topBefore = scroller.scrollTop;
      copyVisibleBlocks();
      scrollTo(topBefore + Math.max(scroller.clientHeight * 0.85, 200));
      await waitUntilDrawn();
      await waitForQuestions('down');
      copyVisibleBlocks();
      await visitUnread(visits);
      // The page can hold its position for a moment while it draws.
      stalls = scroller.scrollTop === topBefore ? stalls + 1 : 0;
    }
  }

  // True when only new messages are on screen, with none that we know close by. The newest
  // message is always on the page, so far away it says nothing about where we are.
  const hasLostTrack = (known) => {
    const { viewTop, viewBottom } = viewEdges();
    const height = scroller.clientHeight;
    const blocks = visibleBlocks();
    return (
      blocks.some(isInView) &&
      !blocks.some(
        ({ id, top, bottom }) =>
          known.includes(id) && top < viewBottom + height && bottom > viewTop - height,
      )
    );
  };

  // The way back to a message we know leads past the end of the lowest new one on screen,
  // which can be a very long answer.
  function distanceToNextBlock() {
    const { viewTop } = viewEdges();
    const lowest = visibleBlocks().filter(isInView).at(-1);
    const step = scroller.clientHeight * 0.6;
    return lowest ? Math.max(step, lowest.bottom - viewTop - step) : step;
  }

  // If the user clicks, types or scrolls, let them have the page back at once.
  let userTookOver = false;
  const letUserTakeOver = () => {
    userTookOver = true;
    mustStop = true;
  };
  const userEvents = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
  userEvents.forEach((name) =>
    window.addEventListener(name, letUserTakeOver, { passive: true }),
  );

  // The page can finish a message and take it away again between two of our looks. So copy
  // each message we know once more at the moment it is removed.
  const watcher = new window.MutationObserver((changes) => {
    changes
      .flatMap(({ removedNodes }) => [...removedNodes])
      .filter((node) => node.nodeType === window.Node.ELEMENT_NODE)
      .flatMap((node) => [node, ...node.querySelectorAll(layout.selector)])
      .filter((node) => node.matches(layout.selector))
      .forEach((block) => {
        const id = nameOf(block);
        if (copies.has(id)) {
          copyBlock(id, block);
        }
      });
  });
  watcher.observe(scroller, { childList: true, subtree: true });

  let reachedStart = false;
  let stuckSteps = 0;
  let blankSteps = 0;
  let hasRestarted = false;
  try {
    await goToNewestMessage();
    await waitForQuestions('up');
    order = [];
    copyVisibleBlocks();

    while (!mustStop && performance.now() - startedAt < options.timeLimitMs) {
      const topBefore = scroller.scrollTop;
      const heightBefore = scroller.scrollHeight;
      scrollTo(topBefore - Math.max(scroller.clientHeight * 0.85, 200));
      await waitUntilDrawn();

      // Blank space that never fills in means the page is not loading those messages.
      const isBlank = !visibleBlocks().some(isInView) && !seesTextBeforeChat();
      blankSteps = isBlank ? blankSteps + 1 : 0;
      if (blankSteps === 8) {
        break;
      }

      const known = [...order];
      // If the page jumped too far, step back down until we see a message we know.
      for (
        let tries = 0;
        tries < 8 && !mustStop && blankSteps === 0 && hasLostTrack(known);
        tries += 1
      ) {
        copyVisibleBlocks();
        scrollTo(scroller.scrollTop + distanceToNextBlock());
        await waitUntilDrawn();
      }
      // Copy before waiting too: showing a whole question can move its neighbours away.
      copyVisibleBlocks();
      await waitForQuestions('up');
      copyVisibleBlocks();
      reportProgress();

      if (hasLatePictures && !hasRestarted) {
        // We were too quick for this page. Start over, carefully this time.
        hasRestarted = true;
        watched = new Map();
        await goToNewestMessage();
        await waitForQuestions('up');
        copyVisibleBlocks();
        continue;
      }
      if (scroller.scrollTop < topBefore) {
        stuckSteps = 0;
        continue;
      }
      if (!isAtStart()) {
        // The page sometimes corrects its position while drawing. If it will not move
        // after several tries, stop and report the chat as incomplete.
        stuckSteps += 1;
        if (stuckSteps === 5) {
          break;
        }
        continue;
      }

      // We are at the top. Older messages may still be on their way.
      const moreArrived = await waitUntil(
        () => scroller.scrollHeight !== heightBefore || mustStop,
        options.olderMessagesWaitMs,
      );
      copyVisibleBlocks();
      if (!moreArrived) {
        reachedStart = blankSteps === 0;
        break;
      }
    }
    if (reachedStart) {
      // The newest message may have been slow to appear when we began.
      const newestBefore = order.at(-1);
      await goToNewestMessage();
      await waitForQuestions('up');
      copyVisibleBlocks();
      if (order.at(-1) !== newestBefore || isIncomplete()) {
        // Repeat as long as it helps.
        const countUnread = () =>
          order
            .map((id) => copies.get(id))
            .filter((copy) => !copy.isFinished || !copy.hasAnswer || !copy.hasQuestion)
            .length + openPairs().length;
        let unreadBefore = Infinity;
        for (let pass = 0; pass < 5 && isIncomplete() && !mustStop; pass += 1) {
          if (countUnread() >= unreadBefore) {
            break;
          }
          unreadBefore = countUnread();
          await goToOldestMessage();
          await goThroughAgain();
        }
      }
    }
  } catch (error) {
    finish(null);
    throw error;
  } finally {
    watcher.disconnect();
    userEvents.forEach((name) => window.removeEventListener(name, letUserTakeOver));
    if (!userTookOver && window.location.pathname === startPath) {
      scrollTo(countsFromBottom ? originalTop : scroller.scrollHeight - distanceFromEnd);
    }
  }

  return finish(createCapture(reachedStart));
}
