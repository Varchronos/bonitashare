import type { APIRoute } from 'astro';

// Browser-reachable proxy to the API's POST /albums/:id/files/remove, for removing a selection of files
// from an album on its page.
export const POST: APIRoute = async ({ request, params }) => {
	const res = await fetch(`${process.env.API_INTERNAL_URL}/api/v1/albums/${encodeURIComponent(params.id!)}/files/remove`, {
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
