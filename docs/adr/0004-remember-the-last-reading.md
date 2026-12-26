# 0004: Remember the last reading inside the ChatGPT tab

**Context.** Reading a long chat takes minutes, but Chrome closes a popup as soon as the user clicks elsewhere.

**Decision.** The reading runs in the ChatGPT tab and keeps its result there, in the extension's own separate space that the page cannot see. A reopened popup joins a reading that is still running, or reuses a complete one if the visible messages have not changed. **Read the chat again** starts over.

**Consequences.** No storage permission is needed, and the copy disappears when the tab is closed or refreshed. If a new message is out of view, the old result can be shown, so the button is always there.
