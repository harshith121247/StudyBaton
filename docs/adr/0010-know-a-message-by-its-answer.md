# 0010: Know a message by the id of its answer

**Context.** After a refresh, a real chat of 23 questions gave three answers twice, and one exchange was missing. The repeats were at questions 3, 8 and 13. ChatGPT loads older messages in batches. A batch can begin with an answer whose question has not arrived. We believe the block has a temporary name until then, because a test page built that way gives the same repeats at the same places. StudyBaton knew blocks only by name, so it kept both.

**Decision.**

- Also remember each block by the id of its answer (`data-response-annotation-target`), which stays the same. When a known answer appears in a block with another name, join the two and keep the fuller copy.
- An answer without its question counts as unfinished, so the reader goes back for it.
- If a click or key press stops the reader before everything was found, read the chat again the next time the popup is opened. Before, the unfinished result was shown again.

**Consequences.** We did not see for certain why one exchange was missing. The two causes we know of, repeated blocks and a reading stopped by a click, are both handled. In 120 random simulated chats, most with half-loaded batches, all messages were complete, in order and without repeats.
