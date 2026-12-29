// The chats that a handoff can go to. To add one, describe it in its own file, list it
// here, and allow its address in manifest.json.

import { claude } from './claude.js';
import { gemini } from './gemini.js';

/**
 * @typedef {{
 *   id: string,
 *   name: string,
 *   host: string,
 *   newChatAddress: string,
 *   messageBoxSelectors: string[],
 *   signInPath: RegExp | null
 * }} Destination
 */

/** The first one is chosen until the student picks another. */
export const DESTINATIONS = [claude, gemini];

/**
 * @param {string | undefined} id
 * @returns {Destination | null}
 */
export function findDestination(id) {
  return DESTINATIONS.find((destination) => destination.id === id) ?? null;
}

/**
 * @param {Destination} destination
 * @param {string | undefined} address
 * @returns {boolean}
 */
export function isPageOf(destination, address) {
  return (
    Boolean(address) &&
    URL.canParse(address) &&
    new URL(address).host === destination.host
  );
}

/**
 * True on the pages you see while signed out, where there is no message box.
 *
 * @param {Destination} destination
 * @param {string} address an address of this destination
 * @returns {boolean}
 */
export function isSignInPage(destination, address) {
  return destination.signInPath?.test(new URL(address).pathname) ?? false;
}
