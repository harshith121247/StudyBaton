# Manual test

Do this on real chats before merging a phase. After any code change, press the reload icon on the extension's card in `chrome://extensions`, then refresh the ChatGPT tab.

| Chat                                          | Check                                                       |
| --------------------------------------------- | ----------------------------------------------------------- |
| Short (2 to 6 messages)                       | The number of messages and the speakers are right           |
| Long (30 or more messages)                    | The first message in the list is the real start of the chat |
| With code, a table or maths                   | It is read without a warning                                |
| With a PPT or PDF attached                    | The file name is shown                                      |
| Continue in Claude, signed in                 | The box is filled in once and nothing is sent               |
| Continue in Claude, signed out                | After you sign in, the box is filled in                     |
| Press Send in Claude                          | Claude names the right topic and a sensible next step       |
| Close the popup while it reads, open it again | The result appears without starting over                    |
| ChatGPT home page, then another site          | The popup says there is no ChatGPT chat                     |
