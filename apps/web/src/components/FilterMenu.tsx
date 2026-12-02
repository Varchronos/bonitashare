import { useEffect, useId, useRef, useState } from 'react';

// One group of choices in the menu, e.g. Visibility: Public / Private. Picking the chosen one again
// clears it, and "Any" clears it too.
export type FilterSection<V extends string = string> = {
	id: string;
	label: string;
	options: { value: V; label: string }[];
};

// The chosen value per section id; a section that's left out (or null) isn't filtering.
export type FilterValue = Record<string, string | null>;

type Props = {
	sections: FilterSection[];
	value: FilterValue;
	onChange: (value: FilterValue) => void;
};

// A filter icon button that opens a menu of sections. While any filter is on, the button becomes a
// tonal pill naming them, with an ✕ that clears them all. Same shape as SortMenu.
export default function FilterMenu({ sections, value, onChange }: Props) {
	const [open, setOpen] = useState(false);
	const rootRef = useRef<HTMLDivElement>(null);
	const menuId = useId();
	// e.g. "Private", or "Private · Video" once there are more sections.
	const activeLabels = sections.flatMap((s) => s.options.filter((o) => o.value === value[s.id]).map((o) => o.label));
	const active = activeLabels.length > 0;
	const currentLabel = active ? activeLabels.join(' · ') : 'None';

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

	const set = (id: string, next: string | null) => onChange({ ...value, [id]: next });

	return (
		<div ref={rootRef} className="relative">
			<div className={`flex items-center rounded-full ${active || open ? 'bg-secondary-container text-on-secondary-container' : ''}`}>
				<button
					type="button"
					className={
						active
							? 'state-layer inline-flex h-10 cursor-pointer items-center gap-2 rounded-full pr-1 pl-2.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-primary sm:pr-2'
							: `icon-btn ${open ? 'text-on-secondary-container' : ''}`
					}
					aria-label={`Filter: ${currentLabel}`}
					title={`Filter: ${currentLabel}`}
					aria-haspopup="menu"
					aria-expanded={open}
					aria-controls={menuId}
					onClick={() => setOpen((o) => !o)}
				>
					<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
						<path d="M4 6h16M7 12h10M10 18h4" />
					</svg>
					{active && <span className="hidden whitespace-nowrap sm:inline">{currentLabel}</span>}
				</button>
				{active && (
					<button
						type="button"
						className="mr-1 icon-btn icon-btn-sm text-on-secondary-container"
						aria-label="Clear filters"
						title="Clear filters"
						onClick={() => {
							onChange({});
							setOpen(false);
						}}
					>
						<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
							<path d="M6 6l12 12M18 6 6 18" />
						</svg>
					</button>
				)}
			</div>
			{open && (
				<div id={menuId} role="menu" aria-label="Filter" className="absolute top-full right-0 z-20 mt-1 min-w-52 rounded-xl bg-surface-container-high py-2 text-sm text-on-surface shadow-lg">
					{sections.map((section, i) => (
						<div key={section.id} role="group" aria-label={section.label}>
							{i > 0 && <div role="separator" className="my-2 h-px bg-outline-variant" />}
							<p className="px-4 pt-1 pb-2 text-xs font-medium text-on-surface-variant">{section.label}</p>
							<MenuItem checked={!value[section.id]} label="Any" onSelect={() => set(section.id, null)} />
							{section.options.map((o) => (
								<MenuItem
									key={o.value}
									checked={value[section.id] === o.value}
									label={o.label}
									onSelect={() => set(section.id, value[section.id] === o.value ? null : o.value)}
								/>
							))}
						</div>
					))}
				</div>
			)}
		</div>
	);
}

function MenuItem({ checked, label, onSelect }: { checked: boolean; label: string; onSelect: () => void }) {
	return (
		<button
			type="button"
			role="menuitemradio"
			aria-checked={checked}
			className="state-layer flex w-full cursor-pointer items-center gap-3 px-4 py-2 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
			onClick={onSelect}
		>
			<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={checked ? 'text-primary' : 'invisible'}>
				<path d="m5 12.5 4.5 4.5L19 7.5" />
			</svg>
			{label}
		</button>
	);
}
