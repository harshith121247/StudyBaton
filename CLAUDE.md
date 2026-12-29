# CLAUDE.md

Guidance for Claude (and humans) working in this repository. Read this file fully before
making changes. The phased plan lives in `ROADMAP.md`; the current phase is the only scope
you work in unless told otherwise.

---

## 1. What we are building

**StudyBaton**: a Chrome extension for students. When the ChatGPT free
limit runs out in the middle of studying, one click turns the open chat into a compact
"study handoff" and opens Claude or Gemini with it filled in, so studying continues where it
stopped.

**v1 target:** ChatGPT → Claude, on a laptop, in Chrome. It runs entirely in the browser: no
server, no account, no API key, no cost. AI summaries are optional and come after v1.

**Not in v1:** other AI sites, the reverse direction, mobile, copying attached files across
(the user re-attaches their PPT; we remind them).

---

## 2. Workflow rules for Claude

1. **Work one roadmap phase at a time.** Do not start the next phase, or pull work forward,
   without explicit approval. If a later phase affects the current design, note it in the
   summary instead of building it.
2. **Plan before coding.** Each phase starts with one plan: files, key decisions, tests, open
   questions. Once approved, build the whole phase without stopping for small confirmations.
3. **A phase is done only when** its exit criteria in `ROADMAP.md` pass and `npm run check`
   is green.
4. **Never weaken a privacy or safety rule** (§5) to make something work. Ask instead.
5. **Record decisions.** Any non-obvious choice gets a short ADR in `docs/adr/NNNN-title.md`
   (context, decision, consequences).
6. **Keep this file current.** When a convention changes, update CLAUDE.md in the same commit.
7. **Do not add dependencies casually.** Prefer the browser and Node built-ins. The shipped
   extension has zero runtime dependencies.
8. **Always end with a plain-English summary** covering:
   1. **What you built**: which files were added or changed.
   2. **What it does and how it connects**: its job in plain words, what calls it, what it calls.
   3. **How to verify it**: exact commands or clicks, and what the owner should see.

### Working agreement

The owner wants Claude to write the code, and wants to clearly understand what was done.

- **Claude writes all the code.** Do not set exercises or hand coding steps to the owner.
- **After every phase, explain it in easy words.** This is required before a phase counts as
  done. Write for someone who knows only a little JavaScript: short sentences, everyday
  comparisons, and any technical word explained the first time it is used. Cover:
  1. What was done in this phase.
  2. What the extension can do now that it could not do before.
  3. How it works, step by step, in plain words.
  4. How the owner can try it, and what they should see.
  5. Anything that does not work yet, and what comes next.
- **Save a short version in §10**, so there is one place to read the whole story.
- **Ask the owner only for what Claude cannot do**, such as trying the extension on a real
  chat, or a decision that is theirs.
- **Prefer clear code over clever code**, so the owner can still read it later.

### Version control

- **Commit after every completed and tested step**, using Conventional Commits:
  `type(scope): summary` (e.g. `feat(parser): read code blocks from ChatGPT messages`).
- **Never commit** broken code, failing tests, API keys, or real personal chats.
- `main` always works. Each phase is built on `phase/<n>-<short-name>` and merged when its
  exit criteria pass.
- Push when the owner confirms, and at the end of a phase. Never force-push `main`.

---

## 3. Tech stack

| Concern       | Choice                                                     | Why                                         |
| ------------- | ---------------------------------------------------------- | ------------------------------------------- |
| Language      | Plain JavaScript (ES modules) with JSDoc types             | Easy to read; no compile step               |
| Extension     | Chrome Manifest V3                                         | Current Chrome extension format             |
| UI            | HTML + CSS + JavaScript popup, no framework                | One small screen does not need React        |
| Build         | None: load `extension/` directly into Chrome               | Edit, reload, see the result                |
| Storage       | `chrome.storage.session` for handoffs, `local` for options | Handoffs clear when the browser closes      |
| Tests         | Node's built-in test runner + `jsdom` (dev only)           | Parser can be tested without opening Chrome |
| Lint / format | ESLint + Prettier (dev only)                               | Catches common mistakes early               |

Use the current Node LTS and pin dev dependency versions. Move to TypeScript only if the
owner asks.

---

## 4. Repository layout

