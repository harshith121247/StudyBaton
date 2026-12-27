# 0007: Notice when an answer is missing

**Context.** ChatGPT keeps a question and its answer in one block. StudyBaton only checked that the question had loaded. In a real chat, a long first answer was missing from the handoff, and nothing said so. We could not see that page itself, but an answer that is drawn a moment after its question gives the same result on a test page.

**Decision.**

- While reading, wait a moment for an answer that has not been drawn, and go back for it at the end.
- If a block has words that are not marked as an answer, use them as the answer. After the last question, do not: those words can be a notice about the limit.
- If there is still no answer, write `[No answer was found here]` in its place, show a warning, and add the block to the problem report with its words hidden.

**Consequences.** Some questions really have no answer, for example when it was stopped before it began. Those chats now show a warning and take longer to read, because the reader goes through the chat a second time.
