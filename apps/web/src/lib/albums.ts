import type { AstroGlobal } from 'astro';
import type { AlbumDeleted, AlbumFilesAdded, AlbumFilesRemoved, AlbumDetail, AlbumPage, AlbumSummary, AlbumUpsert, ApiResponse } from '@bonitashare/shared-types';
import { refreshSession } from './session';

// Server-to-server during render: the first page of the signed-in user's albums. Null if the API
// couldn't answer.
export async function getAlbums(cookie: string): Promise<AlbumPage | null> {
	try {
		const res = await fetch(`${process.env.API_INTERNAL_URL}/api/v1/albums`, { headers: { cookie } });
		const { data } = (await res.json()) as ApiResponse<AlbumPage>;
		return data;
	} catch {
		return null;
	}
}

// Server-to-server during render: one album as its page shows it. Anyone can open unlisted and listed
// albums, so this only renews a session the visitor already has, like the file share page.
export async function getAlbum(Astro: AstroGlobal, id: string): Promise<ApiResponse<AlbumDetail>> {
	const { cookie } = await refreshSession(Astro);
	try {
		const res = await fetch(`${process.env.API_INTERNAL_URL}/api/v1/albums/${encodeURIComponent(id)}`, { headers: { cookie } });
		return (await res.json()) as ApiResponse<AlbumDetail>;
	} catch {
		return { data: null, error: { code: 'UNAVAILABLE', message: "Couldn't load the album." } };
	}
}

// Browser side, through the pages/api/v1/albums proxy: a page of the user's albums, newest first,
// only those whose title contains `query` when there is one.
export async function fetchAlbums(query: string, cursor: string | null, signal?: AbortSignal): Promise<AlbumPage> {
	const params = new URLSearchParams();
	if (query.trim()) params.set('q', query.trim());
	if (cursor) params.set('cursor', cursor);
	const search = params.size ? `?${params}` : '';
	const res = await fetch(`/api/v1/albums${search}`, { signal });
	const body = (await res.json().catch(() => null)) as ApiResponse<AlbumPage> | null;
	if (!body?.data) throw new Error(body?.error?.message ?? "Couldn't load your albums.");
	return body.data;
}

// Browser side, through the same proxy: creates the album, or edits it when `id` is set.
export async function saveAlbum(album: AlbumUpsert): Promise<AlbumSummary> {
	let body: ApiResponse<AlbumSummary> | null;
	try {
		const res = await fetch('/api/v1/albums', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(album),
		});
		body = (await res.json().catch(() => null)) as ApiResponse<AlbumSummary> | null;
	} catch {
		throw new Error("Couldn't reach the server. Check your connection and try again.");
	}
	if (!body?.data) throw new Error(body?.error?.message ?? "Couldn't save the album. Try again.");
	return body.data;
}

// Browser side, through the pages/api/v1/albums/[id] proxy. The album is gone at once; with
// deleteFiles its files go to Recently deleted too, except ones also in another album.
export async function deleteAlbum({ id, deleteFiles }: { id: string; deleteFiles: boolean }): Promise<AlbumDeleted> {
	let body: ApiResponse<AlbumDeleted> | null;
	try {
		const res = await fetch(`/api/v1/albums/${encodeURIComponent(id)}${deleteFiles ? '?deleteFiles=true' : ''}`, { method: 'DELETE' });
		body = (await res.json().catch(() => null)) as ApiResponse<AlbumDeleted> | null;
	} catch {
		throw new Error("Couldn't reach the server. Check your connection and try again.");
	}
	if (!body?.data) throw new Error(body?.error?.message ?? "Couldn't delete the album. Try again.");
	return body.data;
}

// Browser side, through the pages/api/v1/albums/[id]/files proxy: adds the user's own files to their
// album, resolving to the ids now added and those already in it. Any others weren't addable.
export async function addFilesToAlbum(albumId: string, fileIds: string[]): Promise<AlbumFilesAdded> {
	let body: ApiResponse<AlbumFilesAdded> | null;
	try {
		const res = await fetch(`/api/v1/albums/${encodeURIComponent(albumId)}/files`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ fileIds }),
		});
		body = (await res.json().catch(() => null)) as ApiResponse<AlbumFilesAdded> | null;
	} catch {
		throw new Error("Couldn't reach the server. Check your connection and try again.");
	}
	if (!body?.data) throw new Error(body?.error?.message ?? "Couldn't add the files to the album. Try again.");
	return body.data;
}

// Browser side, through the pages/api/v1/albums/[id]/files/remove proxy: takes files out of the user's
// album, leaving the files themselves. Resolves to the ids removed; the rest weren't in it.
export async function removeFilesFromAlbum(albumId: string, fileIds: string[]): Promise<string[]> {
	let body: ApiResponse<AlbumFilesRemoved> | null;
	try {
		const res = await fetch(`/api/v1/albums/${encodeURIComponent(albumId)}/files/remove`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ fileIds }),
		});
		body = (await res.json().catch(() => null)) as ApiResponse<AlbumFilesRemoved> | null;
	} catch {
		throw new Error("Couldn't reach the server. Check your connection and try again.");
	}
	if (!body?.data) throw new Error(body?.error?.message ?? "Couldn't remove the files from the album. Try again.");
	return body.data.removed;
}
