# 0007: Notice when an answer is missing

**Context.** ChatGPT keeps a question and its answer in one block. StudyBaton only checked that the question had loaded. In a real chat, a long first answer was missing from the handoff, and nothing said so. We could not see that page itself, but an answer that is drawn a moment after its question gives the same result on a test page.

**Decision.**

- While reading, wait a moment for an answer that has not been drawn, and go back for it at the end.
- If a block has words that are not marked as an answer, use them as the answer. After the last question, do not: those words can be a notice about the limit.
- If there is still no answer, write `[No answer was found here]` in its place, show a warning, and add the block to the problem report with its words hidden.

**Consequences.** Some questions really have no answer, for example when it was stopped before it began. Those chats now show a warning and take longer to read, because the reader goes through the chat a second time.

**Update, same day.** A problem report from a real chat showed the cause. ChatGPT first adds an empty box for an answer (`data-dil-response`) and a script draws the words into it shortly after. Checking that the box exists is not enough. The reader now stops at each answer on screen until it has words, for up to 6 seconds. On a test page built from that report, with words arriving after 0.3 to 3 seconds, 0.5.2 lost 14 of 16 answers and 0.5.3 read all of them, but took 35 seconds instead of 11.

**Update, 28 December 2026.** Waiting was not enough. With 0.5.3, a report from the same chat showed the same three answers still empty after 6 seconds. We do not know why yet. The words may be in a shadow root, a closed-off part of the page that normal copying skips, or ChatGPT may not be showing them at all. The reader now also reads shadow roots, using Chrome's `chrome.dom` for closed ones, which needs no new permission. For an answer that is still empty, the problem report now gives its size and whether it has a shadow root. This tells the two cases apart.

**Result.** With 0.5.4, the three answers from that chat were read, so their words were in shadow roots. One question really has no answer on the page.

The same chat still showed "Some messages in the middle of the chat may be missing". That warning used to stay on whenever two views of the page did not overlap, even if the messages in between were read later. From 0.5.5, it appears only if two neighbours in our list were never seen next to each other, or had a large space between them. The reader first goes back to look. The problem report now describes each gap.

**Correction.** The warning was not a false alarm. The messages were in the wrong order. See [ADR 0008](0008-keep-the-order-after-jumps.md).
