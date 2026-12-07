import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
	ALBUM_DESC_MAX_LENGTH,
	ALBUM_TITLE_MAX_LENGTH,
	type AlbumSummary,
	type AlbumVisibility,
} from '@bonitashare/shared-types';
import Modal from '../Modal';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { fetchAlbums, saveAlbum } from '../../lib/albums';
import { AlbumIcon, BackIcon, CloseIcon, PlusIcon, SearchIcon } from './icons';

// choose: several files were picked; upload them separately or into an album.
// pick: an existing album, found by search, or a new one.
// create: the new album's details.
// created: an album made from the Create album button, waiting for files.
type Step = 'choose' | 'pick' | 'create' | 'created';

const VISIBILITY_OPTIONS: { value: AlbumVisibility; label: string; hint: string }[] = [
	{ value: 'private', label: 'Private', hint: 'Only you can open it' },
	{ value: 'unlisted', label: 'Unlisted', hint: 'Anyone with the link can open it' },
	{ value: 'listed', label: 'Public', hint: 'Anyone with the link, and listed on the public page' },
];

const VISIBILITY_LABELS: Record<AlbumVisibility, string> = {
	private: 'Private',
	unlisted: 'Unlisted',
	listed: 'Public',
	paywalled: 'Paywalled',
};

const plural = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;

type Props = {
	// The files waiting on the user's choice; empty when the flow was opened with the Create album button.
	files: File[];
	// Files per album on the user's plan.
	maxAlbumFiles: number;
	onClose: () => void;
	onUploadSeparately: (files: File[]) => void;
	onUploadToAlbum: (album: AlbumSummary, files: File[]) => void;
};

// The upload page's album flow, mounted while it's open so every opening starts fresh. Several files
// picked at once start on `choose`; the Create album button starts on `create` with no files, and asks
// for them once the album exists. Closing it any other way drops the waiting files without uploading.
export default function AlbumUploadFlow({ files, maxAlbumFiles, onClose, onUploadSeparately, onUploadToAlbum }: Props) {
	const [step, setStep] = useState<Step>(files.length > 0 ? 'choose' : 'create');
	const [created, setCreated] = useState<AlbumSummary | null>(null);
	const count = files.length;

	const titles: Record<Step, string> = {
		choose: `Upload ${plural(count, 'file')}`,
		pick: 'Add to an album',
		create: 'New album',
		created: 'Album created',
	};
	const descriptions: Record<Step, string | undefined> = {
		choose: 'Upload them as separate files, or keep them together in an album.',
		pick: `Choose an album for ${count === 1 ? 'this file' : `these ${count} files`}, or make a new one.`,
		create: count > 0 ? `${plural(count, 'file')} will upload into it once it's made.` : undefined,
		created: created ? `“${created.title}” is ready. Add files to it to start uploading.` : undefined,
	};

	return (
		<Modal open onClose={onClose} title={titles[step]} description={descriptions[step]} size={step === 'pick' ? 'lg' : 'md'}>
			{step === 'choose' && (
				<ChooseStep
					count={count}
					maxAlbumFiles={maxAlbumFiles}
					onSeparately={() => onUploadSeparately(files)}
					onAlbum={() => setStep('pick')}
				/>
			)}
			{step === 'pick' && (
				<PickStep
					count={count}
					maxAlbumFiles={maxAlbumFiles}
					onBack={() => setStep('choose')}
					onCreateNew={() => setStep('create')}
					onPick={(album) => onUploadToAlbum(album, files)}
				/>
			)}
			{step === 'create' && (
				<CreateStep
					count={count}
					onBack={count > 0 ? () => setStep('pick') : onClose}
					onCreated={(album) => {
						if (count > 0) {
							onUploadToAlbum(album, files);
						} else {
							setCreated(album);
							setStep('created');
						}
					}}
				/>
			)}
			{step === 'created' && created && (
				<CreatedStep maxAlbumFiles={maxAlbumFiles} onFiles={(picked) => onUploadToAlbum(created, picked)} onDone={onClose} />
			)}
		</Modal>
	);
}

