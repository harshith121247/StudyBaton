# 0012: Choose Claude or Gemini

**Context.** The owner wants to continue a ChatGPT chat in Gemini as well. Gemini has no official way to receive a long message either. On the real page, with made-up text and nothing sent, its message box (a Quill editor) took a pasted text of 70,000 characters without losing any. A Compact handoff has about 30,000.

**Decision.**

- Fill in Gemini the same way as Claude (ADR 0005). `fill-chat.js` works for both, and the user still presses Send.
- Describe each site in its own file, `sites/claude.js` and `sites/gemini.js`, and list them in `sites/destinations.js`.
- The popup asks "Continue in" and remembers the last choice in `chrome.storage.local`. Only the name of the site is kept, never anything from a chat.
- Each waiting handoff names its site, so it is never pasted into the other one.

**Permissions.** This adds access to `https://gemini.google.com/*`. The owner approved it on 29 December 2026. It is used only to paste the handoff and show a small message. A test checks that the manifest allows exactly the sites in the list.

**Consequences.** Signing in to Google happens on `accounts.google.com`, which StudyBaton cannot see, so it shows no message there. It fills in the text when the tab returns to Gemini within 15 minutes. If Gemini changes its message box, `sites/gemini.js` needs an update; until then the notice tells the user to paste. Reading a Gemini chat is not part of this.
