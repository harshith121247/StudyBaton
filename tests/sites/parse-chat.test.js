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
  assert.equal(
    chat.messages[0].text,
    'Explain deadlock from my slides.\nKeep it short.\n[Attached: Unit 3 Deadlocks.pptx]',
  );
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
    { role: 'user', text: '[Attached: diagram.png]', files: ['diagram.png'] },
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

/** One signed-in block: a question and, unless left out, its answer. */
function pairedBlock(question, answer) {
  const answerHtml = `<div data-turn-response="answer">
    <div data-markdown-text-style="assistant-message">${answer}</div></div>`;
  return `<div data-turn-key="k"><div data-transcript-key="user-message-1">
    <div data-user-message-bubble>${question}</div></div>
    ${answer === undefined ? '' : answerHtml}</div>`;
}

function readBlock(html) {
  const capture = { title: 't', blocks: [html], reachedStart: true, hasGap: false };
  return parseChat(capture, parseHtml);
}

test('a last question without an answer is fine, because the limit was reached', () => {
  const chat = readBlock(pairedBlock('My last question'));
  assert.deepEqual(chat.messages, [{ role: 'user', text: 'My last question' }]);
  assert.deepEqual(chat.warnings, []);
});

test('keeps the question when the only answer cannot be read', () => {
  const chat = readBlock(pairedBlock('Why?', ''));
  assert.equal(chat.messages[0].text, 'Why?');
  assert.deepEqual(chat.warnings, ['1 message could not be read.']);
});

test('does not mistake the "ChatGPT said:" label for an answer', () => {
  const block = `<li data-message-role="assistant" id="1">
    <h4 data-message-attribution>ChatGPT said:</h4><div><button>Copy</button></div></li>`;
  assert.throws(() => readBlock(block), { code: 'page_layout_changed' });
});

test('signed-out code keeps its language and has no stray label', () => {
  const block = `<li data-message-role="assistant" id="1"><div data-assistant-markdown-root>
    <div><span><button>Copy code</button></span><div>cpp</div>
    <pre><code data-code-language="cpp">int a;\n</code></pre></div></div></li>`;
  assert.equal(readBlock(block).messages[0].text, '```cpp\nint a;\n```');
});

test('a broken link does not stop the whole chat from being read', () => {
  const chat = readBlock(
    pairedBlock('q', '<p><a href="https://[bad">here</a> it is</p>'),
  );
  assert.equal(chat.messages[1].text, 'here it is');
});

test('handles backticks inside inline code and odd list numbers', () => {
  const chat = readBlock(
    pairedBlock('q', '<p><code>a`b</code></p><ol start="abc"><li>x</li></ol>'),
  );
  assert.equal(chat.messages[1].text, '``a`b``\n\n1. x');
});

test('keeps other scripts, emoji, indentation and HTML-looking text exactly', () => {
  const typed = 'नमस्ते తెలుగు مرحبا 😀\n    &lt;img src=x onerror=alert(1)&gt;';
  const chat = readBlock(pairedBlock(typed, '<p>&lt;script&gt;</p>'));
  assert.equal(
    chat.messages[0].text,
    'नमस्ते తెలుగు مرحبا 😀\n    <img src=x onerror=alert(1)>',
  );
  assert.equal(chat.messages[1].text, '<script>');
});

test('leaves out the toolbar of signed-out HTML code blocks', () => {
  const block = `<li data-message-role="assistant" id="1"><div data-assistant-markdown-root>
    <section data-conversation-component="html-code"><div><span>HTML</span>
    <div><button aria-label="Wrap lines"></button><span role="tooltip">Wrap lines</span></div></div>
    <div><pre><code data-code-language="html">&lt;b&gt;</code></pre></div></section></div></li>`;
  assert.equal(readBlock(block).messages[0].text, '```html\n<b>\n```');
});

