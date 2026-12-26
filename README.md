# StudyBaton

You are studying with ChatGPT, the free limit runs out, and Claude knows nothing about your chat. StudyBaton is a Chrome extension that reads the chat you have open so you can carry on in Claude.

**Status:** in development. It turns a ChatGPT chat into text you can paste into Claude. Opening Claude for you comes next. The full plan is in [ROADMAP.md](ROADMAP.md).

## What works now

- Reads long chats from start to end by scrolling through them for you
- Keeps code, tables, lists and maths readable
- Notes the names of attached files and screenshots (not the files themselves)
- Warns you when something could not be read

- Writes a handoff for Claude: what you are finishing, the old chat, and what to do first
- Compact size shortens older answers but keeps all your questions and the latest messages
- Copy it, or download it as a file

## Privacy

Your chat stays in your browser. There is no server, account or tracking. StudyBaton reads a page only when you click its icon.

## Try it

1. Download this repository.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the `extension` folder.
4. Open a ChatGPT chat, then click **StudyBaton** under the puzzle icon.
5. Leave the page alone while it reads. Long chats can take a few minutes.
6. Click **Copy for Claude**, then paste it into a new Claude chat. Attach any slides you still need.

After changing the code, press the reload icon on the extension's card and refresh the ChatGPT tab.

## Work on it

Needs Node 22.13 or newer.

```
npm install      # once, installs the checking tools
npm test         # run the tests
npm run check    # lint, formatting and tests; must pass before a commit
npm run format   # fix formatting
```

The project's rules and layout are in [CLAUDE.md](CLAUDE.md). Design decisions are in [docs/adr](docs/adr).

StudyBaton is an independent project. It is not made or endorsed by OpenAI or Anthropic.
