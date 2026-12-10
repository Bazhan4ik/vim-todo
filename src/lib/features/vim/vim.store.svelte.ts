// Browser state for vim-style navigation: which line the cursor is on, which lines are
// selected (select mode, `v`), which lines are yanked (`y`, waiting for `p`), which are
// folded (`za`), whether a title is being edited, and where a new task is being opened.
//
// There are up to three panes, each with its own cursor: the list, a details pane that
// `l` opens for the cursor's line (and `h` closes), and a pane on the left (`leftPane`,
// e.g. the day) that `h` opens from the list (and `l` closes). While one of them is
// open, keys move (and edit) there; the list cursor stays where it was. `gt` / `gT` ask the page to switch
// tabs; the cursor stays on the same line if the new tab has it. With tabs, `k` on the
// first line (or `gg`, except in the details) puts the cursor on the tab bar, where `h` / `l` switch
// tabs and `j` goes back down. `}` / `{` jump to the next / previous group of lines (the
// page's sections), skipping the lines in between; `G` goes to the last line, `H` / `M` / `L`
// to the highest / middle / lowest line on screen, and Ctrl+D / Ctrl+U half a screen down / up.
// A count before a move repeats it (`5j`), and before `G` / `gg` goes to that line
// (`12G`); `numbers` are the line numbers to show for that, relative to the cursor.
// The page scrolls to keep the cursor on screen (`reveal`), and `zz` centers it.
// `/` starts a search, `n` / `N` go to the next / previous match (see `SearchOptions`).
// The page can put `header` lines above the list (e.g. the task being worked on): the
// cursor moves onto them like onto any line, but they have no number and their keys are
// the page's. A tab can have a cursor of its own instead of lines (`keys`, e.g. the
// week's grid): only the tab bar is handled here, and its keys go to the page.
//
// On a device that can only view (`readOnly`), the keys that would change something do
// nothing; moving, folding, the details pane and the tabs still work.
//
// Knows nothing about tasks: the page gives it the line ids of both panes and the
// actions to run on lines, and passes the cursor state into its components.
import {
	centerBy,
	jump,
	lineNumbers,
	move,
	pageMove,
	place,
	resolve,
	revealBy,
	screenEdge,
	span,
	START,
	wholly,
	type Box,
	type Cursor
} from './cursor';
import { CHANGING_COMMANDS, REGISTER_TIMEOUT_MS, SCROLL_MARGIN_PX, type ActionCommand, type Command } from './keymap';

const SCREEN_EDGES = { 'screen-top': 'top', 'screen-middle': 'middle', 'screen-bottom': 'bottom' } as const;

/**
 * The keys that work on a header line as on any line (moves, `l` / `h` for its details,
 * `u`); the others go to `HeaderOptions.run`.
 */
const HEADER_SHARED: ReadonlySet<Command> = new Set<Command>([
	'down',
	'up',
	'next-section',
	'previous-section',
	'bottom',
	'screen-top',
	'screen-middle',
	'screen-bottom',
	'half-page-down',
	'half-page-up',
	'center',
	'to-tabs',
	'left',
	'right',
	'undo',
	'cancel',
	'search',
	'search-next',
	'search-previous'
]);

/** The group of the header lines, for `}` / `{` (no list line's group). */
const HEADER_GROUP = '\0header';

/**
 * Runs a command on `ids`, the lines it applies to in list order: the selected lines in
 * select mode, otherwise just the cursor's line. May resolve to the id of the line the
 * cursor should move to afterwards.
 */
export type LinesAction = (ids: string[]) => Promise<string | null | void> | void;

export interface VimOptions {
	/** The ids of the lines on screen (titles, tasks, subtasks), in display order. */
	lines: () => string[];
	/**
	 * Lines with the same group can be selected together; in select mode the cursor
	 * can't leave the group it started in. `}` / `{` jump from group to group. Groups
	 * must be runs of consecutive lines. Without it, everything is one group.
	 */
	group?: (id: string) => string;
	/** What each action command does. A command without an action does nothing. */
	actions?: Partial<Record<ActionCommand, LinesAction>>;
	/**
	 * `p`: put the yanked lines `registerIds` below line `targetId` (the cursor's line,
	 * null when the list is empty). May resolve to the line to put the cursor on, or to
	 * `false` when they can't go there, which keeps them yanked.
	 */
	paste?: (registerIds: string[], targetId: string | null) => Promise<string | null | false | void> | void;
	/** `u`: undo the last change. */
	undo?: () => unknown;
	/**
	 * Set on a device that can only view: called instead of any command that would change
	 * something (`changing`, editing or clearing a details line), e.g. to say why.
	 */
	readOnly?: () => void;
	/**
	 * The commands that change something, which `readOnly` refuses; default
	 * `CHANGING_COMMANDS`. A tab with `keys` may mean other things by them (on the
	 * Calendar tab, Enter only opens an event's details).
	 */
	changing?: ReadonlySet<Command>;
	/** The details pane. Without it, `l` does nothing. */
	details?: DetailsOptions;
	/** The pane on the left. Without it, `h` in the list does nothing. */
	leftPane?: LeftPaneOptions;
	/** Folding (`za`). Without it, `za` does nothing. */
	folds?: FoldOptions;
	/**
	 * `gt` / `gT` (or `h` / `l` on the tab bar): go to the next (1) or previous (-1) tab.
	 * Call `resetModes` when the tab changes. Without it there is no tab bar to go to.
	 */
	switchTab?: (delta: 1 | -1) => void;
	/**
	 * A tab with a cursor of its own instead of lines (e.g. the Calendar tab's week):
	 * while the cursor is off the tab bar, every key but `gt` / `gT` goes here, and `j`
	 * on the tab bar goes back into it. Returns 'tabs' to put the cursor on the tab bar.
	 */
	keys?: (command: Command, count?: number) => 'tabs' | void;
	/** Lines above the list that aren't part of it. */
	header?: HeaderOptions;
	/** Search: `/`, `n`, `N`. Without it they do nothing. */
	search?: SearchOptions;
	/**
	 * Where lines are on screen, to keep the cursor there (`reveal`), for `H` / `L`,
	 * Ctrl+D / Ctrl+U and `zz`. Without it they do nothing.
	 */
	screen?: Screen;
}