```
extension/
  manifest.json          Name, permissions, entry points
  icons/                 PNG icons, made from docs/images/icon.svg
  popup/                 popup.html, popup.css, popup.js (the only UI)
  background.js          Service worker: opens the chosen chat and fills in the handoff
  page/
    collect-chat.js      Runs inside the ChatGPT page: scrolls and copies the messages
    fill-chat.js         Runs inside the Claude or Gemini page: pastes the handoff, never sends
    show-notice.js       Runs inside the same page: a small message in the corner
  sites/
    chatgpt.js           ChatGPT selectors + HTML → Conversation
    html-to-markdown.js  Web page HTML → readable text, shared by all sites
    problem-report.js    Describes unreadable parts of a page with all words hidden
    claude.js            Claude selectors + address for a new chat
    gemini.js            Gemini selectors + address for a new chat
    destinations.js      The list of chats a handoff can go to
  core/                  Pure logic: no DOM, no chrome.* calls
    conversation.js      The Conversation shape, counts and previews
    errors.js            Expected problems, with a code the popup explains
    clean.js             Removes leftovers and normalises text
    compact.js           Trims a chat to a size budget
    handoff.js           Conversation → final handoff text
    pending.js           A handoff waiting for its new chat, and the words of the notice
tests/                   Mirrors extension/
fixtures/                Made-up or anonymised chat pages (HTML)
docs/adr/                Decision records
docs/study-log.md        Real study sessions and the problems they showed
docs/demo-script.md      Plan for the demo video
docs/demo.mp4            The demo video, 47 seconds
docs/manual-test.md      Checks to do by hand, and their results
```

**Dependency direction:** `popup` and `background` → `sites` → `core`. `core` imports nothing
outside `core`.

---

## 5. Architecture rules (non-negotiable)

### Data flow

```
ChatGPT tab → copy chat HTML → parse → Conversation → clean → compact → handoff text
                                                                            ↓
                                          user checks it → message box filled → user presses Send
```

- **Everything goes through one shape.** Each site parser returns a `Conversation`; nothing
  after it knows which site it came from. This is what makes adding Gemini easy later.

  ```js
  /**
   * @typedef {{ role: 'user' | 'assistant', text: string, files?: string[] }} Message
   * @typedef {{
   *   source: 'chatgpt',
   *   title: string,
   *   messages: Message[],
   *   attachments: string[],
   *   warnings: string[],
   *   problemReport: string
   * }} Conversation
   */
  ```

- **Site-specific selectors live only in `sites/`.** When ChatGPT changes its page, exactly
  one file needs fixing.
- **Injected code only collects or fills.** It scrolls and copies HTML out, or puts text in. It
  cannot import anything. Parsing happens in our own code (ADR 0002).
- **ChatGPT has several page layouts at once**, listed in `LAYOUTS` in `sites/chatgpt.js`.
  Support all of them until one is clearly gone.
- **Never lose content silently.** If messages look missing (long chats may not be fully
  loaded on the page) or something can't be read, add a warning and show it.
- **Always leave a way out.** Copy and Download must work even if filling Claude fails.

### Handoff rules

- A handoff contains: a short instruction to Claude, subject/title, files to re-attach, the
  goal the user typed (optional), earlier chat (trimmed), and the most recent messages word
  for word.
- **Two modes.** _Full_ sends every message. _Compact_ keeps the latest messages whole and
  trims older assistant answers first; user questions are kept longest.
- Trimmed parts are marked in the text (`[older answer shortened]`), so Claude and the
  student know something is missing.
- Without AI we do not claim to detect "weak topics". The handoff asks Claude to list covered
  topics, likely weak spots and next steps in its first reply.
- The size budget and number of recent messages are named constants in one place.
- Sizes shown to the user are labelled as estimates.

### Privacy and safety

- **Chats never leave the browser**, except into the Claude or Gemini tab the user asked for. No
  analytics, no logging of chat content.
- **The user starts every action, and the user presses Send.** Never auto-send, never run in
  the background, never collect chats in bulk.
- **Smallest permissions possible:** `activeTab`, `scripting`, `storage`, and host access to
  Claude and Gemini only. A new permission needs an ADR and the owner's approval.
- **Treat chat content as untrusted text.** Show it with `textContent`, never `innerHTML`.
  Never run code found in a chat.
- **Mark the old chat as quoted history** in the handoff, so Claude treats it as background
  rather than new instructions.
- Never read cookies, tokens or passwords, and never call a site's private API.

---

## 6. Code conventions

