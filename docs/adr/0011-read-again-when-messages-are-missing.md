# 0011: Read again when messages are missing

**Context.** On a real chat a normal reading was complete, but closing the popup while it read and opening it again gave a result with one exchange missing, and a warning. We do not know what made the page skip that exchange. We do know that StudyBaton kept the incomplete result and showed it each time the popup opened.

**Decision.**

- Never reuse a result that has a gap. Opening the popup again starts a fresh reading.
- If a reading that reached the start has a gap, the popup reads the chat once more by itself. It keeps the second result if that one is better.
- A page can let go of older messages after we have read them. A second look now waits for them to load again before it starts.
- The problem report says how many messages were left out because they were hidden or had another chat id. It holds only counts.

**Consequences.** A chat with a message that never loads takes about twice as long, and still shows the warning. We first suspected the check from ADR 0009, that a single answer had another chat id. That does not fit, because a normal reading of the same chat was complete, so that check is unchanged.
