// The rules for unrecognized devices. Change the numbers here.
//
// The app has no login. A device becomes "trusted" by entering TRUST_KEY once at /trust.
// Every other device shares one budget per action, so wiping or flooding the list
// from an unknown browser is not possible: at most 2 items can be added and 2 removed
// per hour by all unrecognized devices combined.

export const UNTRUSTED_LIMITS = {
	create: { max: 2, windowMinutes: 60 },
	delete: { max: 2, windowMinutes: 60 },
	edit: { max: 30, windowMinutes: 60 }
} as const;

/** Wrong keys accepted at /trust before it locks for the rest of the window. */
export const TRUST_ATTEMPTS = { max: 8, windowMinutes: 60 } as const;

export const TRUST_COOKIE = 'cp_trust';
export const TRUST_COOKIE_MAX_AGE_DAYS = 730;
