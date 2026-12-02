import type { Selection } from '../../hooks/useSelection';
import Checkbox from './Checkbox';

// The row above a selecting list: a select-all checkbox for `ids` (in display order) and a count.
export default function SelectAll({ selection, ids, noun = 'files' }: { selection: Selection; ids: string[]; noun?: string }) {
	if (!selection.active || ids.length === 0) return null;
	const all = selection.allSelected(ids);
	const capped = ids.length > selection.max;

	return (
		<div className="flex items-center justify-between gap-3 px-1">
			<label className="flex cursor-pointer items-center gap-3 text-sm text-on-surface">
				<Checkbox
					checked={all}
					indeterminate={selection.count > 0 && !all}
					onChange={() => selection.toggleAll(ids)}
					aria-label={capped ? `Select the first ${selection.max} ${noun}` : `Select all ${noun}`}
				/>
				{capped ? `Select first ${selection.max}` : 'Select all'}
			</label>
			<span className="text-xs text-on-surface-variant">
				{selection.count} selected{selection.atMax && ` · up to ${selection.max} at a time`}
			</span>
		</div>
	);
}