/** A signed-in question whose content is not in the usual text bubble. */
function questionBlock(content) {
  return `<div data-turn-key="k"><div data-transcript-key="user-message-1">
    <h4 class="sr-only" data-conversation-role="user">You said:</h4>
    <div class="group/user-message">${content}</div>
    <div data-markdown-copy="exclude"><button>Copy</button><time>6:04 PM</time></div></div>
    <div data-turn-response="answer">
    <div data-markdown-text-style="assistant-message"><p>ok</p></div></div></div>`;
}

test('finds typed text that is outside the usual bubble', () => {
  const outside = readBlock(questionBlock('<div dir="auto">explain these</div>'));
  assert.equal(outside.messages[0].text, 'explain these');

  const emptyBubble = '<div data-user-message-bubble></div><p>explain these</p>';
  assert.equal(readBlock(questionBlock(emptyBubble)).messages[0].text, 'explain these');
});

test('a message with only pictures says so, even when they have no names', () => {
  const chat = readBlock(questionBlock('<button><img src="a"></button><img src="b">'));
  assert.equal(chat.messages[0].text, '[2 images attached]');
  assert.deepEqual(chat.warnings, []);
  assert.equal(chat.problemReport, '');
});

test('the problem report shows structure but none of the words', () => {
  const secret =
    '<div data-odd="private1"><button aria-label="My secret 42"></button></div>';
  const chat = readBlock(questionBlock(secret));
  assert.deepEqual(chat.warnings, ['1 message could not be read.']);
  assert.match(chat.problemReport, /data-odd/);
  assert.match(chat.problemReport, /<button/);
  assert.doesNotMatch(chat.problemReport, /secret|Hidden|words|private1|42/i);
});

test('uses words from unusual places before giving up', () => {
  const inButton = '<button><span>why is it 3 and not 2</span></button>';
  const chat = readBlock(questionBlock(inButton));
  assert.equal(chat.messages[0].text, 'why is it 3 and not 2');
  assert.deepEqual(chat.warnings, []);
});

test('says when pictures never loaded', () => {
  const chat = readBlock(
    questionBlock('<div role="progressbar"></div>').replace(
      'user-message-1"',
      'user-message-1" data-still-loading',
    ),
  );
  assert.equal(chat.messages[0].text, '[Pictures or files that did not load]');
  assert.deepEqual(chat.warnings, [
    '1 message has pictures that did not load. Scroll to it in ChatGPT, wait for them, then try again.',
  ]);
});

test('keeps a quoted part of the chat apart from the question about it', () => {
  const quoted = '<button><span>how was it m3 here</span><span>“SC = M3”</span></button>';
  const chat = readBlock(questionBlock(quoted));
  assert.equal(chat.messages[0].text, 'how was it m3 here\n\n[Quoted: “SC = M3”]');
});

test('reads file names that are cut in pieces or shown without an ending', () => {
  const files = `
    <div>
      <div><span>Unit 5 File sys</span><span>tems.pptx</span></div>
      <span>Presentation</span>
    </div>
    <div title="Unit 4 Paging.pdf"><span>Unit 4 Pag</span><span>ing.pdf</span></div>
    <div><span>Unit 6 Security</span><span>Presentation</span></div>
    <div><span>PDF</span><span>Past paper.pdf</span></div>
    <div><span>my notes.pdf</span><span>notes.pdf</span></div>`;
  assert.deepEqual(readBlock(questionBlock(files)).attachments, [
    'Unit 5 File systems.pptx',
    'Unit 4 Paging.pdf',
    'Unit 6 Security (Presentation)',
    'Past paper.pdf',
    'my notes.pdf',
    'notes.pdf',
  ]);
});

const turn = (number, question, answer = '') => `
  <div data-turn-key="turn-${number}">
    <div data-transcript-key="user-message-${number}">
      <h4 data-conversation-role="user">You said:</h4>${question}
    </div>${answer}
  </div>`;
