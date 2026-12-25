# Chat Converter

A Chrome extension that turns a ChatGPT study chat into a handoff you can continue in Claude.

**Status:** Phase 0. The popup tells you whether the current tab is a ChatGPT chat. The full plan is in [ROADMAP.md](ROADMAP.md).

## Try it

1. Open `chrome://extensions` in Chrome.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the `extension` folder.
4. Open a ChatGPT chat, click the puzzle icon in the toolbar, then **Chat Converter**.

After changing the code, press the reload icon on the extension's card.

## Work on it

Needs Node 22.13 or newer.

```
npm install      # once, installs the checking tools
npm test         # run the tests
npm run check    # lint, formatting and tests; must pass before a commit
npm run format   # fix formatting
```
