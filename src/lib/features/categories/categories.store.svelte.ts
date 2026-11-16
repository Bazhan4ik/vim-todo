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

	async create(name: string) {
		try {
			this.categories.push(await api.post<Category>('/api/categories', { name }));
		} catch (err) {
			notifyError(err);
		}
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
