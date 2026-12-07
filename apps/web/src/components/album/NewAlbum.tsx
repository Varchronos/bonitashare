import { useState } from 'react';
import Modal from '../Modal';
import { CreateStep } from '../upload/AlbumUploadFlow';
import CreateAlbumButton from './CreateAlbumButton';

// Create album on the albums page: the same button and "New album" form as the upload page, without its
// next step of adding files, which needs the uploader that only the upload page runs. Once the album is
// made the page reloads, so it shows up in the list.
export default function NewAlbum() {
	const [open, setOpen] = useState(false);

	return (
		<>
			<CreateAlbumButton onClick={() => setOpen(true)} />
			{open && (
				<Modal open onClose={() => setOpen(false)} title="New album">
					<CreateStep count={0} onBack={() => setOpen(false)} onCreated={() => location.reload()} />
				</Modal>
			)}
		</>
	);
}
