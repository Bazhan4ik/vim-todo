// Browser-side category state.
import { api } from '#lib/core/api.ts';
import { notifyError } from '#lib/core/notify.svelte.ts';
import type { Category } from './types';

export class CategoriesStore {
	categories = $state<Category[]>([]);

	constructor(initial: Category[]) {
		this.categories = initial;
	}

	name(id: string | null): string | null {
		return this.categories.find((c) => c.id === id)?.name ?? null;
	}

	/** Adds a category at the end (settings page). */
	async create(name: string) {
		try {
			this.categories.push(await api.post<Category>('/api/categories', { name }));
		} catch (err) {
			notifyError(err);
		}
	}

	/**
	 * Adds a category right after `after` (null = first) and moves `taskIds` into it.
	 * Returns the new category, or null if it failed.
	 */
	async insert(name: string, after: string | null, taskIds: string[]): Promise<Category | null> {
		try {
			const created = await api.post<Category>('/api/categories', { name, after, taskIds });
			const ids = this.categories.map((c) => c.id);
			ids.splice(after === null ? 0 : ids.indexOf(after) + 1, 0, created.id);
			this.#applyOrder(ids, [created]);
			return created;
		} catch (err) {
			notifyError(err);
			return null;
		}
	}

	/** Puts the categories in the order of `ids`. */
	async reorder(ids: string[]) {
		this.#applyOrder(ids);
		try {
			await api.post('/api/categories/reorder', { ids });
		} catch (err) {
			notifyError(err);
			this.categories = await api.get<Category[]>('/api/categories').catch(() => this.categories);
		}
	}

	/**
	 * Deletes a category and moves its tasks to the trash. Returns what Undo needs, or
	 * null if it failed.
	 */
	async removeWithTasks(id: string): Promise<{ category: Category; taskIds: string[] } | null> {
		try {
			const result = await api.delete<{ category: Category; taskIds: string[] }>(
				`/api/categories/${id}?tasks=delete`
			);
			this.categories = this.categories.filter((c) => c.id !== id);
			return result;
		} catch (err) {
			notifyError(err);
			return null;
		}
	}

	/** Puts back a category deleted moments ago, with its id and place. */
	async restore(category: Category): Promise<boolean> {
		try {
			await api.post('/api/categories/restore', category);
			this.categories = [...this.categories, category].sort((a, b) => a.order - b.order);
			return true;
		} catch (err) {
			notifyError(err);
			return false;
		}
	}

	#applyOrder(ids: string[], added: Category[] = []) {
		const byId = new Map([...this.categories, ...added].map((c) => [c.id, c]));
		this.categories = ids.flatMap((id, order) => {
			const category = byId.get(id);
			return category ? [{ ...category, order }] : [];
		});
	}

	async rename(id: string, name: string) {
		try {
			const saved = await api.patch<Category>(`/api/categories/${id}`, { name });
			const index = this.categories.findIndex((c) => c.id === id);
			if (index !== -1) this.categories[index] = saved;
		} catch (err) {
			notifyError(err);
		}
	}

	async remove(id: string) {
		try {
			await api.delete(`/api/categories/${id}`);
			this.categories = this.categories.filter((c) => c.id !== id);
		} catch (err) {
			notifyError(err);
		}
	}
}
