/**
 * Shows a small message in the corner of the Claude page.
 *
 * Chrome runs this function INSIDE the page, so it cannot use anything defined outside its
 * own body.
 *
 * @param {{ title: string, help: string }} message
 */
export function showNotice({ title, help }) {
  const ID = 'studybaton-notice';
  document.getElementById(ID)?.remove();

  const host = document.createElement('div');
  host.id = ID;
  // A shadow root keeps the page's styles out of the notice, and ours out of the page.
  const root = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = `
    section {
      position: fixed; top: 16px; right: 16px; z-index: 2147483647;
      box-sizing: border-box; width: 300px; max-width: calc(100vw - 32px); padding: 12px 16px;
      border: 1px solid #dddcd7; border-radius: 6px;
      background: #ffffff; color: #1c1c1a;
      font: 14px/1.5 system-ui, sans-serif; overflow-wrap: anywhere;
    }
    strong { display: block; }
    p { margin: 4px 0 8px; color: #5f5e5a; }
    button {
      padding: 4px 12px; border: 1px solid #dddcd7; border-radius: 6px;
      background: transparent; color: inherit; font: inherit; cursor: pointer;
    }
    @media (prefers-color-scheme: dark) {
      section { border-color: #3b3a37; background: #1c1c1a; color: #f0efea; }
      p { color: #aeada6; }
      button { border-color: #3b3a37; }
    }
  `;

  const box = document.createElement('section');
  box.setAttribute('role', 'status');
  box.setAttribute('aria-label', 'StudyBaton');
  const heading = document.createElement('strong');
  heading.textContent = title;
  const text = document.createElement('p');
  text.textContent = help;
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = 'Close';
  close.addEventListener('click', () => host.remove());

  box.append(heading, text, close);
  root.append(style, box);
  document.body.append(host);
}
