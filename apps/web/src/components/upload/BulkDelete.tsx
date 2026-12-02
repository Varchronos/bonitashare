import { MAX_BULK_DELETE } from '@bonitashare/shared-types';
import { bulkDeleteFiles } from '../../lib/files';
import { refreshUsage } from '../../store/usage-store';
import Modal from '../Modal';
import type { BulkAction, BulkConfirmProps } from '../selection/BulkActions';
import { TrashIcon } from './icons';

// Bulk delete: soft-deletes the selection, then hands the deleted ids back to the list to drop.
export function bulkDeleteAction(onDeleted: (ids: string[]) => void): BulkAction {
	return {
		id: 'delete',
		title: 'Delete',
		icon: <TrashIcon />,
		max: MAX_BULK_DELETE,
		danger: true,
		action: async (ids) => ({ done: await bulkDeleteFiles(ids) }),
		confirmation: DeleteConfirm,
		onDone: (ids) => {
			onDeleted(ids);
			refreshUsage();
		},
		skippedMessage: (n) => `${n} ${n === 1 ? "file couldn't" : "files couldn't"} be deleted.`,
	};
}

function DeleteConfirm({ open, count, pending, error, onConfirm, onCancel }: BulkConfirmProps<void>) {
	const one = count === 1;
	return (
		<Modal
			open={open}
			onClose={onCancel}
			title={one ? 'Delete 1 file?' : `Delete ${count} files?`}
			description={
				one
					? 'Its link stops working now; you can restore it from Recently deleted for a day.'
					: 'Their links stop working now; you can restore them from Recently deleted for a day.'
			}
		>
			{error && <p className="mb-4 text-sm text-error">{error}</p>}
			<div className="flex justify-end gap-2">
				<button type="button" className="btn btn-text" disabled={pending} onClick={onCancel}>
					Cancel
				</button>
				<button type="button" className="btn bg-error-fill text-on-error-fill not-disabled:hover:shadow-sm" disabled={pending} onClick={() => onConfirm()}>
					<TrashIcon />
					{pending ? 'Deleting…' : one ? 'Delete file' : `Delete ${count} files`}
				</button>
			</div>
		</Modal>
	);
}
