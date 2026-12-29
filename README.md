<img src="docs/images/icon.svg" alt="" width="64" />

# StudyBaton

You are studying with ChatGPT, the free limit runs out, and Claude or Gemini knows nothing about your chat. StudyBaton is a Chrome extension that carries the chat over. One click opens the one you choose with a study handoff already in the message box, so you carry on from where you stopped.

<p>
  <img src="docs/images/popup-light.png" alt="The StudyBaton popup: 16 messages found, a box for what you want to finish, a choice between Claude and Gemini, and a Continue in Claude button" width="340" />
  <img src="docs/images/popup-dark.png" alt="The same popup in dark mode" width="340" />
</p>

_The chat in these pictures is made up._ Watch the [47-second demo](docs/demo.mp4).

**Status:** version 1.1. ChatGPT to Claude works from start to finish, and was used in five real study sessions, recorded in the [study log](docs/study-log.md). ChatGPT to Gemini was added in 1.1 and works on a real chat.

## What it does

- Reads the whole chat, including long ones that ChatGPT loads a piece at a time
- Keeps code, tables, lists and maths readable
- Writes a handoff that asks Claude or Gemini to list what you covered, what you seem to find hard, and the next step
- Shortens older answers in Compact size, but keeps all your questions and the latest messages
- Marks everything it shortens, and warns you when something could not be read
- Fills in the message box of Claude or Gemini. You check it and press Send

Pictures, slides and PDFs are not copied. The new chat gets their names, and you attach the ones you still need.

## Try it

1. Download this repository.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the `extension` folder.
4. Open a ChatGPT chat, then click **StudyBaton** under the puzzle icon.
5. Leave the page alone while it reads. Long chats can take a minute or more.
6. Choose Claude or Gemini, then click **Continue**. When the message box is filled in, attach any slides you still need and press Send.

After changing the code, press the reload icon on the extension's card and refresh the ChatGPT tab.

## Privacy

There is no server, account or tracking. StudyBaton reads ChatGPT only when you click its icon. The chat goes nowhere except the Claude or Gemini tab you ask for, and nothing is sent until you press Send.

It asks Chrome for four things: the tab you click on (`activeTab`), running its reader there (`scripting`), keeping the handoff until the new chat is ready and remembering whether you chose Claude or Gemini (`storage`), and filling in the box on `claude.ai` and `gemini.google.com`.

## How it works

```
ChatGPT tab → scroll and copy → messages → clean → shorten → handoff → message box of Claude or Gemini
```

The hard parts:

- **Long chats are never fully on the page.** ChatGPT removes messages that are off screen. The reader scrolls from the newest message to the oldest, copies each one while it is visible, and checks the empty space between them to notice any it missed. ([ADR 0002](docs/adr/0002-read-the-page-by-scrolling.md))
- **Pictures appear later than text.** The reader starts quickly. If a picture turns up after it moved on, it starts over at a careful pace. ([ADR 0006](docs/adr/0006-start-quickly-then-be-careful.md))
- **Claude and Gemini have no official way to receive a long message.** The text is pasted into the box, with the clipboard as a backup. ([ADR 0005](docs/adr/0005-fill-claude-by-pasting.md), [ADR 0012](docs/adr/0012-choose-claude-or-gemini.md))

It is plain JavaScript with no build step, and the extension uses no outside libraries.

## Work on it

Needs Node 22.13 or newer.

```
npm install      # once, installs the checking tools
npm test         # run the tests
npm run check    # lint, formatting and tests; must pass before a commit
npm run format   # fix formatting
```

The plan is in [ROADMAP.md](ROADMAP.md), the project's rules and layout are in [CLAUDE.md](CLAUDE.md), and all design decisions are in [docs/adr](docs/adr).

StudyBaton is an independent project. It is not made or endorsed by OpenAI or Anthropic.
