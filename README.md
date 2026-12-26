# StudyBaton

You are studying with ChatGPT, the free limit runs out, and Claude knows nothing about your chat. StudyBaton is a Chrome extension that reads the chat you have open so you can carry on in Claude.

**Status:** in development. It reads a ChatGPT chat, opens Claude and fills in the message box for you. Next comes testing in real study sessions. The full plan is in [ROADMAP.md](ROADMAP.md).

## What works now

- Reads long chats from start to end by scrolling through them for you
- Keeps code, tables, lists and maths readable
- Notes the names of attached files and screenshots (not the files themselves)
- Warns you when something could not be read

- Writes a handoff for Claude: what you are finishing, the old chat, and what to do first
- Compact size shortens older answers but keeps all your questions and the latest messages
- Opens a new Claude chat with the text filled in. You check it and press Send
- Copy and Download, in case you prefer to do it yourself

## Privacy

There is no server, account or tracking. StudyBaton reads ChatGPT only when you click its icon. The chat goes nowhere except the Claude tab you ask for, and nothing is sent until you press Send.

## Try it

1. Download this repository.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the `extension` folder.
4. Open a ChatGPT chat, then click **StudyBaton** under the puzzle icon.
5. Leave the page alone while it reads. Long chats can take a few minutes.
6. Click **Continue in Claude**. When the message box is filled in, attach any slides you still need and press Send.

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
