# Study log

One entry for each real study session, plus every problem it showed. Write no private chat text here.

## Sessions

Version 1.0 needs five sessions where you did not have to explain anything again to Claude by hand.

| #   | Date        | Chat                                                    | Version   | Did Claude carry on correctly? | Problems                                                                     |
| --- | ----------- | ------------------------------------------------------- | --------- | ------------------------------ | ---------------------------------------------------------------------------- |
| 1   | 27 Dec 2026 | Distributed systems, 68 messages, 32 files, screenshots | 0.4       | Yes                            | None                                                                         |
| 2   | 27 Dec 2026 | Explaining a research paper, PDF attached               | 0.5.2     | Yes                            | In 0.5.1 ChatGPT's first answer was missing, with no warning. Fixed in 0.5.2 |
| 3   | 27 Dec 2026 | Started signed out of Claude, then signed in            | Not noted | Yes                            | None                                                                         |
| 4   |             |                                                         |           |                                |                                                                              |
| 5   |             |                                                         |           |                                |                                                                              |

Try to include a chat with a PPT or PDF attached, a short chat, and one with code.

## Problems found and fixed

| Found       | Problem                                                        | Cause                                                                                                                  | Fix                                                            |
| ----------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| 26 Dec 2026 | 15 of 68 messages could not be read                            | Screenshots load later than text                                                                                       | Wait for a picture while its question is on screen             |
| 26 Dec 2026 | A second reading found 64 messages instead of 68               | Moving to show one question pushed its neighbours off the page                                                         | Copy before moving, and notice empty space between messages    |
| 26 Dec 2026 | 6 questions about a quoted part of the chat were unreadable    | ChatGPT stores quoted replies in a different place                                                                     | Read words from anywhere inside the question                   |
| 26 Dec 2026 | A warning said messages may be missing when none were          | The warning looked at the page before late messages were drawn                                                         | Copy once more before deciding                                 |
| 27 Dec 2026 | Claude was not filled in if its page changed at that moment    | The second try was skipped                                                                                             | Always check again after a page change                         |
| 27 Dec 2026 | Reading was slow                                               | A fixed wait at every question                                                                                         | Start quickly and slow down only when a picture arrives late   |
| 27 Dec 2026 | A long file name was reported as only its end, "tems.pptx"     | The name was split into pieces on a test page                                                                          | Join the pieces, and report names shown without an ending      |
| 27 Dec 2026 | The first answer in a PDF chat was missing, with no warning    | Only the question was checked, not its answer                                                                          | Wait and go back for answers, and warn if there is none        |
| 27 Dec 2026 | File names and ":codex-annotation" were mixed into the answers | ChatGPT adds source labels below its text                                                                              | Leave those labels out                                         |
| 27 Dec 2026 | 3 answers could not be read and 1 was not found                | The words of the 3 were in a closed-off part of the page (a shadow root). The other question has no answer on the page | Read shadow roots, in 0.5.4                                    |
| 28 Dec 2026 | A warning said messages may be missing in the middle           | Not confirmed. The warning could stay on after the messages were found                                                 | Warn only if two neighbours were never seen together, in 0.5.5 |
