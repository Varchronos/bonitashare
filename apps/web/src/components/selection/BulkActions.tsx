import { useEffect, useId, useRef, useState, type ComponentType, type ReactNode } from 'react';
import type { Selection } from '../../hooks/useSelection';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import Tooltip from '../Tooltip';
import { CloseIcon, PencilIcon } from '../upload/icons';

// What a bulk action's confirmation step gets. It renders its own dialog (open while `open`), and
// calls onConfirm with whatever the action needs beyond the ids: nothing for delete, the chosen album
// for adding to one.
export type BulkConfirmProps<T> = {
	open: boolean;
	count: number;
	pending: boolean;
	error: string | null;
	onConfirm: (input: T) => void;
	onCancel: () => void;
};

// What a run of an action came to. `done` are the ids it handled (deselected, given to onDone); any
// others stay selected and are reported as skipped. `notice` goes in a snackbar, for results the list
// itself doesn't show (added to an album, some already there).
export type BulkResult = { done: string[]; notice?: ReactNode };

// One entry in the bulk action menu. Picking it turns on selecting for `id`; the selection bar then
// offers it, and running it goes through `confirmation` first.
export type BulkAction<T = void> = {
	// Also the selection mode.
	id: string;
	title: string;
	icon: ReactNode;
	// How many items it takes at once.
	max?: number;
	// Red button in the selection bar, red hover in the menu.
	danger?: boolean;
	action: (ids: string[], input: T) => Promise<BulkResult>;
	confirmation: ComponentType<BulkConfirmProps<T>>;
	// After a run that handled at least one id, e.g. to drop deleted files from the list.
	onDone?: (ids: string[]) => void;
	// The note shown when some ids were skipped, e.g. "2 files couldn't be deleted."
	skippedMessage?: (count: number) => string;
};

// Actions with different inputs in one list. Each one's own types are checked where it's defined.
// Build them once (useMemo): `confirmation` is a component, and a new one each render remounts it.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyBulkAction = BulkAction<any>;

// The toolbar's pencil button: a menu of bulk actions. Picking one starts selecting for it; while one
// is on, the button stays highlighted and a Cancel sits beside it.
export function BulkActionMenu({ selection, actions }: { selection: Selection; actions: AnyBulkAction[] }) {
	const [open, setOpen] = useState(false);
	const rootRef = useRef<HTMLDivElement>(null);
	const menuId = useId();
	const current = actions.find((a) => a.id === selection.mode);

	// Closes on a click outside or Escape, the way native menus do.
	useEffect(() => {
		if (!open) return;
		const onPointer = (e: PointerEvent) => {
			if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
		};
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape') setOpen(false);
		};
		document.addEventListener('pointerdown', onPointer);
		document.addEventListener('keydown', onKey);
		return () => {
			document.removeEventListener('pointerdown', onPointer);
			document.removeEventListener('keydown', onKey);
		};
	}, [open]);

	if (actions.length === 0) return null;

	return (
		<>
			<div ref={rootRef} className="relative">
				<Tooltip label={current ? `Bulk action: ${current.title}` : 'Bulk action'}>
					<button
						type="button"
						className={`icon-btn ${current || open ? 'bg-secondary-container text-on-secondary-container' : ''}`}
						aria-label="Bulk action"
						aria-haspopup="menu"
						aria-expanded={open}
						aria-controls={menuId}
						onClick={() => setOpen((o) => !o)}
					>
						<PencilIcon />
					</button>
				</Tooltip>
				{open && (
					<div id={menuId} role="menu" aria-label="Bulk action" className="absolute top-full right-0 z-30 mt-1 min-w-52 rounded-xl bg-surface-container-high py-2 text-sm text-on-surface shadow-lg">
						{actions.map((a) => (
							<button
								key={a.id}
								type="button"
								role="menuitemradio"
								aria-checked={a.id === selection.mode}
								className={`state-layer flex w-full cursor-pointer items-center gap-3 px-4 py-2 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary ${a.id === selection.mode ? 'text-primary' : ''} ${a.danger ? 'hover:text-error' : ''}`}
								onClick={() => {
									if (a.id !== selection.mode) selection.start(a.id, a.max);
									setOpen(false);
								}}
							>
								{a.icon}
								{a.title}
							</button>
						))}
					</div>
				)}
			</div>
			{current && (
				<button type="button" className="btn btn-text" onClick={selection.exit}>
					Cancel
				</button>
			)}
		</>
	);
}

// The selection bar's button for the action that's on: opens its confirmation, runs it, then drops the
// handled ids. If all were handled selecting ends; otherwise the rest stay selected with a note.
type ButtonProps = {
	selection: Selection;
	action: AnyBulkAction;
	// Receives the run's notice, for a snackbar that outlives the selection bar.
	onNotice: (message: ReactNode) => void;
};

export function BulkActionButton({ selection, action: bulk, onNotice }: ButtonProps) {
	const [confirming, setConfirming] = useState(false);
	const [skipped, setSkipped] = useState(0);
	const run = useAsyncAction({
		triggerFn: ({ ids, input }: { ids: string[]; input: unknown }) => bulk.action(ids, input),
		onSuccess: ({ done, notice }, { ids }) => {
			setConfirming(false);
			if (done.length > 0) bulk.onDone?.(done);
			if (notice) onNotice(notice);
			const left = ids.length - done.length;
			if (left === 0) {
				selection.exit();
				return;
			}
			selection.deselect(done);
			setSkipped(left);
		},
	});

	const Confirmation = bulk.confirmation;
	const note = skipped > 0 ? (bulk.skippedMessage?.(skipped) ?? `${skipped} ${skipped === 1 ? 'item was' : 'items were'} skipped.`) : null;
	return (
		<>
			{note && <span className="order-first mr-auto min-w-0 truncate text-sm text-error">{note}</span>}
			<button
				type="button"
				className={`btn ${bulk.danger ? 'bg-error-fill text-on-error-fill not-disabled:hover:shadow-sm' : 'btn-filled'}`}
				disabled={run.isPending}
				onClick={() => setConfirming(true)}
			>
				{bulk.icon}
				{bulk.title}
			</button>
			<Confirmation
				open={confirming}
				count={selection.count}
				pending={run.isPending}
				error={run.error?.message ?? null}
				onConfirm={(input: unknown) => {
					if (run.isPending) return;
					setSkipped(0);
					run.trigger({ ids: [...selection.selected], input });
				}}
				onCancel={() => !run.isPending && setConfirming(false)}
			/>
		</>
	);
}

// A message at the bottom of the screen that goes away by itself, e.g. after a bulk action.
export function Snackbar({ message, onClose }: { message: ReactNode; onClose: () => void }) {
	useEffect(() => {
		const timer = setTimeout(onClose, 6000);
		return () => clearTimeout(timer);
	}, [message]);
	return (
		<div role="status" className="fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
			<div className="flex max-w-page min-w-0 items-center gap-3 rounded-lg bg-on-surface py-2 pr-2 pl-4 text-sm text-surface shadow-lg">
				<span className="min-w-0">{message}</span>
				<button type="button" className="icon-btn icon-btn-sm text-surface" aria-label="Dismiss" onClick={onClose}>
					<CloseIcon size={16} />
				</button>
			</div>
		</div>
	);
}
