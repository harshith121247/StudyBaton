# 0002: Read the chat from the page, by scrolling through it

**Context.** ChatGPT keeps only part of a long chat on the page and loads the rest while you scroll. Copying the page once would silently lose older messages. ChatGPT also has several page layouts in use at the same time.

**Options.** Copy only what is visible; call ChatGPT's private address for chat data; or scroll through the chat and copy as it appears.

**Decision.** Scroll from the newest message to the oldest, copy each block, then return the page to where it was. Stop at once if the user clicks, types or scrolls. Private site addresses stay off limits (CLAUDE.md section 5). This needs the `scripting` permission, approved by the owner on 25 December 2026. With `activeTab`, it only works on the tab where the user clicked the icon.

**Exception.** The signed-out page keeps the whole chat on the page, and jumps back to the end when code scrolls it (seen on the live site, 26 December 2026). When nothing is missing there, we copy it without scrolling.

**Slow pictures (26 December 2026).** A real chat full of screenshots gave 68 messages once and 64 the next time. Pictures and some messages appear later than the text around them. So we wait for them, keep the fullest copy, compare the space between messages with the chat's usual spacing, and go through the chat a second time if anything still looks unfinished. Waiting for a question starts only when the question itself is on screen, because its pictures load only then.

**Consequences.** Long chats take some seconds, and the page visibly moves. On a very slow connection, older messages may arrive after we stop waiting (5 seconds), so the popup lists the messages from the first one for the user to check. The layouts are listed in `extension/sites/chatgpt.js`; a new ChatGPT design means updating that file.
