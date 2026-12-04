// Obsidian-style live preview for the Markdown editor: the text is shown formatted
// (headings large, **bold** bold, links as their text, `- ` as a bullet, `- [ ]` as a
// box to tick, ...) with the Markdown signs hidden, except on the lines the cursor is on
// while the editor has the focus, where they show so they can be edited. Only how the
// text looks changes: it stays plain Markdown.
import { HighlightStyle, syntaxHighlighting, syntaxTree } from '@codemirror/language';
import type { Extension, Range } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, WidgetType, type DecorationSet, type ViewUpdate } from '@codemirror/view';
import { tags as t } from '@lezer/highlight';
import type { SyntaxNodeRef } from '@lezer/common';

/** The live preview: use with `markdown({ base: markdownLanguage })` (GFM: strikethrough, tasks). */
export function livePreview(): Extension {
	return [syntaxHighlighting(style), plugin, theme, taskClicks];
}

// How the parts of the text look, signs included (they are dimmed where they show).
const style = HighlightStyle.define([
	{ tag: t.heading, fontWeight: '650' },
	{ tag: t.strong, fontWeight: '650' },
	{ tag: t.emphasis, fontStyle: 'italic' },
	{ tag: t.strikethrough, textDecoration: 'line-through' },
	{ tag: t.monospace, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: '0.9em' },
	{ tag: [t.processingInstruction, t.url, t.labelName, t.contentSeparator], color: 'var(--text-3)' }
]);

const hide = Decoration.replace({});
const line = (cls: string) => Decoration.line({ class: cls });
const mark = (cls: string) => Decoration.mark({ class: cls });

class BulletWidget extends WidgetType {
	eq() {
		return true;
	}
	toDOM() {
		const bullet = document.createElement('span');
		bullet.className = 'cm-md-bullet';
		bullet.textContent = '•';
		return bullet;
	}
}

/** `[ ]` / `[x]` of a task, as a box; clicking it ticks the task (see `taskClicks`). */
class TaskWidget extends WidgetType {
	constructor(readonly checked: boolean) {
		super();
	}
	eq(other: TaskWidget) {
		return other.checked === this.checked;
	}
	toDOM() {
		const box = document.createElement('input');
		box.type = 'checkbox';
		box.className = 'cm-md-task';
		box.checked = this.checked;
		return box;
	}
	ignoreEvent() {
		return false;
	}
}

/** The lines the selection touches, while the editor has the focus: there the signs show. */
function activeLines(view: EditorView): Set<number> {
	const lines = new Set<number>();
	if (!view.hasFocus) return lines;
	const { doc, selection } = view.state;
	for (const range of selection.ranges) {
		for (let n = doc.lineAt(range.from).number; n <= doc.lineAt(range.to).number; n++) lines.add(n);
	}
	return lines;
}