function ChooseStep({ count, maxAlbumFiles, onSeparately, onAlbum }: { count: number; maxAlbumFiles: number; onSeparately: () => void; onAlbum: () => void }) {
	const tooMany = count > maxAlbumFiles;
	return (
		<div className="flex flex-col gap-4">
			{tooMany && (
				<p role="alert" className="rounded-lg bg-error-container px-3 py-2 text-sm text-on-error-container">
					Albums hold up to {maxAlbumFiles} files, so these {count} can only be uploaded separately.
				</p>
			)}
			<div className="flex flex-wrap justify-end gap-3">
				<button type="button" className="btn btn-tonal" onClick={onSeparately}>
					Upload separately
				</button>
				<button type="button" className="btn btn-filled" disabled={tooMany} onClick={onAlbum}>
					<AlbumIcon size={18} />
					Add as album
				</button>
			</div>
		</div>
	);
}

type PickProps = {
	count: number;
	maxAlbumFiles: number;
	// Leave out when picking is the first step, and the Back row is hidden.
	onBack?: () => void;
	onCreateNew: () => void;
	onPick: (album: AlbumSummary) => void;
};

// Searched on the server, since a user can have any number of albums. Waits for typing to pause
// before asking, and drops answers to searches that have since changed.
export function PickStep({ count, maxAlbumFiles, onBack, onCreateNew, onPick }: PickProps) {
	const [query, setQuery] = useState('');
	const [albums, setAlbums] = useState<AlbumSummary[]>([]);
	const [nextCursor, setNextCursor] = useState<string | null>(null);
	const [loading, setLoading] = useState(true);
	const [loadingMore, setLoadingMore] = useState(false);
	const [error, setError] = useState<string | null>(null);
	// Aborted when the query changes, so a slow answer for an old query can't land after a newer one.
	const controllerRef = useRef<AbortController | null>(null);

	useEffect(() => {
		const controller = new AbortController();
		controllerRef.current = controller;
		setLoading(true);
		setError(null);
		const timer = setTimeout(
			() => {
				fetchAlbums(query, null, controller.signal)
					.then((page) => {
						setAlbums(page.albums);
						setNextCursor(page.nextCursor);
					})
					.catch((err: Error) => {
						if (!controller.signal.aborted) setError(err.message);
					})
					.finally(() => {
						if (!controller.signal.aborted) setLoading(false);
					});
			},
			query ? 250 : 0,
		);
		return () => {
			clearTimeout(timer);
			controller.abort();
		};
	}, [query]);

	function loadMore() {
		const controller = controllerRef.current;
		if (!nextCursor || loadingMore || !controller) return;
		setLoadingMore(true);
		fetchAlbums(query, nextCursor, controller.signal)
			.then((page) => {
				setAlbums((current) => [...current, ...page.albums]);
				setNextCursor(page.nextCursor);
			})
			.catch((err: Error) => {
				if (!controller.signal.aborted) setError(err.message);
			})
			.finally(() => setLoadingMore(false));
	}

	return (
		<div className="flex flex-col gap-4">
			<div className="flex flex-wrap items-center gap-3">
				<label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-full bg-surface-container px-4 text-on-surface-variant focus-within:outline-0 focus-within:outline-primary">
					<SearchIcon />
					<input
						type="search"
						autoFocus
						className="min-w-0 flex-1 bg-transparent text-sm text-on-surface outline-none placeholder:text-on-surface-variant [&::-webkit-search-cancel-button]:hidden"
						placeholder="Search your albums"
						aria-label="Search your albums by title"
						maxLength={ALBUM_TITLE_MAX_LENGTH}
						value={query}
						onChange={(e) => setQuery(e.target.value)}
						onKeyDown={(e) => {
							// Esc clears the search first; the modal only closes on an empty one.
							if (e.key === 'Escape' && query) {
								e.preventDefault();
								setQuery('');
							}
						}}
					/>
					{query && (
						<button type="button" className="-mr-2 icon-btn icon-btn-sm" aria-label="Clear search" onClick={() => setQuery('')}>
							<CloseIcon />
						</button>
					)}
				</label>
				<button type="button" className="btn btn-tonal" onClick={onCreateNew}>
					<PlusIcon />
					Create new
				</button>
			</div>

			<div aria-busy={loading} className="flex min-h-40 flex-col">
				{loading ? (
					<p role="status" className="m-auto text-sm text-on-surface-variant">
						Loading albums…
					</p>
				) : error ? (
					<p role="alert" className="m-auto text-sm text-error">
						{error}
					</p>
				) : albums.length === 0 ? (
					<div className="m-auto flex flex-col items-center gap-3 text-center">
						<p className="text-sm text-on-surface-variant">{query ? `No albums match “${query.trim()}”.` : "You don't have any albums yet."}</p>
						<button type="button" className="btn btn-text" onClick={onCreateNew}>
							<PlusIcon />
							Create a new album
						</button>
					</div>
				) : (
					<ul className="flex flex-col gap-1">
						{albums.map((album) => {
							const room = maxAlbumFiles - album.fileCount;
							const full = count > room;
							return (
								<li key={album.id}>
									<button
										type="button"
										disabled={full}
										onClick={() => onPick(album)}
										className="flex w-full cursor-pointer items-center gap-3 rounded-2xl px-3 py-2 text-left hover:bg-surface-container focus-visible:bg-surface-container focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
									>
										<AlbumCover url={album.coverThumbnailUrl} />
										<span className="min-w-0 flex-1">
											<span className="block truncate text-base text-on-surface">{album.title}</span>
											<span className="block truncate text-sm text-on-surface-variant">
												{plural(album.fileCount, 'file')} · {VISIBILITY_LABELS[album.visibility]}
												{full && ` · ${room > 0 ? `only room for ${room} more` : 'full'}`}
											</span>
										</span>
									</button>
								</li>
							);
						})}
					</ul>
				)}
				{!loading && !error && nextCursor && (
					<button type="button" className="btn btn-text mt-2 self-center" disabled={loadingMore} onClick={loadMore}>
						{loadingMore ? 'Loading…' : 'Show more'}
					</button>
				)}
			</div>

			{onBack && (
				<div className="flex justify-start">
					<button type="button" className="btn btn-text" onClick={onBack}>
						<BackIcon size={18} />
						Back
					</button>
				</div>
			)}
		</div>
	);
}

