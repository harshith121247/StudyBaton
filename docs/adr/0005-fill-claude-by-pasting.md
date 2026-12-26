# 0005: Fill in Claude by pasting, and never press Send

**Context.** Claude has no official way to receive a long prepared message. An address such as `claude.ai/new?q=…` would put the whole chat into a web address, which is limited in length and is saved in the browser history. Writing into the page's HTML directly can confuse Claude's editor.

**Decision.** Open a new Claude tab and send a paste event with the text to the message box. This is what happens when a person pastes, so Claude decides for itself whether long text stays in the box or becomes an attachment. Paste only once the box has stopped changing, and never a second time. The user presses Send.

The handoff waits in `chrome.storage.session`, which is in memory only. It is deleted once used, when the tab closes, or after 15 minutes. While signed out, it waits for the user to sign in. The text is also copied to the clipboard before Claude opens, so the user can paste it if filling fails.

**Permissions.** `storage` keeps the waiting handoff. Access to `https://claude.ai/*` is needed to fill the box. Both are on the list in CLAUDE.md section 5. StudyBaton still cannot read other sites, and it reads ChatGPT only when its icon is clicked.

**Consequences.** Whatever was on the clipboard is replaced. If Claude renames its message box, `extension/sites/claude.js` needs an update; until then the notice tells the user to paste. Tests use a local page with the same kind of editor, because automated tests must not contact Claude.