const bubble = (text) => `<div data-user-message-bubble="true">${text}</div>`;
const answered = (text) => `
  <div data-turn-response="answer">
    <div data-markdown-text-style="assistant-message">${text}</div>
  </div>`;
const readTurns = (...blocks) =>
  parseChat({ title: 'Test', blocks, reachedStart: true, hasGap: false }, parseHtml);

test('marks and warns about a missing answer in the middle of a chat', () => {
  const chat = readTurns(
    turn(1, `<span>paper.pdf</span>${bubble('Explain the paper')}`),
    turn(2, bubble('Too much'), answered('<p>Okay.</p>')),
    turn(3, bubble('Go on')),
  );
  assert.deepEqual(
    chat.messages.map(({ role, text }) => `${role}: ${text}`),
    [
      'user: Explain the paper\n[Attached: paper.pdf]',
      'assistant: [No answer was found here]',
      'user: Too much',
      'assistant: Okay.',
      'user: Go on',
    ],
  );
  assert.equal(chat.warnings.length, 1);
  assert.match(chat.warnings[0], /^1 question has no answer/);
  assert.match(chat.problemReport, /data-turn-key/);
  assert.doesNotMatch(chat.problemReport, /Explain/);
});

test('reads an answer that is not marked in a way we know', () => {
  const chat = readTurns(
    turn(
      1,
      bubble('Explain'),
      '<section><h2>Part one</h2><p>It is a dataset.</p></section>',
    ),
    turn(2, bubble('Thanks'), answered('<p>Sure.</p>')),
  );
  assert.equal(chat.messages[1].role, 'assistant');
  assert.equal(chat.messages[1].text, '## Part one\n\nIt is a dataset.');
  assert.deepEqual(chat.warnings, []);
});

test('does not take a notice after the last question for an answer', () => {
  const chat = readTurns(
    turn(1, bubble('Explain'), '<p>You have reached your limit.</p>'),
  );
  assert.deepEqual(
    chat.messages.map(({ role }) => role),
    ['user'],
  );
});

test('leaves out source labels and stray marks, but keeps real file names', () => {
  const chat = readTurns(
    turn(
      1,
      `<span>paper.pdf</span>${bubble('Explain')}`,
      answered(`<p>It is a dataset. :codex-annotation</p><div>paper.pdf</div>
        <div>paper.pdf+2</div><p>Open paper.pdf first.</p><p>other.pdf</p>`),
    ),
  );
  assert.equal(
    chat.messages[1].text,
    'It is a dataset.\n\nOpen paper.pdf first.\n\nother.pdf',
  );
});

test('describes a gap in the problem report, with its words hidden', () => {
  const { problemReport } = parseChat(
    {
      title: 'Test',
      blocks: [turn(1, bubble('Hi'), answered('<p>Hello</p>'))],
      reachedStart: true,
      hasGap: true,
      gaps: ['<div data-study-baton-note="gap, space 320"><p>Secret words</p></div>'],
    },
    parseHtml,
  );
  assert.match(problemReport, /gap, space 320/);
  assert.doesNotMatch(problemReport, /Secret/);
});

test('joins bold pieces of one name', () => {
  const chat = readTurns(
    turn(
      1,
      bubble('Explain'),
      answered(`<p><strong>ADC</strong><strong>_</strong><strong>init()</strong></p>
        <p><code>**</code><strong>a</strong> <strong>b</strong></p>`),
    ),
  );
  assert.equal(chat.messages[1].text, '**ADC_init()**\n\n`**`**a** **b**');
});

test('warns when the messages may come from another chat', () => {
  const blocks = [turn(1, bubble('Hi'), answered('<p>Hello</p>'))];
  const capture = { title: 'T', blocks, reachedStart: true, hasGap: false };
  const { warnings } = parseChat({ ...capture, mayBeOtherChat: true }, parseHtml);
  assert.match(warnings[0], /another chat/);
});
