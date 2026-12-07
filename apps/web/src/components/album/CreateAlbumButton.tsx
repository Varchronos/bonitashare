import { AlbumIcon } from '../upload/icons';

// The "Create album" button, shared by the upload page and the empty albums page. Opening the album flow is
// up to the caller: the upload page has its own flow, which also takes files.
export default function CreateAlbumButton({ onClick }: { onClick: () => void }) {
	return (
		<button type="button" className="btn btn-tonal" onClick={onClick}>
			<AlbumIcon size={18} />
			Create album
		</button>
	);
}
