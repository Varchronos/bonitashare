import type { APIRoute } from 'astro';

// Browser-reachable proxy to the API's GET /albums, for the upload page's album picker (search and paging).
export const GET: APIRoute = async ({ request, url }) => {
	const res = await fetch(`${process.env.API_INTERNAL_URL}/api/v1/albums${url.search}`, {
		headers: { cookie: request.headers.get('cookie') ?? '' },
	});

	return new Response(res.body, {
		status: res.status,
		headers: { 'content-type': 'application/json' },
	});
};

// Browser-reachable proxy to the API's POST /albums, which creates an album or edits one.
export const POST: APIRoute = async ({ request }) => {
	const res = await fetch(`${process.env.API_INTERNAL_URL}/api/v1/albums`, {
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