/** The visible part of the list (see screen.ts for the window). */
export interface Screen {
	/**
	 * The part of the screen line `id` takes, without the lines inside it (a task's
	 * subtasks); null if it isn't drawn.
	 */
	box: (id: string) => Box | null;
	/** How tall the visible area is, in px. */
	height: () => number;
	/** Scrolls by `px` (down when positive). */
	scrollBy: (px: number) => void;
	/** Scrolls to the very top, where the tab bar is. */
	scrollToTop: () => void;
}

/**
 * Search, as in vim: `/` asks the page for what to look for (`open`), and while it is typed
 * the cursor shows the first match after it (`beginSearch`, `previewSearch`, `endSearch`);
 * `n` / `N` go to the next / previous match (`next`). Lines are found by id: what they say is
 * the page's. A search goes through `searchLines`, from `searchStart`.
 */
export interface SearchOptions {
	/**
	 * Every list line a search goes through, in display order, also those folded away
	 * (`lines` leaves them out); going to one opens the folds over it.
	 */
	lines: () => string[];
	/** `/`: e.g. an input for what to look for. */
	open: () => void;
	/** `n` (1) / `N` (-1), `count` times. */
	next: (delta: 1 | -1, count: number) => void;
	/** Esc with nothing else to stop: e.g. no more highlighting the matches. */
	clear?: () => void;
}

/**
 * A folded line hides the lines under it; `lines` should then leave them out (see
 * `foldedIds`). The cursor never stays hidden: folding takes it to the folded line,
 * and moving it to a hidden line (e.g. after a paste) opens the folds over that line.
 */
export interface FoldOptions {
	/** Whether line `id` can fold, i.e. has lines under it. */
	canFold: (id: string) => boolean;
	/** The line `id` is under (folding that one hides it), or null. Also asked for hidden lines. */
	parent: (id: string) => string | null;
	/** Folded from the start, e.g. as they were last time. */
	initial?: readonly string[];
	/** Called with all folded lines whenever folds change, e.g. to remember them. */
	onchange?: (ids: string[]) => void;
}

/**
 * Lines above the list, e.g. the task being worked on. The cursor moves onto them with
 * `j` / `k`, `{`, `H`... like onto any line, and `l` opens their details if
 * `DetailsOptions.canOpen` says so, but they have no number (line 1 is the list's first
 * line, for `12G`), select mode and `}` / `{` treat them as a group of their own, and
 * every other key on them (Enter, `dd`, ...) goes to `run`.
 */
export interface HeaderOptions {
	/** Their ids, in display order (none while there is nothing to show). */
	lines: () => string[];
	/** A key on header line `id`: e.g. Enter (toggle), `dd` (delete). */
	run: (id: string, command: Command) => void;
}

/**
 * A pane left of the list that isn't about any one line (e.g. the day's timetable): `h`
 * from the list opens it, `l` closes it and the cursor is back in the list. In it, `j` /
 * `k` move its cursor one line (with a count, that many), `gg` / `G` to its first / last
 * line (with a count, to that line), `H` / `M` / `L` to the highest / middle / lowest
 * line in view and `zz` centres the cursor (with `screen`); `v` selects lines from where
 * it was pressed to the cursor (Esc stops), `i` starts a new item over the selection or
 * the cursor's line (`leftDraft`), `dd` deletes what is there (`delete`), `u` undoes.
 */
export interface LeftPaneOptions {
	/** Its lines, in display order. */
	lines: () => string[];
	/** Where its cursor starts each time it opens; default the first line. */
	start?: () => string | null;
	/** Where its lines are in its own scrolling area; it opens with the cursor centred. */
	screen?: Screen;
	/** `dd`: delete what is on `ids` (the selection, or the cursor's line), in order. */
	delete?: (ids: string[]) => unknown;
}