function decorate(view: EditorView): DecorationSet {
	const { doc } = view.state;
	const active = activeLines(view);
	const shown = (pos: number) => active.has(doc.lineAt(pos).number);
	/** Up to `to`, and the space after it if there is one (e.g. "# " before a heading). */
	const withSpace = (to: number) => (doc.sliceString(to, to + 1) === ' ' ? to + 1 : to);
	/** A line decoration on each line from `from` to `to`. */
	const eachLine = (from: number, to: number, deco: Decoration) => {
		for (let n = doc.lineAt(from).number; n <= doc.lineAt(to).number; n++) ranges.push(deco.range(doc.line(n).from));
	};
	const ranges: Range<Decoration>[] = [];

	const enter = (node: SyntaxNodeRef) => {
		const heading = /^(?:ATX|Setext)Heading(\d)$/.exec(node.name);
		if (heading) {
			ranges.push(line(`cm-md-h${heading[1]}`).range(doc.lineAt(node.from).from));
			return;
		}
		switch (node.name) {
			case 'HeaderMark':
				// Setext headings' underline ("===") stays: hiding it would leave an empty line.
				if (node.node.parent?.name.startsWith('ATX') && !shown(node.from)) ranges.push(hide.range(node.from, withSpace(node.to)));
				return;
			case 'EmphasisMark':
			case 'StrikethroughMark':
				if (!shown(node.from)) ranges.push(hide.range(node.from, node.to));
				return;
			case 'CodeMark':
				// Inline code's backticks; a code block's fences stay (hiding them would leave empty lines).
				if (node.node.parent?.name === 'InlineCode' && !shown(node.from)) ranges.push(hide.range(node.from, node.to));
				return;
			case 'InlineCode':
				ranges.push(mark('cm-md-code').range(node.from, node.to));
				return;
			case 'Link': {
				// [text](url): only the text, as a link.
				const marks = node.node.getChildren('LinkMark');
				if (marks.length < 2) return;
				ranges.push(mark('cm-md-link').range(marks[0].to, marks[1].from));
				if (shown(node.from)) return;
				ranges.push(hide.range(marks[0].from, marks[0].to), hide.range(marks[1].from, node.to));
				return;
			}
			case 'ListMark': {
				if (node.node.parent?.parent?.name !== 'BulletList' || shown(node.from)) return;
				// "- [ ] task": the box alone; "- item": a bullet.
				const task = node.node.nextSibling?.name === 'Task';
				ranges.push((task ? hide : Decoration.replace({ widget: new BulletWidget() })).range(node.from, task ? withSpace(node.to) : node.to));
				return;
			}
			case 'TaskMarker': {
				const checked = /x/i.test(doc.sliceString(node.from, node.to));
				const task = node.node.parent!;
				const text = withSpace(node.to);
				if (checked && text < task.to) ranges.push(mark('cm-md-done').range(text, task.to));
				if (!shown(node.from)) ranges.push(Decoration.replace({ widget: new TaskWidget(checked) }).range(node.from, text));
				return;
			}
			case 'Blockquote':
				eachLine(node.from, node.to, line('cm-md-quote'));
				return;
			case 'QuoteMark':
				if (!shown(node.from)) ranges.push(hide.range(node.from, withSpace(node.to)));
				return;
			case 'HorizontalRule':
				if (shown(node.from)) return;
				ranges.push(line('cm-md-hr').range(doc.lineAt(node.from).from), hide.range(node.from, node.to));
				return;
			case 'FencedCode':
			case 'CodeBlock':
				eachLine(node.from, node.to, line('cm-md-codeblock'));
				return;
		}
	};

	for (const { from, to } of view.visibleRanges) syntaxTree(view.state).iterate({ from, to, enter });
	return Decoration.set(ranges, true);
}

const plugin = ViewPlugin.fromClass(
	class {
		decorations: DecorationSet;
		constructor(view: EditorView) {
			this.decorations = decorate(view);
		}
		update(update: ViewUpdate) {
			if (
				update.docChanged ||
				update.viewportChanged ||
				update.selectionSet ||
				update.focusChanged ||
				syntaxTree(update.startState) !== syntaxTree(update.state)
			) {
				this.decorations = decorate(update.view);
			}
		}
	},
	{ decorations: (p) => p.decorations }
);

/** A click on a task's box ticks or unticks it (`[ ]` ↔ `[x]`). */
const taskClicks = EditorView.domEventHandlers({
	mousedown(event, view) {
		const target = event.target;
		if (!(target instanceof HTMLInputElement) || !target.classList.contains('cm-md-task')) return false;
		const from = view.posAtDOM(target);
		const marker = view.state.doc.sliceString(from, from + 3);
		if (!/^\[[ xX]\]$/.test(marker)) return false;
		event.preventDefault();
		view.dispatch({ changes: { from, to: from + 3, insert: marker === '[ ]' ? '[x]' : '[ ]' } });
		return true;
	}
});

const theme = EditorView.baseTheme({
	'.cm-line.cm-md-h1': { fontSize: '1.6em', lineHeight: '1.3', paddingTop: '0.3em' },
	'.cm-line.cm-md-h2': { fontSize: '1.35em', lineHeight: '1.3', paddingTop: '0.25em' },
	'.cm-line.cm-md-h3': { fontSize: '1.15em', lineHeight: '1.35', paddingTop: '0.2em' },
	'.cm-md-bullet': { color: 'var(--text-2)' },
	'.cm-md-link': {
		textDecoration: 'underline',
		textDecorationColor: 'var(--border-strong)',
		textUnderlineOffset: '2px'
	},
	'.cm-md-code': { padding: '1px 4px', borderRadius: '4px', background: 'var(--hover)' },
	'.cm-line.cm-md-codeblock': {
		fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
		fontSize: '0.9em',
		background: 'var(--hover)'
	},
	'.cm-line.cm-md-quote': { borderLeft: '3px solid var(--border-strong)', paddingLeft: '12px', color: 'var(--text-2)' },
	'.cm-line.cm-md-hr': { borderBottom: '1px solid var(--border-strong)', marginBottom: '0.6em' },
	'.cm-md-task': { margin: '0 8px 0 0', verticalAlign: 'middle' },
	'.cm-md-done': { color: 'var(--text-3)', textDecoration: 'line-through' }
});
