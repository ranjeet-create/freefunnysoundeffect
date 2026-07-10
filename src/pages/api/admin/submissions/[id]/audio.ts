import type { APIRoute } from 'astro';
import { requireAdminSession } from '../../../../../lib/admin-auth';
import { getSubmissionAudio } from '../../../../../lib/submissions-store';

export const prerender = false;

// Pending/approved-but-unpublished audio hasn't had its rights confirmed by
// anyone but the submitter yet, so this stays behind the admin session rather
// than being a guessable public URL.
export const GET: APIRoute = async ({ params, cookies }) => {
	const unauthorized = requireAdminSession(cookies);
	if (unauthorized) return unauthorized;

	const id = params.id;
	if (!id) return new Response('Missing submission id', { status: 400 });

	const audio = await getSubmissionAudio(id);
	if (!audio) return new Response('Not found', { status: 404 });

	return new Response(audio.data, {
		status: 200,
		headers: { 'Content-Type': audio.contentType, 'Cache-Control': 'private, no-store' },
	});
};
