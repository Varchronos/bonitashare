import { useEffect, useState } from 'react';

// Copies to the clipboard, resolving to whether it worked. Clipboard access can be denied (permissions,
// an insecure context); the link is still shown and selectable then, so callers can carry on.
export async function copyLink(url: string): Promise<boolean> {
	try {
		await navigator.clipboard.writeText(url);
		return true;
	} catch {
		return false;
	}
}

type Status = 'idle' | 'copied' | 'failed';

// A tonal Copy button that shows a tick and "Copied" for a moment after a click, or "Couldn't copy"
// when the clipboard refused.
export default function CopyLinkButton({ link, label = 'Copy' }: { link: string; label?: string }) {
	const [status, setStatus] = useState<Status>('idle');

	useEffect(() => {
		if (status === 'idle') return;
		const timer = setTimeout(() => setStatus('idle'), 2000);
		return () => clearTimeout(timer);
	}, [status]);

	return (
		<button
			type="button"
			className={`btn btn-tonal btn-sm ${status === 'failed' ? 'text-error' : ''}`}
			onClick={async () => setStatus((await copyLink(link)) ? 'copied' : 'failed')}
		>
			{status === 'copied' && (
				<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
					<path d="m5 12.5 4.5 4.5L19 7.5" />
				</svg>
			)}
			{/* Announced to screen readers when it changes. */}
			<span aria-live="polite">{status === 'copied' ? 'Copied' : status === 'failed' ? "Couldn't copy" : label}</span>
		</button>
	);
}
