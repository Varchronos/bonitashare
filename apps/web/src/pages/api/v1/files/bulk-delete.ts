import type { APIRoute } from 'astro';

// Browser-reachable proxy to the API's POST /files/bulk-delete, for deleting a selection on the upload page.
export const POST: APIRoute = async ({ request }) => {
	const res = await fetch(`${process.env.API_INTERNAL_URL}/api/v1/files/bulk-delete`, {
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
