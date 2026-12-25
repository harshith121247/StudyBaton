# CLAUDE.md

Guidance for Claude (and humans) working in this repository. Read this file fully before
making changes. The phased plan lives in `ROADMAP.md`; the current phase is the only scope
you work in unless told otherwise.

---

## 1. What we are building

**Chat Converter** (working name): a Chrome extension for students. When the ChatGPT free
limit runs out in the middle of studying, one click turns the open chat into a compact
"study handoff" and opens Claude with it filled in, so studying continues where it stopped.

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

### Teaching agreement

The owner knows some JavaScript and is building this to learn. Working code they can't
explain is not a finished result.

- **Explain simply first.** Every plan opens with what the phase builds and why, in everyday
  language. Technical details come after.
- **Introduce new ideas before using them.** The first time a concept appears (content
  script, message passing, promises, DOM selectors), explain it in 2–4 sentences with a tiny
  example, then show where it is used in our code.
- **Build in small steps.** Each step is one idea and ends with something the owner can run
  and see.
- **Prefer clear code over clever code.** No dense one-liners, no pattern that needs a
  paragraph to justify.
- **Leave one small exercise per phase** (e.g. "add a word count to the preview"). Offer
  hints first and the answer only when asked.
- **When something breaks,** show how to find the cause (console, DevTools, the failing
  test) before giving the fix.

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
| Language      | Plain JavaScript (ES modules) with JSDoc types             | Matches the owner's level; no compile step  |
| Extension     | Chrome Manifest V3                                         | Current Chrome extension format             |
| UI            | HTML + CSS + JavaScript popup, no framework                | One small screen does not need React        |
| Build         | None: load `extension/` directly into Chrome               | Edit, reload, see the result                |
| Storage       | `chrome.storage.session` for handoffs, `local` for options | Handoffs clear when the browser closes      |
| Tests         | Node's built-in test runner + `linkedom` (dev only)        | Parser can be tested without opening Chrome |
| Lint / format | ESLint + Prettier (dev only)                               | Catches common mistakes early               |

Use the current Node LTS and pin dev dependency versions. Move to TypeScript only if the
owner asks.

---

## 4. Repository layout

```
extension/
  manifest.json          Name, permissions, entry points
  popup/                 popup.html, popup.css, popup.js (the only UI)
  background.js          Service worker: opens Claude and fills in the handoff
  page/                  Small functions injected into ChatGPT and Claude pages
  sites/
    chatgpt.js           ChatGPT selectors + HTML → Conversation
    claude.js            Claude selectors + address for a new chat
  core/                  Pure logic: no DOM, no chrome.* calls
    conversation.js      The Conversation shape and its validation
    clean.js             Removes leftovers and normalises text
    compact.js           Trims a chat to a size budget
    handoff.js           Conversation → final handoff text
tests/                   Mirrors extension/
fixtures/                Made-up or anonymised chat pages (HTML)
docs/adr/                Decision records
```

**Dependency direction:** `popup` and `background` → `sites` → `core`. `core` imports nothing
outside `core`.

---

## 5. Architecture rules (non-negotiable)

### Data flow

```
ChatGPT tab → copy chat HTML → parse → Conversation → clean → compact → handoff text
                                                                            ↓
                                          user checks it → Claude box filled → user presses Send
```

- **Everything goes through one shape.** Each site parser returns a `Conversation`; nothing
  after it knows which site it came from. This is what makes adding Gemini easy later.

  ```js
  /**
   * @typedef {{ role: 'user' | 'assistant', text: string }} Message
   * @typedef {{
   *   source: 'chatgpt',
   *   title: string,
   *   messages: Message[],
   *   attachments: string[],
   *   warnings: string[]
   * }} Conversation
   */
  ```

- **Site-specific selectors live only in `sites/`.** When ChatGPT changes its page, exactly
  one file needs fixing.
- **Injected code stays tiny.** It copies HTML out or puts text in. Parsing happens in our own
  code, where it can be tested.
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

- **Chats never leave the browser**, except into the Claude tab the user asked for. No
  analytics, no logging of chat content.
- **The user starts every action, and the user presses Send.** Never auto-send, never run in
  the background, never collect chats in bulk.
- **Smallest permissions possible:** `activeTab`, `scripting`, `storage`, and host access to
  Claude only. A new permission needs an ADR and the owner's approval.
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

- One popup, one main action: **Continue in Claude**. Copy and Download are secondary.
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
- [ ] New concepts explained, and the phase exercise given.
- [ ] CLAUDE.md, ADRs and ROADMAP.md status updated where needed.
- [ ] Plain-English summary delivered (§2.8).
- [ ] Committed with a Conventional Commit message; no secrets, no private chats.
