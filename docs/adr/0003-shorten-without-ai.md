# 0003: Shorten the chat by rules, not with AI

**Context.** A long study chat can be tens of thousands of words, which uses up much of Claude's free limit. StudyBaton has no server or API key, so version 1 cannot ask an AI for a summary.

**Decision.** Compact mode keeps every question, because questions show what the student was thinking. It keeps the last 6 messages word for word. Older answers share the space that is left: short ones stay whole, long ones keep their beginning. A cut is always marked, never splits a code block, and lists the headings that were removed. The target is 30,000 characters, about 5,000 words. Only in extremely long chats are the oldest answers left out completely.

**Consequences.** Nothing leaves the browser and the result is the same every time. Details in the middle or at the end of older answers can be lost, so Full mode is one click away. We ask Claude to find weak spots in its first reply instead of guessing them. Phase 5 can compare this with an AI summary.