export interface DetailsOptions {
	/** Whether list line `id` has details, i.e. `l` on it opens them. */
	canOpen: (id: string) => boolean;
	/** The lines of the details pane of list line `openedId`, in display order. */
	lines: (openedId: string) => string[];
	/** Where the cursor starts when the details open; default the first line. */
	start?: (openedId: string) => string;
	/** `dd` on details line `line` of list line `openedId`: e.g. empty that property. */
	clear?: (openedId: string, line: string) => unknown;
	/**
	 * Whether editing details line `line` changes something; default every line does.
	 * With `readOnly`, the other lines still "edit" (e.g. a link line opens its link).
	 */
	editable?: (openedId: string, line: string) => boolean;
}

/** Where the cursor was when a search began (on the tab bar or not), and how far down the screen its line was. */
interface SearchFrom {
	cursor: Cursor;
	onTabs: boolean;
	top: number | null;
}

export class VimStore {
	#options: VimOptions;
	#cursor = $state<Cursor>(START);
	/** Where select mode started; null outside select mode. */
	#anchor = $state<Cursor | null>(null);

	/** The line the cursor is on (null when the list is empty), maybe a header line. */
	cursorId = $derived.by(() => resolve(this.#lines(), this.#cursor));
	/** Each list line's number to show (see `lineNumbers`): lines away from the cursor. */
	numbers = $derived.by(() => lineNumbers(this.#options.lines(), this.tabsFocused ? null : this.cursorId));
	selecting = $derived(this.#anchor !== null);
	/** The selected lines in list order, from the anchor to the cursor; empty outside select mode. */
	selectedIds = $derived.by(() => {
		if (!this.#anchor) return [];
		const lines = this.#lines();
		return span(lines, resolve(lines, this.#anchor), this.cursorId);
	});
	/**
	 * The lines yanked with `y`, in list order, until `p` pastes them, Esc drops them or
	 * REGISTER_TIMEOUT_MS passes. What that means for the lines (e.g. hiding them) is up
	 * to the page.
	 */
	register = $state<string[] | null>(null);
	#registerTimer: ReturnType<typeof setTimeout> | undefined;
	/** The line whose title is being edited inline, if any. */
	renamingId = $state<string | null>(null);
	/** Where a new task is being typed (`o` / `O`), relative to the line it was opened from. */
	draft = $state<{ anchorId: string | null; side: 'above' | 'below' } | null>(null);
	/** The folded lines (`za`), whose lines under them are off screen. */
	foldedIds = $state<ReadonlySet<string>>(new Set());

	#openedId = $state<string | null>(null);
	#detailCursor = $state<Cursor>(START);
	/**
	 * The list line whose details are open; null when closed. Closes by itself if that
	 * line goes away (deleted, yanked).
	 */
	openedId = $derived.by(() => {
		const id = this.#openedId;
		return id !== null && this.#options.details?.canOpen(id) ? id : null;
	});
	/** The details line the cursor is on, while the details are open. */
	detailCursorId = $derived.by(() =>
		this.openedId ? resolve(this.#options.details!.lines(this.openedId), this.#detailCursor) : null
	);
	/** The details line being edited, if any. */
	detailEditingId = $state<string | null>(null);

	#leftOpen = $state(false);
	#leftCursor = $state<Cursor>(START);
	/** The pane on the left is open (and has the keys). */
	leftOpen = $derived.by(() => this.#leftOpen && !!this.#options.leftPane);
	/** Its line the cursor is on, while it is open. */
	leftCursorId = $derived.by(() => (this.leftOpen ? resolve(this.#options.leftPane!.lines(), this.#leftCursor) : null));
	/** Where `v` was pressed in it; null outside select mode. */
	#leftAnchor = $state<Cursor | null>(null);
	leftSelecting = $derived(this.#leftAnchor !== null);
	/** Its selected lines, in order, from the anchor to the cursor; empty outside select mode. */
	leftSelectedIds = $derived.by(() => {
		if (!this.#leftAnchor || !this.leftOpen) return [];
		const lines = this.#options.leftPane!.lines();
		return span(lines, resolve(lines, this.#leftAnchor), this.leftCursorId);
	});
	/** The lines a new item is being typed over (`i`), in order; null when none is. */
	leftDraft = $state<string[] | null>(null);
	/** Set when it opens: the next `revealLeft` centres the cursor. */
	#centerLeft = false;
	/** Set by `H` / `M` / `L` in it, whose line is in view already: the next `revealLeft` leaves it be. */
	#keepLeftScroll = false;

	/** Set by `H` / `L`, whose line is in view already: the next `reveal` leaves the page be. */
	#keepScroll = false;

	/** Where the cursor was when the search being typed began; null when none is. */
	#searchFrom: SearchFrom | null = null;

	#onTabs = $state(false);
	/** The cursor is on the tab bar (the list cursor waits where it was). */
	tabsFocused = $derived(this.#onTabs);

	constructor(options: VimOptions) {
		this.#options = options;
		this.foldedIds = new Set(options.folds?.initial);
	}

	/**
	 * Runs a command; `count` is a number typed before it. `j` / `k` move that many lines
	 * (`k` stops at the first line; only `k` on it goes to the tab bar), `G` / `gg` go to
	 * that line (from 1). Other commands ignore it.
	 */
	run(command: Command, count?: number) {
		if (command === 'next-tab' || command === 'previous-tab') {
			return this.#options.switchTab?.(command === 'next-tab' ? 1 : -1);
		}
		const keys = this.#options.keys;
		if (keys && !this.tabsFocused) {
			if (this.#refuses(command)) return this.#options.readOnly!();
			if (keys(command, count) === 'tabs' && this.#options.switchTab) this.#onTabs = true;
			return;
		}
		if (this.leftOpen) return this.#runInLeft(command, count);
		// In the details, `gg` goes to their first line instead; with a count, to that line.
		if (command === 'to-tabs' && count === undefined) {
			return this.openedId ? this.#runInDetails(command) : this.#toTabs();
		}
		if (this.tabsFocused) return this.#runOnTabs(command, count);
		if (this.openedId) return this.#runInDetails(command, count);
		if (this.cursorId && !HEADER_SHARED.has(command) && this.#headerLines().includes(this.cursorId)) {
			return this.#options.header!.run(this.cursorId, command);
		}
		if (this.#refuses(command)) return this.#options.readOnly!();
		switch (command) {
			case 'right':
				return this.#openDetails(this.cursorId);
			case 'left':
				return this.#openLeft();
			case 'down':
				return this.#move(count ?? 1);
			case 'to-tabs':
				return this.#toLine(count!);
			case 'up':
				// Above the first line: the tab bar (not in select mode, which stays in the list).
				if (this.#options.switchTab && !this.selecting && this.#atTop()) {
					this.#onTabs = true;
					return;
				}
				return this.#move(-(count ?? 1));
			case 'next-section':
				return this.#jump(1);
			case 'previous-section':
				return this.#jump(-1);
			case 'bottom':
				return count === undefined ? this.#toBottom() : this.#toLine(count);
			case 'screen-top':
				return this.#toScreenEdge('top');
			case 'screen-middle':
				return this.#toScreenEdge('middle');
			case 'screen-bottom':
				return this.#toScreenEdge('bottom');
			case 'half-page-down':
				return this.#halfPage(1);
			case 'half-page-up':
				return this.#halfPage(-1);
			case 'center':
				return this.#center();
			case 'select':
				return this.selecting ? this.stopSelecting() : this.#startSelecting();
			case 'cancel':
				// Esc backs out one step: first the selection, then the register, then a
				// search's highlighting.
				if (this.selecting) return this.stopSelecting();
				return this.#cancel();
			case 'search':
			case 'search-next':
			case 'search-previous':
				return this.#search(command, count);
			case 'yank':
				return this.#yank();
			case 'paste':
				return this.#paste();
			case 'undo':
				this.stopSelecting();
				this.#options.undo?.();
				return;
			case 'edit':
				this.stopSelecting();
				this.draft = null;
				this.renamingId = this.cursorId;
				return;
			case 'open-below':
				return this.#open('below');
			case 'open-above':
				return this.#open('above');
			case 'fold':
				return this.#fold('toggle');
			case 'fold-open':
				return this.#fold('open');
			case 'fold-close':
				return this.#fold('close');
			default:
				return this.#act(command);
		}
	}

	/**
	 * Moves the cursor to a list line the user clicked. While details are open, clicking
	 * another line that has details shows those instead; any other line closes them.
	 */
	pick(id: string) {
		this.closeLeft();
		this.goTo(id);
		if (!this.openedId) return;
		if (this.#options.details?.canOpen(id)) this.#openDetails(id);
		else this.closeDetails();
	}

	/** Moves the cursor to line `id`, opening the folds that hide it (e.g. to a search's match). */
	goTo(id: string) {
		this.#onTabs = false;
		this.#reveal(id);
		this.#cursor = place(this.#lines(), id);
	}

	/**
	 * The lines a search goes through, in order: the header lines, then every list line
	 * (folded away or not, see `SearchOptions.lines`). In select mode only those of the
	 * selection's group that are on screen, as the cursor can't leave it.
	 */
	searchLines(): string[] {
		if (this.selecting) return this.#movableLines();
		return [...this.#headerLines(), ...(this.#options.search?.lines() ?? this.#options.lines())];
	}

	/**
	 * The line a search starts from (it looks at the lines after it, then from the top):
	 * while one is typed, the line the cursor was on when it began; else the cursor's.
	 * Null from the tab bar.
	 */
	searchStart(): string | null {
		const from = this.#searchFrom;
		if (!from) return this.tabsFocused ? null : this.cursorId;
		return from.onTabs ? null : resolve(this.#lines(), from.cursor);
	}

	/** A search is being typed: remembers where the cursor is, to go back there if it is cancelled. */
	beginSearch() {
		const box = !this.tabsFocused && this.cursorId ? (this.#options.screen?.box(this.cursorId) ?? null) : null;
		this.#searchFrom = { cursor: this.#cursor, onTabs: this.#onTabs, top: box?.top ?? null };
	}

	/**
	 * While a search is typed, the cursor shows where it would go: on line `id` (if that is
	 * folded away, on the line it is under; the folds stay shut), or, with null (nothing
	 * typed, no match), back where it was. As in vim, the page scrolls from where it was when
	 * the search began, only as far as needed, so typing never leaves it somewhere else.
	 */
	previewSearch(id: string | null) {
		const from = this.#searchFrom;
		if (!from) return;
		const lines = this.#lines();
		let at = id;
		while (at && !lines.includes(at)) at = this.#options.folds?.parent(at) ?? null;
		this.#searchTo(from, at);
	}

	/**
	 * The search typed is done: the cursor goes to line `id` (opening the folds over it), or
	 * with null (cancelled, or nothing found) back where it was, the page scrolled back as
	 * it was too.
	 */
	endSearch(id: string | null) {
		const from = this.#searchFrom;
		this.#searchFrom = null;
		if (!from) return;
		if (id !== null) return this.goTo(id);
		this.#searchTo(from, null);
	}

	/** The search typed stops where it is (e.g. the input lost the focus): the cursor stays. */
	stopSearch() {
		this.#searchFrom = null;
	}

	/**
	 * Takes the cursor off the tab bar, back to where it was (e.g. on a tab switched to
	 * from a list, as the cursor was in the list).
	 */
	leaveTabs() {
		if (this.#options.keys) this.#onTabs = false;
		else if (this.cursorId) this.pick(this.cursorId);
	}

	/**
	 * Scrolls so the cursor is on screen: its line with SCROLL_MARGIN_PX to spare, or the
	 * top of the page for the tab bar. Called whenever the cursor moves (see VimKeys).
	 */
	reveal() {
		const screen = this.#options.screen;
		if (this.#keepScroll) {
			this.#keepScroll = false;
			return;
		}
		if (!screen) return;
		if (this.tabsFocused) return screen.scrollToTop();
		const box = this.cursorId ? screen.box(this.cursorId) : null;
		const by = box ? revealBy(box, screen.height(), SCROLL_MARGIN_PX) : 0;
		if (by) screen.scrollBy(by);
	}

	/** Moves the left pane's cursor to a line the user clicked. */
	pickLeft(id: string) {
		if (this.leftOpen) this.#leftCursor = place(this.#options.leftPane!.lines(), id);
	}

	closeLeft() {
		this.#leftOpen = false;
		this.#leftAnchor = null;
		this.leftDraft = null;
	}

	/** Ends the new item over the pane's lines (saved or cancelled). */
	stopLeftDraft() {
		this.leftDraft = null;
	}

	/**
	 * Scrolls the pane on the left so its cursor is in view (centred when it has just
	 * opened), like `reveal` for the list. Called whenever that cursor moves (see VimKeys).
	 */
	revealLeft() {
		const screen = this.#options.leftPane?.screen;
		const id = this.leftCursorId;
		if (this.#keepLeftScroll) {
			this.#keepLeftScroll = false;
			return;
		}
		const box = screen && id ? screen.box(id) : null;
		if (!box) return;
		const by = this.#centerLeft ? centerBy(box, screen!.height()) : revealBy(box, screen!.height(), SCROLL_MARGIN_PX);
		this.#centerLeft = false;
		if (by) screen!.scrollBy(by);
	}

	/** Moves the details cursor to a line the user clicked. */
	pickDetail(id: string) {
		if (this.openedId) this.#detailCursor = place(this.#options.details!.lines(this.openedId), id);
	}

	/** Starts editing a details line (`i`, Enter, or a click). */
	editDetail(id: string) {
		this.pickDetail(id);
		const { readOnly, details } = this.#options;
		if (readOnly && this.openedId && (details?.editable?.(this.openedId, id) ?? true)) return readOnly();
		this.detailEditingId = id;
	}

	stopEditingDetail() {
		this.detailEditingId = null;
	}

	closeDetails() {
		this.#openedId = null;
		this.detailEditingId = null;
	}

	stopSelecting() {
		this.#anchor = null;
	}

	/** Ends select mode, renaming, the draft and the panes; e.g. when switching tabs. The register stays. */
	resetModes() {
		this.stopSelecting();
		this.renamingId = null;
		this.draft = null;
		this.closeDetails();
		this.closeLeft();
	}

	/** Opens a folded line (e.g. clicking the "Hiding …" under it). */
	unfold(id: string) {
		this.#setFolds([id], false);
	}

	stopRenaming() {
		this.renamingId = null;
	}

	/** Ends the draft; moves the cursor onto the new task if one was created. */
	stopDraft(createdId: string | null) {
		this.draft = null;
		if (createdId) this.pick(createdId);
	}

	/** `l` from the list: the cursor moves into the details of line `id`, if it has any. */
	#openDetails(id: string | null) {
		const details = this.#options.details;
		if (!id || !details?.canOpen(id)) return;
		this.stopSelecting();
		this.renamingId = null;
		this.draft = null;
		this.detailEditingId = null;
		this.#openedId = id;
		const lines = details.lines(id);
		this.#detailCursor = place(lines, details.start?.(id) ?? lines[0]);
	}

	/** `h` from the list: the cursor moves into the pane on the left, at its start line. */
	#openLeft() {
		const pane = this.#options.leftPane;
		if (!pane) return;
		this.stopSelecting();
		this.renamingId = null;
		this.draft = null;
		this.#leftOpen = true;
		this.#centerLeft = true;
		const lines = pane.lines();
		this.#leftCursor = place(lines, pane.start?.() ?? lines[0]);
	}

	/** Keys while the pane on the left is open (see `LeftPaneOptions`); the others do nothing. */
	#runInLeft(command: Command, count?: number) {
		const pane = this.#options.leftPane!;
		const lines = pane.lines();
		switch (command) {
			case 'down':
			case 'up':
				this.#leftCursor = move(lines, this.#leftCursor, (command === 'down' ? 1 : -1) * (count ?? 1));
				return;
			case 'to-tabs':
			case 'bottom': {
				if (!lines.length) return;
				const line = count ?? (command === 'bottom' ? lines.length : 1);
				this.#leftCursor = place(lines, lines[Math.max(1, Math.min(line, lines.length)) - 1]);
				return;
			}
			case 'screen-top':
			case 'screen-middle':
			case 'screen-bottom': {
				const screen = pane.screen;
				const id = screen && screenEdge(lines, screen.box, screen.height(), SCREEN_EDGES[command]);
				if (!id || id === this.leftCursorId) return;
				const box = screen.box(id);
				this.#keepLeftScroll = box !== null && wholly(box, screen.height());
				this.#leftCursor = place(lines, id);
				return;
			}
			case 'center': {
				const screen = pane.screen;
				const box = screen && this.leftCursorId ? screen.box(this.leftCursorId) : null;
				if (box) screen!.scrollBy(centerBy(box, screen!.height()));
				return;
			}
			case 'select':
				this.#leftAnchor = this.#leftAnchor ? null : this.leftCursorId ? place(lines, this.leftCursorId) : null;
				return;
			case 'cancel':
				this.#leftAnchor = null;
				return;
			case 'edit':
			case 'delete': {
				if (this.#options.readOnly) return this.#options.readOnly();
				const ids = this.leftSelecting ? this.leftSelectedIds : this.leftCursorId ? [this.leftCursorId] : [];
				this.#leftAnchor = null;
				if (!ids.length) return;
				if (command === 'edit') this.leftDraft = ids;
				else pane.delete?.(ids);
				return;
			}
			case 'undo':
				this.#options.undo?.();
				return;
			case 'right':
				return this.closeLeft();
		}
	}

	/**
	 * Keys while the details are open: move (`j` / `k`, `gg` / `G` to the first / last
	 * line), edit, clear (`dd`), go back, undo. Everything else is a list command and
	 * waits until the details are closed.
	 */
	#runInDetails(command: Command, count?: number) {
		const lines = this.#options.details!.lines(this.openedId!);
		switch (command) {
			case 'down':
			case 'up':
				this.#detailCursor = move(lines, this.#detailCursor, (command === 'down' ? 1 : -1) * (count ?? 1));
				return;
			case 'to-tabs':
			case 'bottom': {
				if (!lines.length) return;
				const line = count ?? (command === 'bottom' ? lines.length : 1);
				this.#detailCursor = place(lines, lines[Math.min(line, lines.length) - 1]);
				return;
			}
			case 'edit':
			case 'toggle':
				if (this.detailCursorId) this.editDetail(this.detailCursorId);
				return;
			case 'delete':
				if (!this.detailCursorId) return;
				if (this.#options.readOnly) return this.#options.readOnly();
				this.#options.details!.clear?.(this.openedId!, this.detailCursorId);
				return;
			case 'left':
				return this.closeDetails();
			case 'undo':
				this.#options.undo?.();
				return;
		}
	}

	/**
	 * Keys on the tab bar: `h` / `l` switch tabs (the cursor stays here to keep going),
	 * `j` goes to the first line, `G` to the last and `H` / `M` / `L` to the highest /
	 * middle / lowest on screen, `u` undoes, Esc puts yanked lines back (or stops highlighting
	 * a search), `/`, `n` / `N` search from the top. Nothing else.
	 * On a tab with `keys`, `j` goes back to its cursor and the other moves do nothing.
	 */
	#runOnTabs(command: Command, count?: number) {
		const own = !!this.#options.keys;
		switch (command) {
			case 'left':
			case 'right':
				this.#onTabs = true;
				this.#options.switchTab?.(command === 'right' ? 1 : -1);
				return;
			case 'down': {
				if (own) {
					this.#onTabs = false;
					return;
				}
				// The tab bar is line 0: `j` goes to the first line (a header line if there
				// is one, else line 1), `3j` to line 3.
				if (count !== undefined) return this.#toLine(count);
				const lines = this.#lines();
				if (!lines.length) return;
				this.#onTabs = false;
				this.#cursor = place(lines, lines[0]);
				return;
			}
			case 'to-tabs': // only with a count, see `run`
			case 'bottom':
				if (own) return;
				if (count !== undefined) return this.#toLine(count);
				this.#onTabs = false;
				return this.#toBottom();
			case 'screen-top':
			case 'screen-middle':
			case 'screen-bottom':
				if (own) return;
				return this.#toScreenEdge(SCREEN_EDGES[command]);
			case 'undo':
				this.#options.undo?.();
				return;
			case 'cancel':
				return this.#cancel();
			case 'search':
			case 'search-next':
			case 'search-previous':
				return this.#search(command, count);
		}
	}

	/** On a device that can only view, `command` changes something, so it doesn't run. */
	#refuses(command: Command): boolean {
		return !!this.#options.readOnly && (this.#options.changing ?? CHANGING_COMMANDS).has(command);
	}

	/**
	 * Puts the cursor on line `id` (on screen), or with null back where it was when the
	 * search `from` began; the page scrolls back as it was then, and on to the line if it
	 * is out of view.
	 */
	#searchTo(from: SearchFrom, id: string | null) {
		const before = this.tabsFocused ? null : this.cursorId;
		if (id) {
			this.#onTabs = false;
			this.#cursor = place(this.#lines(), id);
		} else {
			this.#cursor = from.cursor;
			this.#onTabs = from.onTabs;
		}
		const screen = this.#options.screen;
		const start = from.onTabs ? null : resolve(this.#lines(), from.cursor);
		const box = start && from.top !== null ? (screen?.box(start) ?? null) : null;
		if (box) screen!.scrollBy(box.top - from.top!);
		else if (from.onTabs) screen?.scrollToTop();
		this.#keepScroll = false;
		if (id) this.reveal();
		// When the cursor has moved, `reveal` comes next (see VimKeys), with nothing left to do.
		if ((this.tabsFocused ? null : this.cursorId) !== before) this.#keepScroll = true;
	}

	/** Esc outside select mode: puts yanked lines back, else stops highlighting a search's matches. */
	#cancel() {
		if (this.register) return this.#setRegister(null);
		this.#options.search?.clear?.();
	}

	/** `/`, `n`, `N` (from the list or the tab bar): the page's (see `SearchOptions`). */
	#search(command: 'search' | 'search-next' | 'search-previous', count?: number) {
		const search = this.#options.search;
		if (!search) return;
		if (command === 'search') return search.open();
		search.next(command === 'search-next' ? 1 : -1, count ?? 1);
	}

	/** `gg`: straight to the tab bar from the list (select mode ends). */
	#toTabs() {
		if (!this.#options.switchTab) return;
		this.resetModes();
		this.#onTabs = true;
	}

	#atTop(): boolean {
		const lines = this.#lines();
		return lines.length === 0 || this.cursorId === lines[0];
	}

	#startSelecting() {
		if (this.cursorId) this.#anchor = place(this.#lines(), this.cursorId);
	}

	#open(side: 'above' | 'below') {
		this.stopSelecting();
		this.renamingId = null;
		this.draft = { anchorId: this.cursorId, side };
	}

	#targets(): string[] {
		return this.selecting ? this.selectedIds : this.cursorId ? [this.cursorId] : [];
	}

	#yank() {
		const ids = this.#targets();
		this.stopSelecting();
		if (ids.length) this.#setRegister(ids);
	}

	/** Fills or empties the register; a filled one empties itself after the timeout. */
	#setRegister(ids: string[] | null) {
		clearTimeout(this.#registerTimer);
		this.register = ids;
		if (ids) this.#registerTimer = setTimeout(() => this.#setRegister(null), REGISTER_TIMEOUT_MS);
	}

	async #paste() {
		const register = this.register;
		if (!register || !this.#options.paste) return;
		this.stopSelecting();
		// Stop the countdown now: the paste is happening.
		clearTimeout(this.#registerTimer);
		const next = await this.#options.paste(register, this.cursorId);
		if (next === false) {
			if (this.register === register) this.#setRegister(register);
			return;
		}
		this.#setRegister(null);
		if (next) this.pick(next);
	}

	/**
	 * `za`: folds the cursor's line, or opens it if folded. On a line that can't fold, it
	 * folds the line it is under (a subtask's task), like vim closes the fold the cursor
	 * is in, and the cursor goes there. In select mode it applies to every selected line
	 * that can fold: they all open if they were all folded, else they all fold.
	 * `zo` only opens and `zc` only folds; `zc` on a line already folded folds the one
	 * it is under (a task's category), like vim closes the next fold out.
	 */
	#fold(how: 'toggle' | 'open' | 'close') {
		const folds = this.#options.folds;
		const cursorId = this.cursorId;
		if (!folds || !cursorId) return;
		if (this.selecting) {
			const ids = this.selectedIds.filter((id) => folds.canFold(id));
			this.stopSelecting();
			this.#setFolds(ids, how === 'toggle' ? !ids.every((id) => this.foldedIds.has(id)) : how === 'close');
		} else {
			let id = folds.canFold(cursorId) ? cursorId : folds.parent(cursorId);
			if (how === 'close') while (id && this.foldedIds.has(id)) id = folds.parent(id);
			if (!id || !folds.canFold(id)) return;
			this.#setFolds([id], how === 'toggle' ? !this.foldedIds.has(id) : how === 'close');
		}
		// The cursor's line may have folded away: it goes to the line it is under.
		const lines = this.#lines();
		let at: string | null = cursorId;
		while (at && !lines.includes(at)) at = folds.parent(at);
		if (at) this.#cursor = place(lines, at);
	}

	/** Opens the folds that hide line `id`, so the cursor can go there (vim's `zv`). */
	#reveal(id: string) {
		const folds = this.#options.folds;
		if (!folds) return;
		const over: string[] = [];
		for (let at = folds.parent(id); at; at = folds.parent(at)) if (this.foldedIds.has(at)) over.push(at);
		if (over.length) this.#setFolds(over, false);
	}

	#setFolds(ids: string[], folded: boolean) {
		if (ids.length === 0) return;
		const next = new Set(this.foldedIds);
		for (const id of ids) {
			if (folded) next.add(id);
			else next.delete(id);
		}
		this.foldedIds = next;
		this.#options.folds?.onchange?.([...next]);
	}

	#move(delta: number) {
		this.#cursor = move(this.#movableLines(), this.#cursor, delta);
	}

	/**
	 * `}` / `{`: to the first line of the next / previous group. In select mode the cursor
	 * stays in its group, so they go to its last / first line.
	 */
	#jump(delta: 1 | -1) {
		const header = this.#headerLines();
		const group = this.#options.group ?? (() => '');
		this.#cursor = jump(this.#movableLines(), this.#cursor, (id) => (header.includes(id) ? HEADER_GROUP : group(id)), delta);
	}

	/**
	 * `12G` / `12gg`: to line 12 of the list (from 1, header lines not counted; past the
	 * end, the last line). In select mode a line outside the group stops at the group's
	 * nearest end.
	 */
	#toLine(n: number) {
		const lines = this.#options.lines();
		const movable = this.#movableLines().filter((id) => lines.includes(id));
		if (!movable.length) return;
		let id = lines[Math.max(0, Math.min(n, lines.length) - 1)];
		if (!movable.includes(id)) {
			id = lines.indexOf(id) < lines.indexOf(movable[0]) ? movable[0] : movable[movable.length - 1];
		}
		this.#onTabs = false;
		this.#cursor = place(this.#lines(), id);
	}

	/** `G`: to the last line (in select mode, of the group). */
	#toBottom() {
		const lines = this.#movableLines();
		if (lines.length) this.#cursor = place(lines, lines[lines.length - 1]);
	}

	/**
	 * `H` / `M` / `L`: to the highest / middle / lowest line on screen (in select mode, of the group). It
	 * is in view already, so the page stays where it is, even if the line is closer to the
	 * edge than SCROLL_MARGIN_PX (else each `H` would scroll up a little further).
	 */
	#toScreenEdge(edge: 'top' | 'middle' | 'bottom') {
		const screen = this.#options.screen;
		if (!screen) return;
		const id = screenEdge(this.#movableLines(), screen.box, screen.height(), edge);
		if (!id || (id === this.cursorId && !this.#onTabs)) return;
		const box = screen.box(id);
		this.#keepScroll = box !== null && wholly(box, screen.height());
		this.#onTabs = false;
		this.#cursor = place(this.#lines(), id);
	}

	/**
	 * Ctrl+D / Ctrl+U: the cursor goes about half a screen down / up, and the page scrolls
	 * as far, so the cursor keeps its place on screen (like vim).
	 */
	#halfPage(delta: 1 | -1) {
		const screen = this.#options.screen;
		const from = this.cursorId;
		if (!screen || !from) return;
		const top = (id: string) => screen.box(id)?.top ?? null;
		this.#cursor = pageMove(this.#movableLines(), this.#cursor, delta, screen.height() / 2, top);
		const before = top(from);
		const after = this.cursorId ? top(this.cursorId) : null;
		if (before !== null && after !== null) screen.scrollBy(after - before);
	}

	/** `zz`: scrolls so the cursor's line is in the middle of the screen. */
	#center() {
		const screen = this.#options.screen;
		const box = screen && this.cursorId ? screen.box(this.cursorId) : null;
		if (box) screen!.scrollBy(centerBy(box, screen!.height()));
	}

	/** The header lines, then the list's. */
	#lines(): string[] {
		const header = this.#headerLines();
		const lines = this.#options.lines();
		return header.length ? [...header, ...lines] : lines;
	}

	#headerLines(): string[] {
		return this.#options.header?.lines() ?? [];
	}

	/**
	 * All lines, or in select mode just those of the list in the anchor's group (select
	 * mode never starts on a header line, see `HeaderOptions`).
	 */
	#movableLines(): string[] {
		const lines = this.#lines();
		const anchorId = this.#anchor && resolve(lines, this.#anchor);
		if (!anchorId) return lines;
		const group = this.#options.group ?? (() => '');
		const key = group(anchorId);
		return this.#options.lines().filter((id) => group(id) === key);
	}

	/**
	 * Runs an action on the selection or the cursor's line. Select mode ends when the
	 * action finishes (like vim), so the selection stays visible while e.g. a
	 * confirmation is open.
	 */
	async #act(command: ActionCommand) {
		const action = this.#options.actions?.[command];
		const ids = this.#targets();
		if (!action || ids.length === 0) return this.stopSelecting();
		const next = await action(ids);
		this.stopSelecting();
		if (next) this.pick(next);
	}
}
