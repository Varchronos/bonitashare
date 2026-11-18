import type { ReactNode } from 'react';
import type { Selection } from '../../hooks/useSelection';

type Props = {
	selection: Selection;
	// What this toggle selects for; pressing it while another mode is on switches to this one.
	mode: string;
	max?: number;
	icon: ReactNode;
	label: string;
	// Extra classes for the idle button, e.g. a hover color.
	className?: string;
};

// A toolbar icon button that turns a selection mode on, with a Cancel beside it while that mode is on.
export default function SelectionToggle({ selection, mode, max, icon, label, className = '' }: Props) {
	const on = selection.mode === mode;
	return (
		<>
			<button
				type="button"
				className={`icon-btn ${on ? 'bg-secondary-container text-on-secondary-container' : className}`}
				aria-label={label}
				aria-pressed={on}
				title={label}
				onClick={() => (on ? selection.exit() : selection.start(mode, max))}
			>
				{icon}
			</button>
			{on && (
				<button type="button" className="btn btn-text" onClick={selection.exit}>
					Cancel
				</button>
			)}
		</>
	);
}
