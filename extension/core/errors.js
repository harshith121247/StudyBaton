/** A problem we expect can happen, with a code the popup turns into plain words. */
export class ReadError extends Error {
  /** @param {'no_messages_found' | 'page_layout_changed'} code */
  constructor(code) {
    super(code);
    this.name = 'ReadError';
    this.code = code;
  }
}
