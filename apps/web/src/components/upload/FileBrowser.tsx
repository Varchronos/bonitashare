import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { formatBytes, type UserFile } from '@bonitashare/shared-types';
import { copyLink } from './TaskRow';
import { CloseIcon, GridIcon, ListIcon, SearchIcon, TrashIcon } from './icons';
import FileThumb from './FileThumb';
import ShareLinks from './ShareLinks';
import { useDeleteFile } from './useDeleteFile';
import { useStoredState } from '../../hooks/useStoredState';
import { useSelection } from '../../hooks/useSelection';
import Checkbox from '../selection/Checkbox';
import SelectAll from '../selection/SelectAll';
import SelectionBar from '../selection/SelectionBar';
import { BulkActionButton, BulkActionMenu, Snackbar, type AnyBulkAction } from '../selection/BulkActions';
import { bulkRemoveFromAlbumAction } from '../album/BulkRemoveFromAlbum';
import SortMenu, { type SortOption, type SortValue } from '../SortMenu';
import FilterMenu, { type FilterSection, type FilterValue } from '../FilterMenu';
import { DEFAULT_FILE_SORT, FILE_SORT_OPTIONS, fileCategory, groupByCategory, sortFiles, type FileSortKey } from '../../lib/file-sort';

type View = 'grid' | 'list';

const isView = (v: unknown): v is View => v === 'grid' || v === 'list';

const FILTER_SECTIONS: FilterSection[] = [
	{
		id: 'visibility',
		label: 'Visibility',
		options: [
			{ value: 'public', label: 'Public' },
			{ value: 'private', label: 'Private' },
		],
	},
];

type Props = {
	files: UserFile[];
	heading: ReactNode;
	// Where this list's sort and view are remembered, so each kind of list keeps its own.
	storageKey: string;
	// Search, sort, view and bulk tools. Off for short previews, which keep the given order as cards.
	showTools?: boolean;
	sortOptions?: SortOption<FileSortKey>[];
	defaultSort?: SortValue<FileSortKey>;
	// The owner's own list: per-file delete buttons, reporting the id now deleted. Without it the
	// files have none.
	onDeleted?: (ids: string[]) => void;
	// The pencil menu's actions (bulk delete, add to album, ...). Keep the array stable (useMemo).
	bulkActions?: AnyBulkAction[];
	// The owner's album page: adds "Remove from album" (which can delete the files instead) to the
	// bulk actions, reporting the ids that left the album. Keep onRemoved stable (useCallback).
	albumId?: string;
	onRemoved?: (ids: string[]) => void;
	// The search box's placeholder, also its label as "… by name".
	searchPlaceholder?: string;
	// Added to "No files match" when the search couldn't see every file (only some pages loaded).
	searchNote?: string;
	// After the list: load more, links and the like.
	children?: ReactNode;
};

