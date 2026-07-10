import type { APIRoute } from 'astro';
import { requireAdminSession } from '../../../../../lib/admin-auth';
import { approveSubmission } from '../../../../../lib/submissions-store';
import categories from '../../../../../content/categories.json';

export const prerender = false;

export const POST: APIRoute = async ({ params, request, cookies }) => {
	const unauthorized = requireAdminSession(cookies);
	if (unauthorized) return unauthorized;

	const id = params.id;
	if (!id) {
		return new Response(JSON.stringify({ error: 'Missing submission id' }), { status: 400 });
	}

	const body = await request.json().catch(() => null);
	const category = body?.category;
	if (typeof category !== 'string' || !categories.some((c) => c.id === category)) {
		return new Response(JSON.stringify({ error: 'Invalid category' }), { status: 400 });
	}

	try {
		const submission = await approveSubmission(id, category);
		return new Response(JSON.stringify(submission), {
			status: 200,
			headers: { 'Content-Type': 'application/json' },
		});
	} catch (err) {
		return new Response(JSON.stringify({ error: err instanceof Error ? err.message : 'Approve failed' }), {
			status: 404,
		});
	}
};
