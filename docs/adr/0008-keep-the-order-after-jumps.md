# 0008: Keep the order when the page jumps

**Context.** In a real chat with 23 questions, the last third of the chat came before its beginning in the handoff. The problem report showed two gaps, after blocks 8 and 22.

ChatGPT keeps the newest message on the page all the time, even when you are far away from it. While reading, the page jumped so far that no other known message was in view. StudyBaton saw the newest message, took it for a neighbour, and put all older messages directly above it. A test page with a pinned newest message and one jump gives the same order and the same two gaps.

**Decision.**

- Two messages more than 1,500 pixels apart are never neighbours.
- Never put a message between two others that were seen directly next to each other.
- If new messages have no known one close by, place them by the direction we asked the page to scroll: directly above what was last on screen when going up, directly below it when going down.
- After a jump, go back down until a message we know is close by. The pinned one does not count.
- When going through the chat again, stop at each unread message, and repeat as long as that finds something.
- Copy each message once more at the moment the page removes it, because an answer can be finished and removed between two looks.

**Consequences.** The pinned message also looked like a large gap at every step, which cost up to 1.5 seconds each time. On the test page with long answers, reading went from 110 to 39 seconds. In the last run, 150 random simulated chats, most with a pinned message and half with a jump, were all complete and in order.

The same tests showed that a short chat that fits on the screen was copied at once, even while messages were still loading. The reader now waits until nothing has changed for about half a second.