- `const` by default, `let` when needed, never `var`. `async/await` over `.then()` chains.
- Small functions with one job and full-word names (`trimOlderAnswers`, not `toa`).
- Files are kebab-case, functions and variables camelCase, constants UPPER_SNAKE_CASE.
- `core/` functions are pure: same input, same output, no page access.
- Exported functions have a short JSDoc comment with types. Other comments explain _why_.
- **Errors:** expected failures have a `code` and a message a student can act on:
  `not_a_chat_page`, `no_messages_found`, `page_layout_changed`, `claude_not_ready`.
  Never fail silently.

### UI

- One popup, one main action: **Continue in Claude** (or Gemini, if chosen). Copy and Download are secondary.
- Show what was found before sending: message count, estimated size, warnings, preview.
- Plain words on screen ("Couldn't read this chat"), never technical errors.
- Calm and simple: neutral colours, one accent for the main button, system font, thin
  borders. No gradients, glows or emoji.
- Works by keyboard, has visible focus, readable contrast, and supports light and dark mode.
- Colours and spacing are CSS variables at the top of `popup.css`.

---

## 7. Testing standards

| Level   | What                                                                                      |
| ------- | ----------------------------------------------------------------------------------------- |
| Unit    | `core/`: cleaning, trimming, handoff text, size budget                                    |
| Fixture | `sites/chatgpt.js` against saved pages: text, code, lists, tables, maths, images, empty   |
| Manual  | Real ChatGPT → Claude run using the checklist in `docs/manual-test.md`, before each merge |

- Automated tests never contact ChatGPT or Claude.
- Every bug starts with a failing test. Every page-layout break adds a new fixture first.
- Fixtures contain no real names, emails or private chats.
- Must always be tested: latest messages survive trimming unchanged, message order is kept,
  and trimmed text is always marked.

---

## 8. Commands

Update this section whenever commands change. These exist once Phase 0 is done.

```
npm install          # dev tools only
npm test             # all tests
npm run check        # lint + format check + tests (must pass before a commit)
npm run format       # fix formatting
```

**Load the extension:** open `chrome://extensions` → turn on Developer mode → Load unpacked →
choose `extension/`. After a code change, press the reload icon on its card and refresh the
ChatGPT tab.

---

## 9. Definition of done

- [ ] Scope matches the current roadmap phase.
- [ ] `npm run check` is green, and new logic has tests.
- [ ] Tried by hand in Chrome.
- [ ] No new permissions, network calls or runtime dependencies without approval.
- [ ] Phase explained to the owner in easy words, and a short version added to §10.
- [ ] CLAUDE.md, ADRs and ROADMAP.md status updated where needed.
- [ ] Plain-English summary delivered (§2.8).
- [ ] Committed with a Conventional Commit message; no secrets, no private chats.

---

## 10. Phase summaries (easy words)

Add a short entry here at the end of every phase.

### Phase 0: Setup & hello extension

- **What was done:** we made the empty "house" for the project and a small extension with a
  popup, the little window that opens when you click its icon.
- **What it can do now:** it tells you whether the tab you are on is a ChatGPT chat.
- **How it works:** when you click the icon, the popup asks Chrome for the tab's address.
  ChatGPT chat addresses look like `chatgpt.com/c/abc123`, so it checks for that pattern and
  shows the matching message.
- **Not yet:** it does not read any messages. That is Phase 1.

### Phase 1: Read the ChatGPT chat

- **What was done:** we taught the extension to read the conversation, not just the address.
- **What it can do now:** it lists every message in the popup, says who wrote each one, shows
  the names of attached files it can find, and warns you if something seems to be missing.
- **How it works:** ChatGPT shows only part of a long chat at a time, like a book open at one
  page. The extension flips back through the pages by scrolling up, copies each one, and then
  returns to where you were. After that it sorts the copies into "You" and "ChatGPT" and turns
  tables, code and maths into plain text.
- **Problems we fixed on the way:** a real chat full of screenshots first gave 15 unreadable
  messages. Pictures load later than text, and questions about a quoted part of the chat are
  stored in a different place. StudyBaton now waits for pictures and reads quotes too.
- **Tested:** on the owner's own chat (68 messages, 32 files, all read, 26 December 2026), on
  saved pages of all three ChatGPT layouts, and on hundreds of random simulated chats.
  **Not tested:** a real PPT or PDF attachment.
- **Not yet:** it only shows the chat. Making the text for Claude is Phase 2.

### Phase 2: Build the study handoff

