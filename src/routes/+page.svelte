<script lang="ts">
	// The main list. This file is the composition point: it creates the stores and
	// wires features together (importance notes are passed into the task list as a
	// snippet; the vim cursor through cursorId/renamingId). Feature logic lives in src/lib/features/*.
	import { onMount } from 'svelte';
	import { Clock } from '#lib/core/clock.svelte.ts';
	import { MINUTE } from '#lib/core/time.ts';
	import { CategoriesStore } from '#lib/features/categories/categories.store.svelte.ts';
	import CategoryFilter from '#lib/features/categories/ui/CategoryFilter.svelte';
	import DeviceBanner from '#lib/features/devices/ui/DeviceBanner.svelte';
	import { ImportanceStore } from '#lib/features/importance/importance.store.svelte.ts';
	import ImportanceNote from '#lib/features/importance/ui/ImportanceNote.svelte';
	import { indentPlan, outdentPlan, taskLines } from '#lib/features/tasks/outline.ts';
	import { TasksStore } from '#lib/features/tasks/tasks.store.svelte.ts';
	import TaskList from '#lib/features/tasks/ui/TaskList.svelte';
	import { VimStore } from '#lib/features/vim/vim.store.svelte.ts';
	import VimKeys from '#lib/features/vim/ui/VimKeys.svelte';
	import VimStatus from '#lib/features/vim/ui/VimStatus.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// svelte-ignore state_referenced_locally
	const tasks = new TasksStore(data.tasks);
	// svelte-ignore state_referenced_locally
	const categories = new CategoriesStore(data.categories);
	const importance = new ImportanceStore();
	const clock = new Clock();

	const VIEW_KEY = 'control-panel.view';
	let categoryId = $state<string | null>(null);
	let hideDone = $state(false);

	const visible = $derived(
		tasks.tasks.filter(
			(t) => (categoryId === null || t.categoryId === categoryId) && !(hideDone && t.done)
		)
	);
	const lines = $derived(taskLines(visible));
	const vim = new VimStore({
		lines: () => lines.map((l) => l.id),
		actions: {
			// >>: the tasks go into the task above the topmost one.
			indent: (ids) => {
				const plan = indentPlan(visible, ids);
				return plan ? tasks.nest(plan.ids, plan.parentId) : undefined;
			},
			// <<: the subtasks become tasks again, below their parents.
			outdent: async (ids) => {
				let first: string | null = null;
				for (const { parentId, subtaskIds } of outdentPlan(lines, ids)) {
					const created = await tasks.unnest(parentId, subtaskIds);
					first ??= created;
				}
				return first;
			}
		}
	});
	const selectedIds = $derived(new Set(vim.selectedIds));
	const open = $derived(tasks.tasks.filter((t) => !t.done));
	const openCounts = $derived.by(() => {
		const counts: Record<string, number> = {};
		for (const t of open) if (t.categoryId) counts[t.categoryId] = (counts[t.categoryId] ?? 0) + 1;
		return counts;
	});

	// Recompute importance whenever something that affects deadlines changes.
	const deadlineSignature = $derived(
		tasks.tasks.map((t) => `${t.id}:${t.done}:${t.dueAt}:${t.estimateMinutes}`).join('|')
	);
	$effect(() => {
		void deadlineSignature;
		importance.refresh();
	});

	onMount(() => {
		try {
			const saved = JSON.parse(localStorage.getItem(VIEW_KEY) ?? '{}');
			if (categories.categories.some((c) => c.id === saved.categoryId)) categoryId = saved.categoryId;
			hideDone = saved.hideDone === true;
		} catch {
			// ignore a corrupt saved view
		}

		const stopClock = clock.start();
		const timer = setInterval(() => importance.refresh(), 5 * MINUTE);
		// Pick up changes made elsewhere (another device, or Claude) when returning to the tab.
		const onVisible = () => {
			if (document.visibilityState !== 'visible') return;
			tasks.reload().catch(() => {});
			importance.refresh();
		};
		document.addEventListener('visibilitychange', onVisible);
		return () => {
			stopClock();
			clearInterval(timer);
			document.removeEventListener('visibilitychange', onVisible);
		};
	});

	function saveView() {
		localStorage.setItem(VIEW_KEY, JSON.stringify({ categoryId, hideDone }));
	}
</script>

<svelte:head><title>Tasks</title></svelte:head>

<DeviceBanner device={data.device} />
<VimKeys {vim} />
<VimStatus {vim} />

<div class="toolbar">
	<CategoryFilter
		categories={categories.categories}
		counts={openCounts}
		total={open.length}
		bind:selected={() => categoryId, (value) => ((categoryId = value), saveView())}
	/>
	<label class="hide-done">
		<input
			type="checkbox"
			class="check small"
			bind:checked={() => hideDone, (value) => ((hideDone = value), saveView())}
		/>
		Hide done
	</label>
</div>

<TaskList
	tasks={visible}
	store={tasks}
	categories={categories.categories}
	now={clock.now}
	tz={clock.tz}
	cursorId={vim.cursorId}
	{selectedIds}
	renamingId={vim.renamingId}
	onpick={(id) => vim.pick(id)}
	onrenamed={() => vim.stopRenaming()}
	draft={vim.draft}
	draftDefaults={{ categoryId }}
	ondraftdone={(task) => vim.stopDraft(task?.id ?? null)}
>
	{#snippet empty()}
		<p class="empty">Nothing here yet. Press <kbd>o</kbd> to add a task.</p>
	{/snippet}
	{#snippet note(task)}
		<ImportanceNote importance={importance.for(task.id)} />
	{/snippet}
</TaskList>

<style>
	.toolbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 10px;
		margin: 0 0 12px;
	}
	.empty {
		padding: 40px 0;
		text-align: center;
		color: var(--text-3);
	}
	kbd {
		padding: 0 5px;
		border: 1px solid var(--border-strong);
		border-radius: 4px;
		font: inherit;
		font-size: 12px;
		color: var(--text-2);
	}
	.hide-done {
		display: flex;
		align-items: center;
		gap: 7px;
		font-size: 13px;
		color: var(--text-2);
		cursor: pointer;
	}
</style>
