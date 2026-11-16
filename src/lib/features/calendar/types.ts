/** A block of time during which the user is busy. */
export interface CalendarEvent {
	start: string; // ISO instant
	end: string; // ISO instant
	title: string;
}

export interface CalendarStatus {
	/** GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are set. */
	configured: boolean;
	/** A Google account has been linked. */
	connected: boolean;
	account: string | null;
	/** Last sync problem, if any (e.g. access was revoked). */
	error: string | null;
}

export interface BusyResult {
	connected: boolean;
	events: CalendarEvent[];
}
