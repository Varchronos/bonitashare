import { useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { FilePage, UserFile } from '@bonitashare/shared-types';
import { useUploadStore } from '../../store/file-store';
import { shareIdFor } from '../../lib/upload-task';
import { fetchFiles } from '../../lib/files';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import FileBrowser from './FileBrowser';
import sadIcon from '../../assets/emoji_sad.svg?raw';
import { bulkDeleteAction } from './BulkDelete';
import { bulkAddToAlbumAction } from '../album/BulkAddToAlbum';
import type { AnyBulkAction } from '../selection/BulkActions';

// The user's finished uploads, from the server a page at a time. Uploads still in the local store
// (in progress, or finished during this visit) are left out here: TaskList already shows them.
// With `limit`, only the newest few, and a link to the upload page in place of "Load more".
// `maxAlbumFiles` is set for accounts that can make albums, and adds "Add to album" to the bulk actions.
// `showEmptyState` puts a placeholder in when there's nothing to list (the upload page); otherwise an
// empty list renders nothing.
export default function UserFiles({
	initial,
	limit,
	maxAlbumFiles,
	showEmptyState = false,
}: {
	initial: FilePage | null;
	limit?: number;
	maxAlbumFiles?: number;
	showEmptyState?: boolean;
}) {
	const [files, setFiles] = useState<UserFile[]>(initial?.files ?? []);
	const [cursor, setCursor] = useState(initial?.nextCursor ?? null);
	const localIds = useUploadStore(useShallow((s) => s.files.map(shareIdFor)));

	const { trigger: load, isPending: loading, isError: failed } = useAsyncAction({
		triggerFn: fetchFiles,
		onSuccess: (page) => {
			// Keyed by id: an upload finishing between two fetches shifts the pages, and the same file
			// could otherwise come back twice.
			setFiles((prev) => {
				const seen = new Set(prev.map((f) => f.id));
				return [...prev, ...page.files.filter((f) => !seen.has(f.id))];
			});
			setCursor(page.nextCursor);
		},
	});

	// The page couldn't fetch the first page while rendering; try again from here.
	useEffect(() => {
		if (!initial) load(null);
	}, []);

	const bulkActions = useMemo<AnyBulkAction[]>(() => {
		const remove = (ids: string[]) => setFiles((prev) => prev.filter((f) => !ids.includes(f.id)));
		return [bulkDeleteAction(remove), ...(maxAlbumFiles ? [bulkAddToAlbumAction(maxAlbumFiles)] : [])];
	}, [maxAlbumFiles]);

	const visible = files.filter((f) => !localIds.includes(f.id)).slice(0, limit);
	if (visible.length === 0 && (!cursor || limit) && !failed) {
		// Not while the first page is still loading, and not when this visit's uploads are listed above.
		if (!showEmptyState || loading || localIds.length > 0) return null;
		return (
			<div className="mt-8 flex flex-col items-center gap-3 px-6 py-12 text-center">
				<span
					aria-hidden="true"
					className="text-on-surface-variant [&>svg]:size-12"
					dangerouslySetInnerHTML={{ __html: sadIcon }}
				/>
				<h2 className="text-base font-medium">No uploads yet</h2>
				<p className="max-w-sm text-sm leading-relaxed text-on-surface-variant">
					Files you upload show up here, each with its own link to share. Drop one in above to get started.
				</p>
			</div>
		);
	}

	return (
		<div className="mt-8">
			<FileBrowser
				files={visible}
				heading={limit ? 'Recent uploads' : 'Your files'}
				storageKey="userFiles"
				// The short "Recent uploads" list keeps upload order and cards; the tools are for the full list.
				showTools={!limit}
				onDeleted={(ids) => setFiles((prev) => prev.filter((f) => !ids.includes(f.id)))}
				bulkActions={bulkActions}
				searchPlaceholder="Search your files"
				// Only pages loaded so far are searched.
				searchNote={cursor ? 'Only the files loaded so far were searched; load more to search further.' : undefined}
			>
				{failed && <span className="text-sm text-error">Couldn't load your files.</span>}
				{(failed || (cursor && !limit)) && (
					<button type="button" className="btn btn-outlined self-start" disabled={loading} onClick={() => load(cursor)}>
						{loading ? 'Loading…' : failed ? 'Try again' : 'Load more'}
					</button>
				)}
				{limit && !failed && (
					<a href="/upload" className="btn btn-tonal self-start">
						View all uploads →
					</a>
				)}
			</FileBrowser>
		</div>
	);
}
