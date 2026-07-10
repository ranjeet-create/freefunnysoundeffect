import type { APIRoute } from 'astro';
import { requireAdminSession } from '../../../lib/admin-auth';
import { publishApproved } from '../../../lib/publish';

export const prerender = false;

export const POST: APIRoute = async ({ cookies }) => {
	const unauthorized = requireAdminSession(cookies);
	if (unauthorized) return unauthorized;

	try {
		const result = await publishApproved();
		return new Response(JSON.stringify(result), { status: 200, headers: { 'Content-Type': 'application/json' } });
	} catch (err) {
		return new Response(JSON.stringify({ error: err instanceof Error ? err.message : 'Publish failed' }), {
			status: 500,
			headers: { 'Content-Type': 'application/json' },
		});
	}
};
