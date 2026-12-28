# Study log

One entry for each real study session, plus every problem it showed. Write no private chat text here.

## Sessions

Version 1.0 needs five sessions where you did not have to explain anything again to Claude by hand.

| #   | Date        | Chat                                                            | Version   | Did Claude carry on correctly?                      | Problems                                                                     |
| --- | ----------- | --------------------------------------------------------------- | --------- | --------------------------------------------------- | ---------------------------------------------------------------------------- |
| 1   | 27 Dec 2026 | Distributed systems, 68 messages, 32 files, screenshots         | 0.4       | Yes                                                 | None                                                                         |
| 2   | 27 Dec 2026 | Explaining a research paper, PDF attached                       | 0.5.2     | Yes                                                 | In 0.5.1 ChatGPT's first answer was missing, with no warning. Fixed in 0.5.2 |
| 3   | 27 Dec 2026 | Started signed out of Claude, then signed in                    | Not noted | Yes                                                 | None                                                                         |
| 4   | 28 Dec 2026 | Register code, tables and maths, 46 messages, very long answers | 0.5.6     | Handoff complete and in order. Not noted for Claude | Empty answers and wrong order, fixed in 0.5.4 and 0.5.6                      |
| 5   | 28 Dec 2026 | Short chat, opened from another chat without a refresh          | 0.5.8     | Yes                                                 | Before 0.5.8 it also held the last two exchanges of the other chat           |

Try to include a chat with a PPT or PDF attached, a short chat, and one with code.

## Problems found and fixed

| Found       | Problem                                                                            | Cause                                                                                                                  | Fix                                                          |
| ----------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| 26 Dec 2026 | 15 of 68 messages could not be read                                                | Screenshots load later than text                                                                                       | Wait for a picture while its question is on screen           |
| 26 Dec 2026 | A second reading found 64 messages instead of 68                                   | Moving to show one question pushed its neighbours off the page                                                         | Copy before moving, and notice empty space between messages  |
| 26 Dec 2026 | 6 questions about a quoted part of the chat were unreadable                        | ChatGPT stores quoted replies in a different place                                                                     | Read words from anywhere inside the question                 |
| 26 Dec 2026 | A warning said messages may be missing when none were                              | The warning looked at the page before late messages were drawn                                                         | Copy once more before deciding                               |
| 27 Dec 2026 | Claude was not filled in if its page changed at that moment                        | The second try was skipped                                                                                             | Always check again after a page change                       |
| 27 Dec 2026 | Reading was slow                                                                   | A fixed wait at every question                                                                                         | Start quickly and slow down only when a picture arrives late |
| 27 Dec 2026 | A long file name was reported as only its end, "tems.pptx"                         | The name was split into pieces on a test page                                                                          | Join the pieces, and report names shown without an ending    |
| 27 Dec 2026 | The first answer in a PDF chat was missing, with no warning                        | Only the question was checked, not its answer                                                                          | Wait and go back for answers, and warn if there is none      |
| 27 Dec 2026 | File names and ":codex-annotation" were mixed into the answers                     | ChatGPT adds source labels below its text                                                                              | Leave those labels out                                       |
| 27 Dec 2026 | 3 answers could not be read and 1 was not found                                    | The words of the 3 were in a closed-off part of the page (a shadow root). The other question has no answer on the page | Read shadow roots, in 0.5.4                                  |
| 28 Dec 2026 | The end of a chat came before its beginning, with a warning about missing messages | The newest message always stays on the page, and was taken for a neighbour after the page jumped                       | Never place messages by a far-away neighbour, in 0.5.6       |
| 28 Dec 2026 | Names such as ADC_init() had extra stars in them                                   | ChatGPT splits one bold name into pieces                                                                               | Join the pieces, in 0.5.6                                    |
| 28 Dec 2026 | A short chat could be copied while messages were still loading                     | It fits on the screen, so nothing was scrolled or waited for. Found in a simulated chat                                | Wait until nothing changes, in 0.5.6                         |
| 28 Dec 2026 | Questions after long pasted code were cut off in Compact                           | Old messages were cut at the end, where the question was                                                               | Cut out the middle instead, in 0.5.7                         |
| 28 Dec 2026 | A short chat also held the last two exchanges of another chat                      | ChatGPT swaps chats without loading a new page, so messages of the old chat were still there                           | Check which chat each answer belongs to, in 0.5.8            |
| 29 Dec 2026 | After a refresh, 3 answers came twice and 1 exchange was missing, with a warning   | ChatGPT loads older messages in batches and renames a block when its question arrives                                  | Know a block by the id of its answer, in 0.5.9               |
