import type { Selection } from '../../hooks/useSelection';
import SelectionToggle from '../selection/SelectionToggle';
import { TrashIcon } from './icons';

export const DELETE_MODE = 'delete';
// The most files one bulk delete takes.
export const MAX_BULK_DELETE = 100;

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

// The delete action for the selection bar.
export function BulkDeleteButton({ selection }: { selection: Selection }) {
	// TODO: call the bulk delete API with [...selection.selected], then drop them from the list.
	const remove = () => {};
	return (
		<button type="button" className="btn bg-error text-surface not-disabled:hover:shadow-sm" onClick={remove}>
			<TrashIcon />
			Delete {selection.count} {selection.count === 1 ? 'item' : 'items'}
		</button>
	);
}
