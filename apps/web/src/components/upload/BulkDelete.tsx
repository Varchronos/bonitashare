import { useState } from 'react';
import { MAX_BULK_DELETE } from '@bonitashare/shared-types';
import type { Selection } from '../../hooks/useSelection';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { bulkDeleteFiles } from '../../lib/files';
import { refreshUsage } from '../../store/usage-store';
import SelectionToggle from '../selection/SelectionToggle';
import { TrashIcon } from './icons';

export const DELETE_MODE = 'delete';

// The toolbar trash button that turns on selecting files to delete.
export function BulkDeleteToggle({ selection }: { selection: Selection }) {
	return (
		<SelectionToggle
			selection={selection}
			mode={DELETE_MODE}
			max={MAX_BULK_DELETE}
			icon={<TrashIcon size={20} />}
			label="Select files to delete"
			className="hover:text-error"
		/>
	);
}

// The delete action for the selection bar: asks first, then soft-deletes the selection and hands the
// deleted ids back to the list to drop. Files the server skipped stay selected, with a note saying so.
export function BulkDeleteButton({ selection, onDeleted }: { selection: Selection; onDeleted: (ids: string[]) => void }) {
	const [skipped, setSkipped] = useState(0);
	const action = useAsyncAction({
		triggerFn: bulkDeleteFiles,
		onSuccess: (deleted, requested) => {
			onDeleted(deleted);
			if (deleted.length > 0) refreshUsage();
			const left = requested.length - deleted.length;
			if (left === 0) {
				selection.exit();
				return;
			}
			selection.deselect(deleted);
			setSkipped(left);
		},
	});

	const count = selection.count;
	const noun = count === 1 ? 'file' : 'files';
	function remove() {
		if (action.isPending) return;
		const message =
			count === 1
				? 'Delete 1 file? Its link stops working now; you can restore it from Recently deleted for a day.'
				: `Delete ${count} files? Their links stop working now; you can restore them from Recently deleted for a day.`;
		if (!window.confirm(message)) return;
		setSkipped(0);
		action.trigger([...selection.selected]);
	}

	const note = action.error?.message ?? (skipped > 0 ? `${skipped} ${skipped === 1 ? "file couldn't" : "files couldn't"} be deleted.` : null);
	return (
		<>
			{note && <span className="order-first mr-auto min-w-0 truncate text-sm text-error">{note}</span>}
			<button type="button" className="btn bg-error-fill text-on-error-fill not-disabled:hover:shadow-sm" disabled={action.isPending} onClick={remove}>
				<TrashIcon />
				{action.isPending ? 'Deleting…' : `Delete ${count} ${noun}`}
			</button>
		</>
	);
}
