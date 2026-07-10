import type { APIRoute } from 'astro';
import { requireAdminSession } from '../../../../../lib/admin-auth';
import { rejectSubmission } from '../../../../../lib/submissions-store';

export const prerender = false;

export const POST: APIRoute = async ({ params, cookies }) => {
	const unauthorized = requireAdminSession(cookies);
	if (unauthorized) return unauthorized;

	const id = params.id;
	if (!id) {
		return new Response(JSON.stringify({ error: 'Missing submission id' }), { status: 400 });
	}

	try {
		await rejectSubmission(id);
		return new Response(null, { status: 204 });
	} catch (err) {
		return new Response(JSON.stringify({ error: err instanceof Error ? err.message : 'Reject failed' }), {
			status: 404,
		});
	}
};
