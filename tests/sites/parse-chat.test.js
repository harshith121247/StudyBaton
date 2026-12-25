import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseChat } from '../../extension/sites/chatgpt.js';
import { captureFixture, parseHtml } from '../helpers/pages.js';

const read = (name) => parseChat(captureFixture(name), parseHtml);

test('reads the signed-in layout in order, with the right speakers', () => {
  const chat = read('chatgpt-paired.html');
  assert.equal(chat.title, 'Operating systems revision');
  assert.deepEqual(
    chat.messages.map((message) => message.role),
    ['user', 'assistant', 'user', 'assistant'],
  );
  assert.deepEqual(chat.warnings, []);
});

test('keeps the line breaks and symbols the user typed', () => {
  const chat = read('chatgpt-paired.html');
  assert.equal(chat.messages[0].text, 'Explain deadlock from my slides.\nKeep it short.');
  assert.equal(chat.messages[2].text, 'What is <b>starvation</b>?');
});

test('notes attached files', () => {
  assert.deepEqual(read('chatgpt-paired.html').attachments, ['Unit 3 Deadlocks.pptx']);
  assert.deepEqual(read('chatgpt-signed-out.html').attachments, ['diagram.png']);
});

test('keeps headings, lists, tables, code and maths readable', () => {
  const expected = [
    '## Deadlock',
    'A deadlock needs **four** conditions. See `wait()` and [this page](https://example.org/os).',
    '1. Mutual exclusion\n2. Hold and wait\n   - Holds one, wants another',
    '| State | Safe? |\n| --- | --- |\n| A \\| B | Yes |',
    '```python\ndef wait(s):\n    s.value -= 1\n    return s\n```',
    'Inline $n \\ge 1$',
    '$$\n\\sum_{i=1}^{n} R_i\n$$',
    '- [x] Read slides\n- [ ] Practise',
  ].join('\n\n');
  assert.equal(read('chatgpt-paired.html').messages[1].text, expected);
});

test('reads the signed-out layout and leaves out the thinking notes', () => {
  const chat = read('chatgpt-signed-out.html');
  assert.equal(chat.title, 'Untitled chat');
  assert.deepEqual(chat.messages, [
    { role: 'user', text: 'First line\n\nSecond line' },
    { role: 'assistant', text: 'Two words and `malloc`' },
    { role: 'user', text: '[Attached: diagram.png]' },
    { role: 'assistant', text: 'That is a resource graph.' },
  ]);
});

test('reads the older layout', () => {
  const chat = read('chatgpt-older.html');
  assert.equal(chat.title, 'Pointers in C');
  assert.deepEqual(chat.messages, [
    { role: 'user', text: 'Show a pointer example' },
    {
      role: 'assistant',
      text: 'Here:\n\n```c\nint x = 5;\nint *p = &x;\n```\n\n$p = 5$',
    },
  ]);
});

test('says so when nothing was found or the layout is unknown', () => {
  const empty = { title: 'x', blocks: [], reachedStart: true, hasGap: false };
  assert.throws(() => parseChat(empty, parseHtml), { code: 'no_messages_found' });

  const unknown = {
    ...empty,
    blocks: ['<div data-turn-key="1"><p>New design</p></div>'],
  };
  assert.throws(() => parseChat(unknown, parseHtml), { code: 'page_layout_changed' });
});

test('warns about anything missing instead of hiding it', () => {
  const capture = captureFixture('chatgpt-paired.html');
  capture.blocks.push('<div data-turn-key="turn-3"></div>');
  capture.reachedStart = false;
  capture.hasGap = true;
  const chat = parseChat(capture, parseHtml);
  assert.equal(chat.messages.length, 4);
  assert.equal(chat.warnings.length, 3);
});