// The album's cover thumbnail, or the album icon when it has none (or the image stops resolving).
function AlbumCover({ url }: { url: string | null }) {
	const [failed, setFailed] = useState(false);
	return (
		<span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-secondary-container text-on-secondary-container">
			{url && !failed ? <img className="size-full object-cover" src={url} alt="" onError={() => setFailed(true)} /> : <AlbumIcon />}
		</span>
	);
}

type CreateProps = {
	// Files that go into the album once it's made; 0 for an empty album.
	count: number;
	onBack: () => void;
	onCreated: (album: AlbumSummary) => void;
	// What happens to those files, for the submit button: "Create and upload 3 files".
	verb?: string;
};

export function CreateStep({ count, onBack, onCreated, verb = 'upload' }: CreateProps) {
	const [title, setTitle] = useState('');
	const [desc, setDesc] = useState('');
	const [visibility, setVisibility] = useState<AlbumVisibility>('private');

	const create = useAsyncAction({ triggerFn: saveAlbum, onSuccess: onCreated });

	function submit(event: FormEvent) {
		event.preventDefault();
		if (!title.trim() || create.isPending) return;
		create.trigger({ title: title.trim(), desc: desc.trim() || null, visibility });
	}

	return (
		<form onSubmit={submit} className="flex flex-col gap-6">
			<label className="relative block">
				<input
					name="title"
					required
					autoFocus
					maxLength={ALBUM_TITLE_MAX_LENGTH}
					placeholder=" "
					value={title}
					onChange={(e) => setTitle(e.target.value)}
					className="peer h-12 w-full rounded-md bg-surface-container px-4 text-base text-on-surface outline-none hover:border-on-surface focus:border-2 focus:border-primary focus:px-[15px]"
				/>
				<span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 px-1 text-base text-on-surface-variant transition-all peer-focus:-top-3 peer-focus:left-0 peer-focus:text-xs peer-focus:text-primary peer-[:not(:placeholder-shown)]:top-0 peer-[:not(:placeholder-shown)]:text-xs">
					Title
				</span>
			</label>

			<label className="flex flex-col gap-2">
				<span className="text-sm text-on-surface-variant">Description (optional)</span>
				<textarea
					name="desc"
					rows={3}
					maxLength={ALBUM_DESC_MAX_LENGTH}
					value={desc}
					onChange={(e) => setDesc(e.target.value)}
					className="w-full resize-y rounded-md bg-surface-container px-4 py-3 text-base text-on-surface outline-none hover:border-on-surface focus:border-2 focus:border-primary focus:px-[15px] focus:py-[11px]"
				/>
				<span className="self-end text-xs text-on-surface-variant">
					{desc.length}/{ALBUM_DESC_MAX_LENGTH}
				</span>
			</label>

			<fieldset className="-mt-3 flex flex-col gap-1">
				<legend className="mb-2 text-sm text-on-surface-variant">Who can see it</legend>
				{VISIBILITY_OPTIONS.map((option) => (
					<label
						key={option.value}
						className="flex cursor-pointer items-start gap-3 rounded-2xl px-4 py-2 hover:bg-surface-container has-checked:bg-surface-container"
					>
						<input
							type="radio"
							name="visibility"
							value={option.value}
							checked={visibility === option.value}
							onChange={() => setVisibility(option.value)}
							className="mt-1 accent-primary"
						/>
						<span>
							<span className="block text-base text-on-surface">{option.label}</span>
							<span className="block text-sm text-on-surface-variant">{option.hint}</span>
						</span>
					</label>
				))}
			</fieldset>

			{create.error && (
				<p role="alert" className="-my-3 text-sm text-error">
					{create.error.message}
				</p>
			)}

			<div className="flex flex-wrap items-center justify-end gap-3">
				<button type="button" className="btn btn-text mr-auto" onClick={onBack}>
					{count > 0 ? (
						<>
							<BackIcon size={18} />
							Back
						</>
					) : (
						'Cancel'
					)}
				</button>
				<button type="submit" className="btn btn-filled disabled:cursor-progress" disabled={create.isPending || !title.trim()}>
					{create.isPending ? 'Creating…' : count > 0 ? `Create and ${verb} ${plural(count, 'file')}` : 'Create album'}
				</button>
			</div>
		</form>
	);
}

