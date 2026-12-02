import type { APIRoute } from 'astro';

// Browser-reachable proxy to the API's POST /albums/:id/files, for adding a selection of files to an album.
export const POST: APIRoute = async ({ request, params }) => {
	const res = await fetch(`${process.env.API_INTERNAL_URL}/api/v1/albums/${encodeURIComponent(params.id!)}/files`, {
		method: 'POST',
		headers: {
			cookie: request.headers.get('cookie') ?? '',
			'content-type': 'application/json',
		},
		body: await request.text(),
	});

	return new Response(res.body, {
		status: res.status,
		headers: { 'content-type': 'application/json' },
	});
};