// A list of files as cards or rows, with search, sort (grouping by type too) and a grid/list switch.
// Shared by the upload page's own files and album pages; the caller loads the files and passes them in.
export default function FileBrowser({
	files,
	heading,
	storageKey,
	showTools = true,
	sortOptions = FILE_SORT_OPTIONS,
	defaultSort = DEFAULT_FILE_SORT,
	onDeleted,
	bulkActions: givenActions,
	albumId,
	onRemoved,
	searchPlaceholder = 'Search files',
	searchNote,
	children,
}: Props) {
	// This also renders on the server, which has no window; links are relative until hydrated.
	const [origin, setOrigin] = useState('');
	const [query, setQuery] = useState('');
	// Not remembered across visits, unlike sort and view: a filter left on would quietly hide files.
	const [filters, setFilters] = useState<FilterValue>({});
	const isSort = (v: unknown): v is SortValue<FileSortKey> =>
		typeof v === 'object' &&
		v !== null &&
		sortOptions.some((o) => o.value === (v as SortValue<FileSortKey>).key) &&
		['asc', 'desc'].includes((v as SortValue<FileSortKey>).dir);
	const [sort, setSort] = useStoredState(`${storageKey}.sort`, defaultSort, isSort);
	const [view, setView] = useStoredState<View>(`${storageKey}.view`, 'grid', isView);
	// Bulk actions: picking one from the toolbar menu turns on checkboxes for it (its id is the mode).
	const selection = useSelection();
	const bulkActions = useMemo<AnyBulkAction[]>(
		() => [...(givenActions ?? []), ...(albumId && onRemoved ? [bulkRemoveFromAlbumAction(albumId, onRemoved)] : [])],
		[givenActions, albumId, onRemoved],
	);
	const activeAction = bulkActions.find((a) => a.id === selection.mode);
	const [notice, setNotice] = useState<ReactNode>(null);

	useEffect(() => setOrigin(window.location.origin), []);

	const needle = query.trim().toLowerCase();
	const visibility = showTools ? filters.visibility : null;
	// Plain substring match for now (fuzzy search comes later).
	const matching =
		showTools && (needle || visibility)
			? files.filter((f) => (!needle || f.filename.toLowerCase().includes(needle)) && (!visibility || f.visibility === visibility))
			: files;
	const sorted = showTools ? sortFiles(matching, sort) : matching;
	const activeView = showTools ? view : 'grid';

	const renderList = (list: UserFile[]) => (
		<FileList view={activeView}>
			{list.map((file) => (
				<FileRow
					key={file.id}
					file={file}
					origin={origin}
					view={activeView}
					selecting={selection.active}
					selected={selection.isSelected(file.id)}
					canSelect={!selection.atMax}
					onToggle={() => selection.toggle(file.id)}
					onDeleted={onDeleted && (() => onDeleted([file.id]))}
				/>
			))}
		</FileList>
	);

	return (
		<section className={`flex flex-col gap-3 ${selection.count > 0 ? 'pb-20' : ''}`}>
			<div className="flex flex-wrap items-center justify-between gap-3">
				<h2 className="text-title">{heading}</h2>
				{showTools && (
					<div className="flex w-full items-center gap-1 sm:w-auto">
						<label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-full bg-surface-container-high px-4 text-on-surface-variant focus-within:outline-2 focus-within:outline-primary sm:w-64 sm:flex-none">
							<SearchIcon />
							<input
								type="search"
								className="min-w-0 flex-1 bg-transparent text-sm text-on-surface outline-none placeholder:text-on-surface-variant [&::-webkit-search-cancel-button]:hidden"
								placeholder={searchPlaceholder}
								aria-label={`${searchPlaceholder} by name`}
								value={query}
								onChange={(e) => setQuery(e.target.value)}
								onKeyDown={(e) => e.key === 'Escape' && setQuery('')}
							/>
							{query && (
								<button type="button" className="-mr-2 icon-btn icon-btn-sm" aria-label="Clear search" onClick={() => setQuery('')}>
									<CloseIcon />
								</button>
							)}
						</label>
						<FilterMenu sections={FILTER_SECTIONS} value={filters} onChange={setFilters} />
						<SortMenu options={sortOptions} value={sort} onChange={setSort} defaultValue={defaultSort} />
						<button
							type="button"
							className="icon-btn"
							aria-label={view === 'grid' ? 'Switch to list view' : 'Switch to card view'}
							title={view === 'grid' ? 'List view' : 'Card view'}
							onClick={() => setView(view === 'grid' ? 'list' : 'grid')}
						>
							{view === 'grid' ? <ListIcon /> : <GridIcon />}
						</button>
						<BulkActionMenu selection={selection} actions={bulkActions} />
					</div>
				)}
			</div>
			{bulkActions.length > 0 && <SelectAll selection={selection} ids={sorted.map((f) => f.id)} />}
			{sorted.length === 0 && (needle || visibility) ? (
				<p className="card p-6 text-center text-sm text-on-surface-variant">
					{needle ? `No ${visibility ? `${visibility} ` : ''}files match “${query.trim()}”.` : `No ${visibility} files.`}
					{searchNote && ` ${searchNote}`}
				</p>
			) : showTools && sort.key === 'type' ? (
				groupByCategory(sorted).map((group) => (
					<div key={group.category} className="flex flex-col gap-2">
						<h3 className="pt-2 text-sm font-medium text-on-surface-variant">
							{group.category} <span className="font-normal">· {group.files.length}</span>
						</h3>
						{renderList(group.files)}
					</div>
				))
			) : (
				renderList(sorted)
			)}
			{children}
			{activeAction && (
				<SelectionBar selection={selection}>
					<BulkActionButton key={activeAction.id} selection={selection} action={activeAction} onNotice={setNotice} />
				</SelectionBar>
			)}
			{notice && <Snackbar message={notice} onClose={() => setNotice(null)} />}
		</section>
	);
}

function FileList({ view, children }: { view: View; children: ReactNode }) {
	return view === 'grid' ? (
		<ul className="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3 lg:grid-cols-4">{children}</ul>
	) : (
		<ul className="card flex flex-col divide-y divide-outline-variant/60 overflow-hidden">{children}</ul>
	);
}

type FileRowProps = {
	file: UserFile;
	origin: string;
	view: View;
	selecting?: boolean;
	selected?: boolean;
	// False once the cap is reached: only selected rows can still be toggled (off).
	canSelect?: boolean;
	onToggle?: () => void;
	// The owner's list: a delete button that calls this once the file is deleted. No button without it.
	onDeleted?: () => void;
};

