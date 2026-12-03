// A note's Markdown in two parts, as the editor shows it: the title (its first line) and
// the content (everything after), and how to change one part without the other. Pure;
// the Markdown itself is rendered elsewhere.

/** The note editor's lines (`l` on a note), top to bottom. */
export const NOTE_LINES = ['title', 'content'] as const;
export type NoteLine = (typeof NOTE_LINES)[number];

/** A note's title as plain text: its first non-empty line, without the Markdown around it. */
export function noteTitle(body: string): string {
	return plain(splitNote(body).head) || 'Untitled';
}

/**
 * Splits a note into its first non-empty line as written (`head`, e.g. "# Ideas") and
 * the rest (`content`), without the blank lines around it.
 */
export function splitNote(body: string): { head: string; content: string } {
	const lines = body.split('\n');
	const at = lines.findIndex((l) => l.trim());
	if (at === -1) return { head: '', content: '' };
	return { head: lines[at].trim(), content: trimBlank(lines.slice(at + 1).join('\n')) };
}

/** The body for a new note titled `title`: a "# Title" heading. */
export function bodyWithTitle(title: string): string {
	return withTitle('', title);
}

/** The body with the title `title` (as a "# Title" heading); the content stays. */
export function withTitle(body: string, title: string): string {
	return withHead(body, `# ${title.trim()}`);
}

/** The body with `head` as its first line, as written; the content stays. */
export function withHead(body: string, head: string): string {
	return joinNote(head, splitNote(body).content);
}

/** The body with `content` after the title; the title stays. */
export function withContent(body: string, content: string): string {
	return joinNote(splitNote(body).head || '# Untitled', content);
}

function joinNote(head: string, content: string): string {
	const rest = trimBlank(content);
	return rest ? `${head}\n\n${rest}\n` : `${head}\n`;
}

/** Without blank lines at the start and whitespace at the end (indentation of the first line stays). */
function trimBlank(text: string): string {
	return text.replace(/^([ \t]*\r?\n)+/, '').replace(/\s+$/, '');
}

/** One line of Markdown as plain text: no heading, list or quote marks, emphasis, code or link syntax. */
export function plain(line: string): string {
	return line
		.replace(/^(#{1,6}(\s+|$)|>\s*|[-*+]\s+|\d+[.)]\s+)+/, '')
		.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/(\*\*|__|\*|_|~~|`)(.+?)\1/g, '$2')
		.trim();
}
