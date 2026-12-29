# Manual test

Do this on real chats before merging a phase. After any code change, press the reload icon on the extension's card in `chrome://extensions`, then refresh the ChatGPT tab.

| Chat                                          | Check                                                                   |
| --------------------------------------------- | ----------------------------------------------------------------------- |
| Short (2 to 6 messages)                       | The number of messages and the speakers are right                       |
| Long (30 or more messages)                    | The first message in the list is the real start of the chat             |
| With code, a table or maths                   | It is read without a warning                                            |
| With a PPT or PDF attached                    | The file name is shown                                                  |
| Continue in Claude, signed in                 | The box is filled in once and nothing is sent                           |
| Continue in Claude, signed out                | After you sign in, the box is filled in                                 |
| Choose Gemini, then Continue in Gemini        | The box is filled in once and nothing is sent. The choice is remembered |
| Press Send in Claude                          | Claude names the right topic and a sensible next step                   |
| Close the popup while it reads, open it again | The result appears without starting over                                |
| ChatGPT home page, then another site          | The popup says there is no ChatGPT chat                                 |

## Results

"Test page" means the real extension in Chrome, on pages built like ChatGPT, Claude and Gemini. It cannot prove that the real sites behave the same, so the real-site column matters more. Version 1.0 was released on 29 December 2026 with the open points it shows.

| Check                                | Test page        | Real sites                                       |
| ------------------------------------ | ---------------- | ------------------------------------------------ |
| Short chat                           | Pass             | Pass, 0.5.8                                      |
| Long chat                            | Pass             | Pass, 68 messages, 0.4                           |
| Code, table and maths                | Pass             | Pass, 0.5.6                                      |
| PPT and PDF names                    | Pass             | PDF name: pass, 0.5. PPT: pass, 29 Dec 2026      |
| Continue in Claude, signed in        | Pass             | Pass, 0.4                                        |
| Continue in Claude, signed out       | Pass             | Pass, version not noted                          |
| Continue in Gemini                   | Pass, 1.1.0      | Pasting made-up text: pass. A real chat: not yet |
| Claude names the topic and next step | Cannot be tested | Pass, 0.2, pasted by hand                        |
| Close the popup and open it again    | Pass             | Pass, 0.5.10                                     |
| ChatGPT home page and another site   | Pass             | No separate result noted                         |
