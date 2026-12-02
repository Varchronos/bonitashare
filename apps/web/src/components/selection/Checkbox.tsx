import { useEffect, useRef, type InputHTMLAttributes } from 'react';

type Props = { indeterminate?: boolean } & Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>;

// A styled checkbox. The native box is hidden; the input stays the click and focus target, and the
// check or dash is drawn over it.
export default function Checkbox({ indeterminate = false, ...props }: Props) {
	const ref = useRef<HTMLInputElement>(null);
	// Indeterminate has no attribute; it's only settable on the element.
	useEffect(() => {
		if (ref.current) ref.current.indeterminate = indeterminate;
	}, [indeterminate]);

	return (
		<span className="relative inline-grid size-5 shrink-0 place-items-center">
			<input
				ref={ref}
				type="checkbox"
				className="peer col-start-1 row-start-1 size-5 cursor-pointer appearance-none rounded-md border-2 border-on-surface-variant bg-surface/80 transition-colors checked:border-primary checked:bg-primary indeterminate:border-primary indeterminate:bg-primary not-disabled:hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-40"
				{...props}
			/>
			<svg
				className="pointer-events-none col-start-1 row-start-1 hidden size-3.5 text-on-primary peer-checked:block"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				strokeWidth="3.5"
				strokeLinecap="round"
				strokeLinejoin="round"
				aria-hidden="true"
			>
				<path d="m5 12.5 4.5 4.5L19 7.5" />
			</svg>
			<svg
				className="pointer-events-none col-start-1 row-start-1 hidden size-3.5 text-on-primary peer-indeterminate:block"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				strokeWidth="3.5"
				strokeLinecap="round"
				aria-hidden="true"
			>
				<path d="M6 12h12" />
			</svg>
		</span>
	);
}