- **What was done:** we taught StudyBaton to write a "handover note" for Claude, like the note
  one teacher leaves for the next.
- **What it can do now:** you can type what you want to finish, choose Compact or Full, and
  copy or download the note. The popup shows exactly what Claude will get.
- **How it works:** the note starts by asking Claude to take over as your tutor. Then come some
  rules, and then the old chat. Compact keeps all your questions and the last 6 messages, and
  shortens older long answers. Every cut is marked and lists the topics that were removed.
- **Tested:** the owner pasted a real handoff into Claude and it picked up the study session
  correctly (26 December 2026).
- **Reopening is instant:** the result stays in the ChatGPT tab until you refresh or close it.
- **Not yet:** you still paste it into Claude yourself, and pictures are not included, only
  their names. Opening Claude with one click is Phase 3.

### Phase 3: Continue in Claude

- **What was done:** we connected the two sites. One button now carries your chat to Claude.
- **What it can do now:** click **Continue in Claude**, and a new Claude tab opens with your
  chat already in the message box. You check it and press Send.
- **How it works:** the popup closes when a new tab opens, so it hands the note to a helper in
  the background, like giving a parcel to a courier. The courier waits until Claude's message
  box is ready and pastes the note in. If you are signed out, it waits until you sign in.
- **If it goes wrong:** the note is also copied, and a small message tells you to paste it.
- **Safety:** it never presses Send. The waiting note is deleted after use or after 15 minutes.
- **Tested:** the owner used it on a real chat with the real Claude site, and it worked
  (27 December 2026).
- **Not yet:** pictures still have to be attached by hand.

### Phase 4: Real study use & polish

- **What was done:** we used StudyBaton in real studying and fixed what broke. It also reads faster, has its own icon, and has a proper front page on GitHub with pictures.
- **What it can do now:** it reads most chats about 40% faster and shows how many messages it has read so far.
- **How it works:** before, it paused at every question in case a picture was still loading. Now it walks quickly, like someone flipping through a notebook. If it notices that a picture turned up after it moved on, it goes back and reads slowly.
- **Also done:** a 47-second demo video, and the manual checklist on test pages. The checklist found that a long file name could be cut to its last few letters. That is fixed.
- **A real PDF chat found a bug:** ChatGPT's first answer was missing and nothing said so. StudyBaton now waits for answers, goes back for them, and warns you if one is not there.
- **Another real chat found more:** three answers came through empty, because ChatGPT now keeps some answers in a closed-off part of the page that normal copying skips. StudyBaton now reads those parts too.
- **The same chat came out in the wrong order:** ChatGPT keeps the newest message on the page all the time, and StudyBaton used it to work out where it was. It is like finding your place in a book by a bookmark stuck on the last page. It now only trusts messages that are close by. This also makes reading faster.
- **A short chat had parts of another chat in it:** when you click another chat, ChatGPT swaps the messages without loading a new page, and the old ones can still be there for a moment. Each answer carries the id of its chat, like a name tag, so StudyBaton now checks the tag before it copies.
- **Some answers came twice after a refresh:** ChatGPT loads older messages in batches, and a batch can start with an answer whose question is still on its way. That block gets a new name later, like a parcel that is relabelled, so StudyBaton counted it twice. It now looks at the id of the answer, which stays the same.
- **One exchange was missing after closing and opening the popup:** a normal reading was fine. StudyBaton remembered the unfinished result and showed it again, like handing in the same page with a line missing. Now, if it knows something is missing, it reads the chat once more from the start.
- **Study sessions:** all five are done. They are recorded in `docs/study-log.md`.
- **Released:** version 1.0.0, on 29 December 2026. The owner also tested it with a real PPT.
- **Not yet:** pictures and files are not copied, only their names. If ChatGPT changes its page, StudyBaton may need a fix. AI summaries are Phase 5, which is optional.

### Phase 6: More directions (in progress)

- **What was done:** we added Gemini as a second place to continue.
- **What it can do now:** the popup asks "Continue in: Claude or Gemini". It remembers your last choice.
- **How it works:** the courier from Phase 3 now has two addresses in its book. You pick one, and it delivers the same note there. Each parcel has its address on it, so it can never go to the wrong place.
- **New permission:** StudyBaton may now fill in `gemini.google.com`. The owner approved this.
- **Tested:** on test pages in Chrome. The owner used it on a real chat with both Gemini and Claude, and both worked (29 December 2026).
- **Not yet:** reading chats from Gemini or Claude.