// After the Create album button's album is made: pick or drop files, which closes the modal and
// starts their uploads into the album.
function CreatedStep({ maxAlbumFiles, onFiles, onDone }: { maxAlbumFiles: number; onFiles: (files: File[]) => void; onDone: () => void }) {
	const inputRef = useRef<HTMLInputElement>(null);
	const [error, setError] = useState<string | null>(null);

	function take(list: FileList | null) {
		const picked = Array.from(list ?? []);
		if (picked.length === 0) return;
		if (picked.length > maxAlbumFiles) {
			setError(`Albums hold up to ${maxAlbumFiles} files. Choose ${maxAlbumFiles} or fewer.`);
			return;
		}
		onFiles(picked);
	}

	return (
		<div className="flex flex-col gap-4">
			<div
				role="button"
				tabIndex={0}
				onClick={() => inputRef.current?.click()}
				onKeyDown={(e) => {
					if (e.key === 'Enter' || e.key === ' ') {
						e.preventDefault();
						inputRef.current?.click();
					}
				}}
				onDragOver={(e) => e.preventDefault()}
				onDrop={(e) => {
					e.preventDefault();
					take(e.dataTransfer.files);
				}}
				className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-[20px] border-2 border-dashed border-outline-variant bg-surface-container-low px-4 py-8 text-center text-on-surface-variant transition-colors duration-150 hover:border-primary hover:bg-surface-container focus-visible:border-primary focus-visible:bg-surface-container focus-visible:outline-none"
			>
				<span className="mb-2 flex size-12 items-center justify-center rounded-full bg-primary-container text-on-primary-container">
					<AlbumIcon size={24} />
				</span>
				<span className="text-base font-medium text-on-surface">Add files to the album</span>
				<span className="text-sm">Drop them here or click to browse</span>
				<input
					ref={inputRef}
					type="file"
					multiple
					hidden
					onChange={(e) => {
						take(e.target.files);
						e.target.value = '';
					}}
				/>
			</div>
			{error && (
				<p role="alert" className="text-sm text-error">
					{error}
				</p>
			)}
			<div className="flex justify-end">
				<button type="button" className="btn btn-text" onClick={onDone}>
					Add files later
				</button>
			</div>
		</div>
	);
}
