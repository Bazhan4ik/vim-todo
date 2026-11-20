# Job positions: the `jobs` collection

One document per position you could apply to. Two things write these documents:

- **The searcher**: whatever looks for positions and adds them, e.g. a Claude session
  looking for internships. It writes the facts about the posting.
- **The app** (the Jobs tab): where you go through them, tick off the ones you applied
  to, and add notes, tags and to-dos. It writes your tracking fields.

Each field below belongs to one of them. The searcher sets your tracking fields to their
defaults when it adds a job and never touches them after that.

## Where

- The same MongoDB as the app: connection string `MONGODB_URI`, database `MONGODB_DB`
  (`control_panel` unless set otherwise), collection **`jobs`**.
- Write only to `jobs`. The other collections (`tasks`, `categories`, ...) belong to the app.

## A job document

Types are TypeScript-style. `Date` means a real BSON date (`ISODate(...)` in mongosh,
`new Date()` in Node, a UTC `datetime` in Python), never a string. A calendar day
(deadline, posting date) is the text `"YYYY-MM-DD"`, as the posting states it.

```ts
interface Job {
	_id: string; // A new UUID v4 as a string ("6f1c2d3e-..."), not an ObjectId.
	key: string; // Duplicate check, unique: see "Adding a job".

	// The posting: written by the searcher.
	title: string; // As posted: "Software Engineering Intern (Summer 2027)". 1–200 chars.
	company: string; // "Maple Analytics". 1–100 chars.
	companyUrl: string | null; // The company's website.
	type: 'internship' | 'co-op' | 'new-grad' | 'part-time' | 'other';
	term: string | null; // When the job runs, as the posting says it: "Summer 2027", "Jan–Apr 2027".
	startDate: string | null; // "2027-05-04", if stated.
	duration: string | null; // "12 weeks", "4 months", "4–8 months".
	locations: string[]; // ["Toronto, ON, Canada", "Remote (Canada)"]. [] if unknown. At most 10.
	workMode: 'onsite' | 'hybrid' | 'remote' | null;
	applyUrl: string; // Where you apply: the application form, or the page with the Apply button.
	postingUrl: string | null; // The posting itself, if it's a different page.
	postedOn: string | null; // "2026-11-10": when it was posted. Early applications matter.
	deadline: string | null; // "2027-01-15": last day to apply. null if none is given ("rolling").
	pay: {
		min: number | null; // 25 (same as max for a single figure)
		max: number | null; // 32
		currency: string; // "CAD", "USD", ...
		per: 'hour' | 'week' | 'month' | 'year' | 'total';
	} | null; // null if the posting doesn't say.
	summary: string; // 1–3 sentences: what you'd work on, the team, the stack. At most 600 chars.
	skills: string[]; // Asked for in the posting: ["Python", "SQL", "React"]. At most 15, 40 chars each.
	eligibility: string | null; // Who can apply: program and year, graduation window, citizenship or
	// work permit. "Undergrads graduating 2027–2028; must be legally able to work in Canada."
	materials: ('resume' | 'cover-letter' | 'transcript' | 'portfolio' | 'references' | 'other')[];
	// What the application asks for, e.g. ["resume", "transcript"]. [] if unknown.
	fit: string | null; // Why it could suit you, from what the searcher knows about you. 1–2 sentences.
	description: string | null; // The posting's full text, plain (no HTML), at most 20,000 chars.
	// Postings disappear once they close; this keeps it for interview prep.
	contacts: { name: string; role: string | null; url: string | null }[];
	// People named in the posting (recruiter, hiring manager). Usually [].
	priority: number | null; // How soon to apply, smaller first: 1 = apply first. null if not ranked.
	outreach: {
		approach: string | null; // How to apply or reach out, e.g. who to address and when to follow up.
		message: string | null; // A ready-to-send note or cover message, plain text.
	} | null;
	resumeTips: string[]; // What to change in your resume for this one. [] if none.

	// Yours: written by the app. On insert the searcher sets exactly these defaults.
	applied: boolean; // false. Ticked in the app.
	appliedAt: Date | null; // null. When you ticked it.
	outcome: 'interviewing' | 'offer' | 'rejected' | 'withdrawn' | null; // null. How it went after applying.
	tags: string[]; // []. Your labels, at most 20, 30 chars each.
	note: string; // "". Your notes, at most 10,000 chars.
	subtasks: { id: string; title: string; done: boolean }[]; // []. Your to-dos for this
	// application ("Ask for a referral"), like a task's subtasks. At most 100.
	order: number | null; // null. Its place in your list; the app sets it.
	deletedAt: Date | null; // null. Deleting it in the app sets this; the document stays,
	// so the searcher knows not to add it again.

	// Bookkeeping.
	source: string; // Where it was found: "LinkedIn", "Greenhouse", "company careers page", ...
	addedBy: 'searcher' | 'me'; // "me" for jobs you add yourself in the app.
	addedAt: Date; // When it was added.
	checkedAt: Date | null; // The last time the searcher saw the posting still open.
	closedAt: Date | null; // When the searcher found it closed or gone. null = open as far as known.
	updatedAt: Date; // The last change by anyone.
}
```

