/**
 * Cookie and local-storage consent.
 * The site always stores what it needs to work (cart, session, this choice, the order in progress).
 * One optional category exists, "functional": remembering that the guided tour was seen and
 * the choice of hiding amounts. There is no analytics and no advertising.
 */

export const CONSENT_KEY = "elite:consent";
export const CONSENT_CHANGE_EVENT = "elite:consent-change";
export const OPEN_COOKIES_EVENT = "elite:open-cookies";

const CONSENT_VERSION = 1;

/** Storage keys that belong to the functional category: removed when the visitor opts out. */
const FUNCTIONAL_KEYS = ["elite:tour:seen", "elite:amounts:hidden"];

export interface ConsentChoice {
  functional: boolean;
}

/** The stored choice, or null when the visitor has not decided (or storage is unavailable). */
export function readConsent(): ConsentChoice | null {
  try {
    const raw = window.localStorage.getItem(CONSENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { version?: number; functional?: unknown };
    if (parsed.version !== CONSENT_VERSION) return null;
    return { functional: parsed.functional === true };
  } catch {
    return null;
  }
}

/** Stores the choice. Never throws: with blocked storage the dialog simply shows again next visit. */
export function saveConsent(choice: ConsentChoice): void {
  try {
    window.localStorage.setItem(
      CONSENT_KEY,
      JSON.stringify({ version: CONSENT_VERSION, functional: choice.functional, at: new Date().toISOString() }),
    );
    if (!choice.functional) {
      for (const key of FUNCTIONAL_KEYS) window.localStorage.removeItem(key);
    }
  } catch {
    // storage blocked: nothing to persist
  }
  window.dispatchEvent(new Event(CONSENT_CHANGE_EVENT));
}

export function functionalAllowed(): boolean {
  return readConsent()?.functional === true;
}

/** Asks the consent dialog to open again (footer and policy page buttons). */
export function openCookiePreferences(): void {
  window.dispatchEvent(new Event(OPEN_COOKIES_EVENT));
}
