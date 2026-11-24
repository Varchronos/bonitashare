import { useState } from 'react';
import type { AlbumDeleted } from '@bonitashare/shared-types';
import Modal from '../Modal';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { deleteAlbum } from '../../lib/albums';
import { TrashIcon } from '../upload/icons';

// choose: the album alone, or the album and its files.
// confirm: one more ask before deleting files too.
// done: shown only when some files were kept for being in other albums; otherwise the page moves on.
type Step = 'choose' | 'confirm' | 'done';

const plural = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;

// The album page's Delete album button, for the owner. The album is deleted at once with no restore;
// its files can go too, to Recently deleted, apart from ones that are also in another album.
export default function DeleteAlbum({ albumId, title, fileCount }: { albumId: string; title: string; fileCount: number }) {
	const [open, setOpen] = useState(false);
	const [step, setStep] = useState<Step>('choose');
	const [result, setResult] = useState<AlbumDeleted | null>(null);

	const action = useAsyncAction({
		triggerFn: deleteAlbum,
		onSuccess: (deleted) => {
			if (deleted.filesInOtherAlbums.length > 0) {
				setResult(deleted);
				setStep('done');
				return;
			}
			// The album's page is gone now.
			window.location.assign('/albums');
		},
	});

	function close() {
		// The album is already gone after a delete, so closing then leaves the page too.
		if (step === 'done') {
			window.location.assign('/albums');
			return;
		}
		if (action.isPending) return;
		setOpen(false);
		setStep('choose');
	}

	const titles: Record<Step, string> = {
		choose: `Delete “${title}”?`,
		confirm: `Delete the album and its ${plural(fileCount, 'file')}?`,
		done: 'Album deleted',
	};
	const descriptions: Record<Step, string> = {
		choose: "The album is deleted right away and can't be restored. Its files can stay in your uploads, or be deleted with it.",
		confirm:
			"The files' links stop working now. You can restore them from Recently deleted for a day, but not back into an album. Files that are also in another album are kept.",
		done: result
			? `${plural(result.deletedFiles.length, 'file')} moved to Recently deleted. ${plural(result.filesInOtherAlbums.length, 'file')} ${result.filesInOtherAlbums.length === 1 ? 'was' : 'were'} kept because ${result.filesInOtherAlbums.length === 1 ? "it's" : "they're"} also in another album.`
			: '',
	};

	return (
		<>
			<button type="button" className="btn btn-text text-error" onClick={() => setOpen(true)}>
				<TrashIcon size={18} />
				Delete album
			</button>

			{open && (
				<Modal open onClose={close} title={titles[step]} description={descriptions[step]}>
					{action.error && (
						<p role="alert" className="mb-4 text-sm text-error">
							{action.error.message}
						</p>
					)}
					{step === 'choose' && (
						<div className="flex flex-wrap justify-end gap-3">
							<button type="button" className="btn btn-text mr-auto" disabled={action.isPending} onClick={close}>
								Cancel
							</button>
							{fileCount > 0 && (
								<button type="button" className="btn btn-tonal" disabled={action.isPending} onClick={() => setStep('confirm')}>
									Album and files
								</button>
							)}
							<button
								type="button"
								className="btn bg-error-fill text-on-error-fill not-disabled:hover:shadow-sm"
								disabled={action.isPending}
								onClick={() => action.trigger({ id: albumId, deleteFiles: false })}
							>
								{action.isPending ? 'Deleting…' : 'Album only'}
							</button>
						</div>
					)}
					{step === 'confirm' && (
						<div className="flex flex-wrap justify-end gap-3">
							<button type="button" className="btn btn-text mr-auto" disabled={action.isPending} onClick={() => setStep('choose')}>
								Back
							</button>
							<button
								type="button"
								className="btn bg-error-fill text-on-error-fill not-disabled:hover:shadow-sm"
								disabled={action.isPending}
								onClick={() => action.trigger({ id: albumId, deleteFiles: true })}
							>
								<TrashIcon size={18} />
								{action.isPending ? 'Deleting…' : 'Delete album and files'}
							</button>
						</div>
					)}
					{step === 'done' && (
						<div className="flex justify-end">
							<a className="btn btn-filled" href="/albums">
								Back to your albums
							</a>
						</div>
					)}
				</Modal>
			)}
		</>
	);
}
