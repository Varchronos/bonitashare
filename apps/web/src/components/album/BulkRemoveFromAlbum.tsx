import { useState } from 'react';
import { MAX_BULK_DELETE } from '@bonitashare/shared-types';
import { removeFilesFromAlbum } from '../../lib/albums';
import { bulkDeleteFiles } from '../../lib/files';
import { refreshUsage } from '../../store/usage-store';
import Modal from '../Modal';
import type { BulkAction, BulkConfirmProps } from '../selection/BulkActions';
import { BackIcon, CloseIcon, TrashIcon } from '../upload/icons';

const plural = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;

type Input = { deleteFiles: boolean };

// Bulk remove from album, on the owner's album page: takes the selection out of the album, or deletes
// the files outright (which takes them out of every album they're in). Either way they leave this list.
// Capped at the bulk delete limit, since deleting is chosen only after selecting.
export function bulkRemoveFromAlbumAction(albumId: string, onRemoved: (ids: string[]) => void): BulkAction<Input> {
	return {
		id: 'remove-from-album',
		title: 'Remove from album',
		icon: <CloseIcon size={18} />,
		max: MAX_BULK_DELETE,
		danger: true,
		action: async (ids, { deleteFiles }) => {
			if (!deleteFiles) return { done: await removeFilesFromAlbum(albumId, ids) };
			const deleted = await bulkDeleteFiles(ids);
			if (deleted.length > 0) refreshUsage();
			return { done: deleted, notice: `${plural(deleted.length, 'file')} moved to Recently deleted.` };
		},
		confirmation: RemoveConfirm,
		onDone: onRemoved,
		skippedMessage: (n) => `${plural(n, 'file')} couldn't be removed.`,
	};
}

// Mounted only while open, so each opening starts on the choice again.
function RemoveConfirm(props: BulkConfirmProps<Input>) {
	return props.open ? <RemoveModal {...props} /> : null;
}

// choose: take them out of the album, or go on to delete them.
// delete: confirm deleting, since that reaches past this album.
function RemoveModal({ count, pending, error, onConfirm, onCancel }: BulkConfirmProps<Input>) {
	const [step, setStep] = useState<'choose' | 'delete'>('choose');
	const files = plural(count, 'file');
	const one = count === 1;

	return (
		<Modal
			open
			onClose={onCancel}
			title={step === 'choose' ? `Remove ${files} from this album?` : `Delete ${files}?`}
			description={
				step === 'choose'
					? `${one ? 'It stays' : 'They stay'} in your uploads, and in any other album ${one ? "it's" : "they're"} in. Or delete ${one ? 'it' : 'them'} instead.`
					: `${one ? 'Its link stops' : 'Their links stop'} working now, and ${one ? 'it leaves' : 'they leave'} every album, not just this one. You can restore ${one ? 'it' : 'them'} from Recently deleted for a day, but not back into an album.`
			}
		>
			{error && (
				<p role="alert" className="mb-4 text-sm text-error">
					{error}
				</p>
			)}
			{step === 'choose' ? (
				<div className="flex flex-wrap items-center justify-end gap-2">
					<button type="button" className="btn btn-text mr-auto" disabled={pending} onClick={onCancel}>
						Cancel
					</button>
					<button type="button" className="btn btn-tonal text-error" disabled={pending} onClick={() => setStep('delete')}>
						<TrashIcon />
						Delete files too
					</button>
					<button type="button" className="btn btn-filled" disabled={pending} onClick={() => onConfirm({ deleteFiles: false })}>
						{pending ? 'Removing…' : 'Remove from album'}
					</button>
				</div>
			) : (
				<div className="flex flex-wrap items-center justify-end gap-2">
					<button type="button" className="btn btn-text mr-auto" disabled={pending} onClick={() => setStep('choose')}>
						<BackIcon size={18} />
						Back
					</button>
					<button
						type="button"
						className="btn bg-error-fill text-on-error-fill not-disabled:hover:shadow-sm"
						disabled={pending}
						onClick={() => onConfirm({ deleteFiles: true })}
					>
						<TrashIcon />
						{pending ? 'Deleting…' : one ? 'Delete file' : `Delete ${count} files`}
					</button>
				</div>
			)}
		</Modal>
	);
}
