import type { APIRoute } from 'astro';
import { createSubmission } from '../../lib/submissions-store';
import { MAX_FILE_BYTES } from '../../scripts/audio-validation';

export const prerender = false;

function jsonError(message: string, status: number) {
	return new Response(JSON.stringify({ error: message }), {
		status,
		headers: { 'Content-Type': 'application/json' },
	});
}

export const POST: APIRoute = async ({ request, clientAddress }) => {
	let formData: FormData;
	try {
		formData = await request.formData();
	} catch {
		return jsonError('Could not read submission.', 400);
	}

	const title = String(formData.get('title') ?? '').trim();
	const description = String(formData.get('description') ?? '').trim();
	const format = String(formData.get('format') ?? '');
	const rightsConfirmed = formData.get('rightsConfirmed') === 'true';
	const durationRaw = formData.get('durationSeconds');
	const file = formData.get('file');

	let tags: string[] = [];
	try {
		const parsed = JSON.parse(String(formData.get('tags') ?? '[]'));
		if (Array.isArray(parsed)) tags = parsed.filter((tag) => typeof tag === 'string');
	} catch {
		// leave tags empty
	}

	if (!rightsConfirmed) {
		return jsonError('You must confirm the rights checkbox to submit.', 400);
	}
	if (!title || !description) {
		return jsonError('Title and description are required.', 400);
	}
	if (format !== 'wav' && format !== 'mp3') {
		return jsonError('Only .wav or .mp3 files are accepted.', 400);
	}
	if (!(file instanceof File)) {
		return jsonError('An audio file is required.', 400);
	}
	if (file.size > MAX_FILE_BYTES) {
		return jsonError(`File is too large (max ${Math.round(MAX_FILE_BYTES / (1024 * 1024))}MB).`, 400);
	}

	const durationSeconds = durationRaw ? Number(durationRaw) : null;

	let clientIp = 'unknown';
	try {
		clientIp = clientAddress ?? 'unknown';
	} catch {
		clientIp = request.headers.get('x-nf-client-connection-ip') ?? 'unknown';
	}

	const audio = await file.arrayBuffer();

	const submission = await createSubmission({
		title,
		description,
		tags,
		format,
		fileSizeBytes: file.size,
		durationSeconds: Number.isFinite(durationSeconds) ? durationSeconds : null,
		submitterIp: clientIp,
		audio,
		contentType: file.type || (format === 'mp3' ? 'audio/mpeg' : 'audio/wav'),
	});

	return new Response(JSON.stringify({ id: submission.id }), {
		status: 201,
		headers: { 'Content-Type': 'application/json' },
	});
};
