// Browser-side note state, like the events store: updates are optimistic (the list
// changes at once, then the server is called; on failure the list is reloaded and the
// error shown).
//
// Methods that are user commands (create, rename, setContent, clearContent, removeMany)
// record how to reverse themselves (see core/undo). Their reverses only use the plain
// methods (update, discard, restoreMany), which record nothing. `saveContent` is plain
// too: it saves while the content is being typed, and `setContent` records the one undo
// step when typing ends.
import { api } from '#lib/core/api.ts';
import { notifyError } from '#lib/core/notify.svelte.ts';
import { notifyUndoable, remember } from '#lib/core/undo.svelte.ts';
import { bodyWithTitle, noteTitle, splitNote, withContent, withHead, withTitle } from './format';
import { sortNotes, type Note } from './types';

export class NotesStore {
	/** Newest first. */
	notes = $state<Note[]>([]);

	constructor(initial: Note[]) {
		this.notes = sortNotes(initial);
	}

	get(id: string): Note | undefined {
		return this.notes.find((n) => n.id === id);
	}

	async reload() {
		this.notes = sortNotes(await api.get<Note[]>('/api/notes'));
	}

	// Plain methods: they record nothing.

	/** Replaces a note's whole text. False if saving failed (the error is shown). */
	async update(id: string, body: string): Promise<boolean> {
		const index = this.notes.findIndex((n) => n.id === id);
		if (index === -1) return false;
		this.notes[index] = { ...this.notes[index], body };
		try {
			const saved = await api.patch<Note>(`/api/notes/${id}`, { body });
			const current = this.notes.findIndex((n) => n.id === id);
			// Only the server's own field, so text typed while saving is not overwritten.
			if (current !== -1) this.notes[current] = { ...this.notes[current], updatedAt: saved.updatedAt };
			return true;
		} catch (err) {
			notifyError(err);
			await this.reload().catch(() => {});
			return false;
		}
	}

	/** Saves the content while it is being typed (no undo step, see `setContent`). False if saving failed. */
	async saveContent(id: string, content: string): Promise<boolean> {
		const note = this.get(id);
		if (!note) return false;
		const body = withContent(note.body, content);
		return body === note.body || (await this.update(id, body));
	}

	/** Removes notes for good (the undo of creating them). */
	async discard(ids: string[]) {
		const gone = new Set(ids);
		this.notes = this.notes.filter((n) => !gone.has(n.id));
		try {
			await Promise.all(ids.map((id) => api.delete(`/api/notes/${id}`)));
		} catch (err) {
			notifyError(err);
			await this.reload().catch(() => {});
		}
	}

	/** Brings deleted notes back. */
	async restoreMany(ids: string[]) {
		try {
			const restored = await api.post<Note[]>('/api/notes/restore', { ids });
			const back = new Set(restored.map((n) => n.id));
			this.notes = sortNotes([...this.notes.filter((n) => !back.has(n.id)), ...restored]);
		} catch (err) {
			notifyError(err);
		}
	}

	// User commands: each records its undo.

	/** A new note with heading `title` (`o`); it goes at the top. Returns its id. */
	async create(title: string): Promise<string | null> {
		try {
			const note = await api.post<Note>('/api/notes', { body: bodyWithTitle(title) });
			this.notes = sortNotes([...this.notes, note]);
			remember(`added “${truncate(noteTitle(note.body))}”`, () => this.discard([note.id]));
			return note.id;
		} catch (err) {
			notifyError(err);
			return null;
		}
	}

	/** A new title (a "# Title" heading); the content stays. */
	async rename(id: string, title: string) {
		const note = this.get(id);
		if (!note) return;
		const body = withTitle(note.body, title);
		if (body === note.body) return;
		const { head } = splitNote(note.body);
		await this.update(id, body);
		// Only the title goes back, as it was written: content typed since stays.
		remember(`renamed “${truncate(noteTitle(note.body))}”`, () => {
			const current = this.get(id);
			if (current) return this.update(id, withHead(current.body, head));
		});
	}

	/**
	 * Typing the content ended: saves `content` and records one undo step back to
	 * `before`, the content when typing started (in between, `saveContent` saved it).
	 */
	async setContent(id: string, content: string, before: string) {
		await this.saveContent(id, content);
		const note = this.get(id);
		if (!note || content.trimEnd() === before.trimEnd()) return;
		// Only the content goes back: a title changed since stays.
		remember(`changed “${truncate(noteTitle(note.body))}”`, () => {
			const current = this.get(id);
			if (current) return this.update(id, withContent(current.body, before));
		});
	}

	/** `dd` on the content in the editor: empties it. */
	clearContent(id: string) {
		const note = this.get(id);
		const { content } = splitNote(note?.body ?? '');
		if (note && content) return this.setContent(id, '', content);
	}

	/** `dd`: notes to the trash, with one toast and one Undo. */
	async removeMany(ids: string[]) {
		const removed = ids.flatMap((id) => this.get(id) ?? []);
		if (removed.length === 0) return;
		const gone = new Set(ids);
		this.notes = this.notes.filter((n) => !gone.has(n.id));
		try {
			await api.post('/api/notes/delete', { ids: removed.map((n) => n.id) });
		} catch (err) {
			notifyError(err);
			await this.reload().catch(() => {});
			return;
		}
		const what = removed.length === 1 ? `“${truncate(noteTitle(removed[0].body))}”` : `${removed.length} notes`;
		notifyUndoable(`Deleted ${what}.`, `deleted ${what}`, () => this.restoreMany(removed.map((n) => n.id)));
	}
}

function truncate(text: string, max = 40): string {
	return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
