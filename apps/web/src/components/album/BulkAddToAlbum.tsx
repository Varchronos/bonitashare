import { useState } from 'react';
import type { AlbumSummary } from '@bonitashare/shared-types';
import { addFilesToAlbum } from '../../lib/albums';
import Modal from '../Modal';
import type { BulkAction, BulkConfirmProps } from '../selection/BulkActions';
import { CreateStep, PickStep } from '../upload/AlbumUploadFlow';
import { AlbumIcon } from '../upload/icons';

const plural = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;

// Bulk add to album: pick one of the user's albums, or make a new one, and the selection goes into it.
// Files already in the album count as done (deselected) and are mentioned in the snackbar; only files
// that couldn't be added stay selected.
export function bulkAddToAlbumAction(maxAlbumFiles: number): BulkAction<AlbumSummary> {
	return {
		id: 'album',
		title: 'Add to album',
		icon: <AlbumIcon size={18} />,
		max: maxAlbumFiles,
		action: async (ids, album) => {
			const { added, alreadyInAlbum } = await addFilesToAlbum(album.id, ids);
			const done = [...added, ...alreadyInAlbum];
			// None added or already there: the selection bar's skipped note says so instead.
			const notice = done.length > 0 ? <AddedNotice album={album} added={added.length} already={alreadyInAlbum.length} /> : undefined;
			return { done, notice };
		},
		confirmation: (props) => <AddToAlbumConfirm {...props} maxAlbumFiles={maxAlbumFiles} />,
		skippedMessage: (n) => `${plural(n, 'file')} couldn't be added.`,
	};
}

// "Added 3 files to Trip · 2 were already in it", or "All 2 files are already in Trip".
function AddedNotice({ album, added, already }: { album: AlbumSummary; added: number; already: number }) {
	const link = (
		<a className="font-medium underline" href={`/a/${encodeURIComponent(album.id)}`}>
			{album.title}
		</a>
	);
	if (added === 0) {
		return <>{already === 1 ? <>That file is already in {link}</> : <>All {already} files are already in {link}</>}</>;
	}
	return (
		<>
			Added {plural(added, 'file')} to {link}
			{already > 0 && ` · ${already} ${already === 1 ? 'was' : 'were'} already in it`}
		</>
	);
}

// Mounted only while open, so each opening starts on the album list again.
function AddToAlbumConfirm(props: BulkConfirmProps<AlbumSummary> & { maxAlbumFiles: number }) {
	return props.open ? <AddToAlbumModal {...props} /> : null;
}

function AddToAlbumModal({ count, pending, error, onConfirm, onCancel, maxAlbumFiles }: BulkConfirmProps<AlbumSummary> & { maxAlbumFiles: number }) {
	const [step, setStep] = useState<'pick' | 'create'>('pick');
	// The album being added to, for the status line while the request is out.
	const [chosen, setChosen] = useState<AlbumSummary | null>(null);
	const choose = (album: AlbumSummary) => {
		setChosen(album);
		onConfirm(album);
	};

	return (
		<Modal
			open
			onClose={onCancel}
			title={step === 'pick' ? 'Add to an album' : 'New album'}
			description={
				step === 'pick'
					? `Choose an album for ${count === 1 ? 'this file' : `these ${count} files`}, or make a new one.`
					: `${plural(count, 'file')} will be added to it once it's made.`
			}
			size={step === 'pick' ? 'lg' : 'md'}
		>
			{pending && chosen ? (
				<p role="status" className="py-10 text-center text-sm text-on-surface-variant">
					Adding {plural(count, 'file')} to “{chosen.title}”…
				</p>
			) : (
				<>
					{error && (
						<p role="alert" className="mb-4 rounded-lg bg-error-container px-3 py-2 text-sm text-on-error-container">
							{error}
						</p>
					)}
					{step === 'pick' ? (
						<PickStep count={count} maxAlbumFiles={maxAlbumFiles} onCreateNew={() => setStep('create')} onPick={choose} />
					) : (
						// A new album that then fails to take the files still exists, and shows up in the list.
						<CreateStep count={count} verb="add" onBack={() => setStep('pick')} onCreated={choose} />
					)}
				</>
			)}
		</Modal>
	);
}
