# 0009: Never mix two chats

**Context.** A handoff of one chat also held the last two exchanges of another one. ChatGPT does not load a new page when you click another chat. The address changes first, and the messages a moment later. It can also keep the old chat on the page, hidden. StudyBaton copied everything it found while a short chat was still loading. Test pages for these cases all gave mixed handoffs, most without a warning. We did not see the owner's page itself, so we do not know which case it was.

**Decision.**

- Each answer on the page names the chat it belongs to (`data-response-annotation-conversation`). Compare it with the address of the page. If only another chat is there, wait up to 4 seconds for the right one.
- Once an answer with the right id was seen, leave out all answers with a different one.
- Ignore messages that are hidden.
- For a short chat, start from an empty list again after it has finished loading.
- Stop when the address changes while reading.
- If no answer has the right id, read the chat but show a warning.

**Consequences.** We have not confirmed on the live page that this id is always the one in the address. If it is not, every chat would wait 4 seconds and show the warning, and we would notice at once. A question without an answer has no id and cannot be checked.
