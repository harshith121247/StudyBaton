/**
 * Puts text into the message box of a chat, the same way as when you paste it yourself. It
 * never presses Send.
 *
 * Chrome runs this function INSIDE the chat's page, so it cannot use anything defined
 * outside its own body.
 *
 * @param {{
 *   text: string,
 *   selectors: string[],
 *   path: string,
 *   timeLimitMs: number
 * }} options path is the page we expect to be on, such as '/new'
 * @returns {Promise<'filled' | 'no_message_box' | 'not_accepted' | 'page_changed'>}
 */
export async function fillChat({ text, selectors, path, timeLimitMs }) {
  const POLL_MS = 250;
  const deadline = performance.now() + timeLimitMs;
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const findBox = () =>
    selectors
      .flatMap((selector) => [...document.querySelectorAll(selector)])
      .find((element) => element.getClientRects().length > 0);

  // Long text can turn into an attachment next to the box, so look at the box's
  // surroundings too, not only at the words inside it.
  const surroundings = (box) => {
    let area = box;
    for (let i = 0; i < 6 && area.parentElement !== document.body; i += 1) {
      area = area.parentElement ?? area;
    }
    return area;
  };
  const measure = (area) => area.innerHTML.length;

  let box = null;
  while (performance.now() < deadline) {
    if (window.location.pathname !== path) {
      return 'page_changed';
    }
    const found = findBox();
    // Use the box only once it has stayed the same for a moment. While the page is
    // starting up, it can still be replaced.
    if (found && found === box) {
      const area = surroundings(box);
      const sizeBefore = measure(area);
      box.focus();

      const data = new DataTransfer();
      data.setData('text/plain', text);
      const paste = new ClipboardEvent('paste', {
        clipboardData: data,
        bubbles: true,
        cancelable: true,
      });
      // An editor that takes the text cancels the browser's own paste.
      const isTaken = !box.dispatchEvent(paste);

      if (isTaken) {
        while (performance.now() < deadline) {
          await wait(POLL_MS);
          if (measure(area) !== sizeBefore) {
            return 'filled';
          }
        }
        // Do not paste a second time: the text may still arrive.
        return 'not_accepted';
      }
    }
    box = found ?? null;
    await wait(POLL_MS);
  }
  return box ? 'not_accepted' : 'no_message_box';
}
