# 0006: Start quickly, then be careful if a picture arrives late

**Context.** The reader waited 0.4 seconds at every question, in case a screenshot was still loading without showing a spinner. That made every chat slow, including chats with no pictures.

**Decision.** Wait 0.12 seconds at first. While scrolling, each message is usually copied more than once. If a later copy shows that a question has grown, a picture arrived late, so the reader starts over from the newest message and waits 0.4 seconds from then on. Spinners are still waited for, up to 6 seconds each. The 5 second wait at the top for older messages is unchanged.

The page also tells the popup how many messages it has read. This uses Chrome's own messages between parts of an extension and needs no new permission.

**Results** in Chrome with made-up chats:

| Chat                                     | Before  | After  |
| ---------------------------------------- | ------- | ------ |
| Study chat, 66 messages                  | 16.1 s  | 9.9 s  |
| Long chat, 120 messages                  | 37.9 s  | 23.2 s |
| Very long chat, 600 messages             | 152.8 s | 77.1 s |
| Many screenshots with no loading spinner | 28.3 s  | 30.1 s |

**Consequences.** Chats whose pictures arrive late without a spinner are slightly slower, because they are partly read twice. If no late picture is ever noticed while its question is still on the page, a picture's name could be missed. Its text would still be there. The tests with random chats did not produce such a case.