// Colours match the albums page: Public on primary, Private neutral.
function VisibilityPill({ visibility }: { visibility: UserFile['visibility'] }) {
	return (
		<span
			className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${visibility === 'private' ? 'bg-surface-container-high text-on-surface-variant' : 'bg-primary-container text-on-primary-container'}`}
		>
			{visibility === 'private' ? 'Private' : 'Public'}
		</span>
	);
}

function FileRow({ file, origin, view, selecting = false, selected = false, canSelect = true, onToggle, onDeleted }: FileRowProps) {
	const { remove, deleting, error } = useDeleteFile(file.id, file.filename, onDeleted ?? (() => {}));
	const isVideo = file.contentType?.startsWith('video/') ?? false;
	const link = `${origin}/f/${file.id}`;
	const disabled = !selected && !canSelect;
	const deleteButton = onDeleted && (
		<button type="button" className="icon-btn icon-btn-sm hover:text-error" aria-label="Delete" disabled={deleting} onClick={remove}>
			<TrashIcon />
		</button>
	);
	// In selection mode the whole row toggles; links and actions are hidden so a tap can't navigate away.
	const select = selecting ? { onClick: () => !disabled && onToggle?.(), 'aria-selected': selected } : {};
	const checkbox = selecting && (
		<Checkbox
			checked={selected}
			disabled={disabled}
			onChange={() => onToggle?.()}
			onClick={(e) => e.stopPropagation()}
			aria-label={`Select ${file.filename}`}
		/>
	);
	const name = selecting ? (
		<span className="truncate text-sm font-medium text-on-surface">{file.filename}</span>
	) : (
		<a href={link} target="_blank" rel="noreferrer" className="truncate text-sm font-medium text-on-surface hover:underline">
			{file.filename}
		</a>
	);

	if (view === 'list') {
		return (
			<li
				className={`flex min-w-0 items-center gap-3 px-3 py-2 transition-colors hover:bg-surface-container-high ${selecting ? (disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer') : ''} ${selected ? 'bg-secondary-container/60' : ''}`}
				{...select}
			>
				<div className="w-16 shrink-0 sm:w-20">
					<FileThumb url={file.thumbnailUrl} isVideo={isVideo} />
				</div>
				<div className="flex min-w-0 flex-1 flex-col gap-0.5">
					<div className="flex min-w-0 items-center gap-2">
						{name}
						<VisibilityPill visibility={file.visibility} />
					</div>
					{error ? (
						<span className="truncate text-xs text-error">{error}</span>
					) : (
						<span className="truncate text-xs text-on-surface-variant">
							{formatBytes(file.sizeBytes)} · {fileCategory(file.contentType)} · {new Date(file.uploadedAt).toLocaleDateString()}
							{file.expiresAt && ` · Expires ${new Date(file.expiresAt).toLocaleDateString()}`}
						</span>
					)}
				</div>
				{!selecting && (
					<div className="flex shrink-0 items-center gap-1">
						<button type="button" className="btn btn-tonal btn-sm" onClick={() => copyLink(link)}>
							Copy
						</button>
						<span className="hidden sm:contents">
							<ShareLinks link={link} />
						</span>
						{deleteButton}
					</div>
				)}
				{checkbox}
			</li>
		);
	}

	return (
		<li
			className={`card relative flex min-w-0 flex-col p-2 transition-colors hover:bg-surface-container-high ${selecting ? (disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer') : ''} ${selected ? 'bg-secondary-container outline-2 outline-primary hover:bg-secondary-container' : ''}`}
			{...select}
		>
			{selecting && <span className="absolute top-4 right-4 z-10 flex">{checkbox}</span>}
			<FileThumb url={file.thumbnailUrl} isVideo={isVideo} />
			<div className="flex min-w-0 flex-1 flex-col gap-2 px-2 pt-3 pb-1">
				<div className="flex items-center justify-between gap-3">
					<span className="min-w-0 flex-1 truncate text-sm font-medium text-on-surface">{file.filename}</span>
					{!selecting && deleteButton && <div className="-mr-1 flex shrink-0 items-center">{deleteButton}</div>}
				</div>
				<div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
					<div className="flex min-w-0 items-center gap-2">
						{error ? (
							<span className="min-w-0 truncate text-xs text-error">{error}</span>
						) : (
							<span className="min-w-0 truncate text-xs text-on-surface-variant">{formatBytes(file.sizeBytes)}</span>
						)}
						<VisibilityPill visibility={file.visibility} />
					</div>
					{file.expiresAt && (
						<span className="shrink-0 text-xs text-on-surface-variant">Expires {new Date(file.expiresAt).toLocaleDateString()}</span>
					)}
				</div>
				{!selecting && (
					<>
						<a href={link} target="_blank" rel="noreferrer" className="truncate text-xs text-primary hover:underline">
							{link}
						</a>
						<div className="flex flex-wrap items-center gap-1">
							<button type="button" className="btn btn-tonal btn-sm" onClick={() => copyLink(link)}>
								Copy
							</button>
							<ShareLinks link={link} />
						</div>
					</>
				)}
			</div>
		</li>
	);
}
