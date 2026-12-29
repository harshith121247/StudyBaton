# ROADMAP.md

Phased plan for StudyBaton. Each phase ends with something that works and that you can
see. Do not start a phase without approval (see CLAUDE.md §2).

**Status legend:** ⬜ not started · 🟨 in progress · ✅ done

| #   | Phase                         | You will learn                                 | Milestone | Status |
| --- | ----------------------------- | ---------------------------------------------- | --------- | ------ |
| 0   | Setup & hello extension       | Manifest, popup, loading an extension          | v1        | ✅     |
| 1   | Read the ChatGPT chat         | DOM, selectors, script injection, async/await  | v1        | ✅     |
| 2   | Build the study handoff       | Arrays, pure functions, testing, context size  | v1        | ✅     |
| 3   | Continue in Claude            | Service workers, message passing, storage      | v1        | ✅     |
| 4   | Real study use & polish       | Debugging, error handling, accessibility       | v1        | ✅     |
| 5   | AI study summary (optional)   | LLM APIs, prompting, tokens, structured output | v1.x      | ⬜     |
| 6   | More directions: Gemini, back | Designing code that extends cleanly            | later     | 🟨     |

---

## Phase 0: Setup & hello extension

**Goal:** an extension you built appears in Chrome and opens a popup.

**Scope**

- Git repository, folder layout from CLAUDE.md §4, `.gitignore`.
- `manifest.json` and a popup that says whether the current tab is a ChatGPT chat.
- ESLint, Prettier, Node test runner, one passing test.

**Exit criteria**

- The popup gives the right answer on a ChatGPT tab and on any other site.
- `npm run check` is green.

---

## Phase 1: Read the ChatGPT chat

**Goal:** open the popup on a chat and see its messages listed correctly.

**Scope**

- Injected function that copies the chat's HTML when the popup is opened.
- `sites/chatgpt.js`: HTML → `Conversation`, keeping code blocks, lists, tables and maths
  readable, and noting attached file names where the page shows them.
- Check how long chats load. If older messages are missing from the page, warn the user and
  decide on a fix (ADR).
- Anonymised fixtures, collected with the owner from real page layouts.

**Tests:** every fixture type in CLAUDE.md §7; clear error on an empty or unknown page.

**Exit criteria**

- On three real study chats (short, long, with code or tables), message count, order and
  speaker are all correct, or a warning says what is missing.

---

## Phase 2: Build the study handoff

**Goal:** turn the chat into text you could paste into Claude and carry on from.

**Scope**

- `clean.js`, `compact.js`, `handoff.js`; Full and Compact modes.
- Popup preview, estimated size, and an optional "What are you trying to finish?" box.
- **Copy** and **Download .md** buttons.

**Tests:** recent messages unchanged, order kept, trims marked, budget respected, very short
and very long chats.

**Exit criteria**

- Pasting a handoff into Claude by hand gives a first reply that correctly states the topic
  and the next step, for all three chats from Phase 1.

_From here the tool is already useful, even before Phase 3._

---

## Phase 3: Continue in Claude

**Goal:** one click opens Claude with the handoff filled in.

**Scope**

- Service worker opens a new Claude chat, waits until it is ready, and fills the message box.
- Handoff kept in `chrome.storage.session` only until used, then deleted.
- Reminder to re-attach the PPT or other files.
- Fallback: if filling fails, copy to clipboard and tell the user to paste.

**Decide first (ADR):** how to fill the box reliably, and what to do when the handoff is too
long for it.

**Exit criteria**

- ChatGPT → Claude works from one click, and nothing is sent until the user presses Send.
- Signed-out and slow-loading Claude pages lead to the fallback, not a silent failure.

---

## Phase 4: Real study use & polish

**Goal:** you trust it during actual studying.

**Scope**

- Use it for at least five real study sessions; note every problem in `docs/study-log.md`.
- Fix what those sessions reveal, tune the size budget, finish light/dark and keyboard use.
- README with screenshots and a short demo recording for your portfolio.

**Exit criteria**

- Five real handoffs without retyping context by hand.
- `docs/manual-test.md` passes from start to finish. Tag `v1.0.0`.

---

## Phase 5: AI study summary (optional, v1.x)

**Goal:** a much shorter handoff that says what you covered, where you struggled, and what is
left.

**Scope**

- Optional "Smart summary" mode using an LLM API, off by default.
- Structured result: subject, topics covered, weak spots with evidence from the chat, open
  questions, next step. Validate it before use.
- Split long chats into parts; count tokens; show the estimated cost before running.
- Clear notice that this mode sends the chat to the chosen provider.

**Decide first:** provider, budget, and where the API key lives. A key must never be shipped
inside the extension.

**Exit criteria**

- On the five sessions from Phase 4, compare Compact and Smart handoffs side by side. Ship it
  only if Smart is clearly better.

---

## Phase 6: More directions

- ✅ ChatGPT → Gemini: version 1.1.0, tested on the real site on 29 December 2026.
- Claude → ChatGPT and Gemini → Claude: one new reader in `sites/` each. Check each site's
  terms first.
- Chrome Web Store listing and privacy policy.
- A phone-friendly option, such as a page where you paste a chat.
