// Who can change what. Change the numbers here.
//
// The app has no accounts. A device becomes "trusted" by entering TRUST_KEY once at /trust,
// which gives it a signed cookie (trust.server.ts). Every other device can only view: the
// server refuses its writes (`guard`), and the list page doesn't offer them.

/** What an untrusted device is told when it tries to change something. */
export const READ_ONLY_MESSAGE = 'This device can only view. Enter the trust key at /trust to make changes.';

/** Wrong keys accepted at /trust before it locks for the rest of the window. */
export const TRUST_ATTEMPTS = { max: 8, windowMinutes: 60 } as const;

export const TRUST_COOKIE = 'cp_trust';
export const TRUST_COOKIE_MAX_AGE_DAYS = 730;
