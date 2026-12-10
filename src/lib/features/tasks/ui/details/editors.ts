// How each kind of property (see ../../properties.ts) is shown and edited: `Editor` in
// the details pane, `Inline` at the end of a task's or subtask's line in the list (for properties
// with `inList`). A new kind of property (a date, ...) needs an entry here.
import type { Component } from 'svelte';
import type { PropertyDef, PropertyKind } from '../../properties';
import FormattedProperty from './FormattedProperty.svelte';
import TagChips from './TagChips.svelte';
import TagsProperty from './TagsProperty.svelte';
import TextProperty from './TextProperty.svelte';

export interface EditorProps {
	def: PropertyDef;
	value: unknown;
	/** Show the editor instead of the value; it takes the focus. */
	editing: boolean;
	onsave: (value: unknown) => void;
	/** Called once editing ends (saved or not). */
	ondone: () => void;
}

export const EDITORS: Record<PropertyKind, { Editor: Component<EditorProps>; Inline?: Component<{ value: unknown; highlight?: string | null }> }> = {
	text: { Editor: TextProperty },
	tags: { Editor: TagsProperty, Inline: TagChips },
	// Typed as short text for now; a calendar picker could replace these later.
	date: { Editor: FormattedProperty },
	time: { Editor: FormattedProperty },
	duration: { Editor: FormattedProperty }
};
