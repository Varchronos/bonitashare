import type { ReactNode } from 'react';
import type { Selection } from '../../hooks/useSelection';

// Fixed to the bottom of the screen once something is selected: Cancel, then the mode's actions
// (`children`). The list should leave room at its end (pb-20) while this shows.
export default function SelectionBar({ selection, children }: { selection: Selection; children: ReactNode }) {
	if (!selection.active || selection.count === 0) return null;
	return (
		<div className="fixed inset-x-0 bottom-0 z-40 border-t border-outline-variant/60 bg-surface-container shadow-lg">
			<div className="mx-auto flex w-full max-w-page items-center justify-end gap-2 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
				<button type="button" className="btn btn-text" onClick={selection.exit}>
					Cancel
				</button>
				{children}
			</div>
		</div>
	);
}
