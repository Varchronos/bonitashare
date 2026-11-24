import type { APIRoute } from 'astro';

// Browser-reachable proxy to the API's DELETE /albums/:id (with ?deleteFiles=true to delete its files
// too), for the delete button on the album page.
export const DELETE: APIRoute = async ({ request, params, url }) => {
	const res = await fetch(`${process.env.API_INTERNAL_URL}/api/v1/albums/${encodeURIComponent(params.id!)}${url.search}`, {
		method: 'DELETE',
		headers: { cookie: request.headers.get('cookie') ?? '' },
	});

	return new Response(res.body, {
		status: res.status,
		headers: { 'content-type': 'application/json' },
	});
};
