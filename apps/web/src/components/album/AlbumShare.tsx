import { useEffect, useState } from 'react';
import CopyLinkButton from '../CopyLinkButton';
import ShareLinks from '../upload/ShareLinks';

// An album card's Copy and share buttons. Offered whatever the album's visibility: the link is the
// same, and who can open it is up to the album's visibility.
export default function AlbumShare({ albumId }: { albumId: string }) {
	// Rendered on the server too, which has no window; the link is relative until hydrated.
	const [origin, setOrigin] = useState('');
	useEffect(() => setOrigin(window.location.origin), []);
	const link = `${origin}/a/${albumId}`;

	return (
		<div className="flex flex-wrap items-center gap-1">
			<CopyLinkButton link={link} label="Copy link" />
			<ShareLinks link={link} />
		</div>
	);
}
