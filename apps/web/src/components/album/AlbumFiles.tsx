import { useCallback, useState } from 'react';
import type { AlbumFile, UserFile } from '@bonitashare/shared-types';
import FileBrowser from '../upload/FileBrowser';
import FileThumb from '../upload/FileThumb';
import { ALBUM_FILE_SORT_OPTIONS, DEFAULT_ALBUM_FILE_SORT } from '../../lib/file-sort';

// An album's files in the upload page's list (search, sort, grid or list), starting in album order.
// For the owner, files can be removed from the album (or deleted) in bulk. Taken-down files can't be
// searched or sorted (nothing about them is sent), so their placeholders follow the list.
export default function AlbumFiles({ files: initial, albumId, isOwner }: { files: AlbumFile[]; albumId: string; isOwner: boolean }) {
	const [files, setFiles] = useState(initial);
	const onRemoved = useCallback((ids: string[]) => setFiles((prev) => prev.filter((f) => !ids.includes(f.id))), []);
	const visible = files.filter((f): f is Extract<AlbumFile, { takenDown: false }> => !f.takenDown) satisfies UserFile[];
	const takenDown = files.length - visible.length;

	return (
		<div className="flex flex-col gap-6">
			<FileBrowser
				files={visible}
				heading={`${visible.length} ${visible.length === 1 ? 'file' : 'files'}`}
				storageKey="albumFiles"
				sortOptions={ALBUM_FILE_SORT_OPTIONS}
				defaultSort={DEFAULT_ALBUM_FILE_SORT}
				searchPlaceholder="Search this album"
				albumId={isOwner ? albumId : undefined}
				onRemoved={isOwner ? onRemoved : undefined}
			/>
			{takenDown > 0 && (
				<section className="flex flex-col gap-3">
					<h2 className="text-sm font-medium text-on-surface-variant">
						Taken down <span className="font-normal">· {takenDown}</span>
					</h2>
					<ul className="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3 lg:grid-cols-4">
						{Array.from({ length: takenDown }, (_, i) => (
							<li key={i} className="card flex min-w-0 flex-col p-2">
								<FileThumb url={null} isVideo={false} isError />
								<div className="px-2 pt-3 pb-1">
									<span className="block text-sm font-medium text-on-surface">Taken down</span>
									<span className="block text-xs text-on-surface-variant">This file was removed for breaking the rules.</span>
								</div>
							</li>
						))}
					</ul>
				</section>
			)}
		</div>
	);
}