Jobs you add yourself in the app (`addedBy: "me"`) may start with only a title. The app
fills the rest with null, `[]` or `""`, so `company`, `applyUrl`, `summary` and `source`
can be empty there. The searcher always fills them. Their `key` is `"me|"` and their `_id`,
so two of them can have the same title. `priority`, `outreach` and `resumeTips` are
optional: a document without them reads as null, null and `[]`.

## Adding a job (rules for the searcher)

1. **Only real, open positions** with an apply link that works. If something is unknown,
   write null (or `[]`); don't guess.
2. **Check for duplicates first, deleted ones included.** A job is already there if a
   document has the same `key` or the same `applyUrl`. Then don't add it again, even if
   it has `deletedAt` set: that means you dismissed it.
3. **`key`** is company, title and term, each lowercased with runs of whitespace turned
   into one space and trimmed, joined with `|`:

   ```js
   const norm = (s) => (s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
   const key = [norm(company), norm(title), norm(term)].join('|');
   // "maple analytics|software engineering intern (summer 2027)|summer 2027"
   ```

4. **New documents**: a new UUID for `_id`, your tracking fields at their defaults (above),
   `addedBy: "searcher"`, `addedAt`, `checkedAt` and `updatedAt` set to now, `closedAt: null`.
5. **Seeing a job again** on a later run: set `checkedAt` (and `closedAt` if the posting is
   gone), fill posting fields that are still null, and set `updatedAt`. Never change the
   tracking fields, and never delete documents.
6. **Plain text** everywhere: no Markdown or HTML. Don't add fields that aren't listed here;
   the app ignores them. Extend this file first instead.

## Example

```js
{
  _id: "6f1c2d3e-8a4b-4c5d-9e6f-7a8b9c0d1e2f",
  key: "maple analytics|software engineering intern (summer 2027)|summer 2027",

  title: "Software Engineering Intern (Summer 2027)",
  company: "Maple Analytics",
  companyUrl: "https://mapleanalytics.example",
  type: "internship",
  term: "Summer 2027",
  startDate: "2027-05-03",
  duration: "16 weeks",
  locations: ["Toronto, ON, Canada"],
  workMode: "hybrid",
  applyUrl: "https://boards.greenhouse.io/mapleanalytics/jobs/1234567",
  postingUrl: null,
  postedOn: "2026-11-10",
  deadline: "2027-01-15",
  pay: { min: 28, max: 34, currency: "CAD", per: "hour" },
  summary: "Build internal data tools on the platform team. Python and TypeScript, with a mentor and a shipped project by the end of the term.",
  skills: ["Python", "TypeScript", "SQL"],
  eligibility: "Undergrads in CS or a related program, graduating 2027–2028; must be legally able to work in Canada.",
  materials: ["resume", "transcript"],
  fit: "Python and data tooling match your projects; 3rd-year students are the target.",
  description: "About the role\nWe're looking for ...",
  contacts: [],

  applied: false,
  appliedAt: null,
  outcome: null,
  tags: [],
  note: "",
  subtasks: [],
  order: null,
  deletedAt: null,

  source: "Greenhouse",
  addedBy: "searcher",
  addedAt: ISODate("2026-11-19T15:04:00Z"),
  checkedAt: ISODate("2026-11-19T15:04:00Z"),
  closedAt: null,
  updatedAt: ISODate("2026-11-19T15:04:00Z")
}
```

## Setup (once)

In mongosh, connected to the database above. These indexes make the duplicate check fast
and stop a second document with the same `key`:

```js
db.jobs.createIndex({ key: 1 }, { unique: true });
db.jobs.createIndex({ applyUrl: 1 });
db.jobs.createIndex({ deletedAt: 1, deadline: 1 });
```
