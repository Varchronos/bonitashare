import { useState } from 'react';

// Checkbox selection over a list, by id. `mode` names what the selection is for ('delete', later
// 'album', ...), so one list can offer several bulk actions; null means the list isn't selecting.
// Each mode can cap how many items it takes at once.
export function useSelection() {
	const [mode, setMode] = useState<string | null>(null);
	const [max, setMax] = useState(Infinity);
	const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());

	const start = (next: string, limit = Infinity) => {
		setMode(next);
		setMax(limit);
		setSelected(new Set());
	};
	const exit = () => {
		setMode(null);
		setSelected(new Set());
	};
	const toggle = (id: string) =>
		setSelected((prev) => {
			const next = new Set(prev);
			if (next.has(id)) next.delete(id);
			else if (next.size < max) next.add(id);
			return next;
		});
	// Drops ids from the selection, e.g. once an action has handled them; the mode stays on.
	const deselect = (ids: string[]) =>
		setSelected((prev) => {
			const next = new Set(prev);
			for (const id of ids) next.delete(id);
			return next;
		});
	// "All" is the first `max` of `ids`, in the order given (the order the list shows).
	const allSelected = (ids: string[]) => {
		const capped = ids.slice(0, max);
		return capped.length > 0 && capped.every((id) => selected.has(id));
	};
	// Selects all of `ids` (up to the cap) or, when they're already all selected, clears.
	const toggleAll = (ids: string[]) => setSelected(allSelected(ids) ? new Set() : new Set(ids.slice(0, max)));

	return {
		mode,
		active: mode !== null,
		selected,
		count: selected.size,
		max,
		atMax: selected.size >= max,
		isSelected: (id: string) => selected.has(id),
		start,
		exit,
		toggle,
		deselect,
		allSelected,
		toggleAll,
	};
}

export type Selection = ReturnType<typeof useSelection>;
