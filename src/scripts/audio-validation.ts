/**
 * Shared client-side audio file helpers used by both the personal board
 * upload (custom-sounds.ts, any audio type) and the public submission form
 * (submit-page.ts, restricted to wav/mp3).
 */

export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export function readDuration(file: File): Promise<number | null> {
	return new Promise((resolve) => {
		const audio = new Audio();
		const url = URL.createObjectURL(file);
		const finish = (duration: number | null) => {
			URL.revokeObjectURL(url);
			resolve(duration);
		};
		audio.addEventListener('loadedmetadata', () => {
			finish(Number.isFinite(audio.duration) ? audio.duration : null);
		});
		audio.addEventListener('error', () => finish(null));
		audio.src = url;
	});
}

// Some browsers/OSes report an empty File.type for perfectly valid audio
// (e.g. .flac on Windows Chrome) — fall back to extension sniffing only when
// the browser gave us nothing to go on. A *wrong* declared type is still
// rejected.
export const AUDIO_EXTENSIONS = new Set([
	'wav',
	'mp3',
	'ogg',
	'oga',
	'm4a',
	'aac',
	'flac',
	'opus',
	'weba',
	'webm',
	'aiff',
	'aif',
]);

export function isAudioFile(file: File): boolean {
	if (file.type) return file.type.startsWith('audio/');
	const ext = file.name.split('.').pop()?.toLowerCase();
	return !!ext && AUDIO_EXTENSIONS.has(ext);
}

const SUBMITTABLE_EXTENSIONS = new Set(['wav', 'mp3']);
const SUBMITTABLE_MIME_TYPES = new Set(['audio/wav', 'audio/x-wav', 'audio/wave', 'audio/mpeg']);

/** Public library submissions are restricted to wav/mp3 — the only formats the sounds schema allows. */
export function isSubmittableAudioFile(file: File): boolean {
	if (file.type) return SUBMITTABLE_MIME_TYPES.has(file.type);
	const ext = file.name.split('.').pop()?.toLowerCase();
	return !!ext && SUBMITTABLE_EXTENSIONS.has(ext);
}

export function submittableFormat(file: File): 'wav' | 'mp3' | null {
	if (file.type === 'audio/mpeg') return 'mp3';
	if (file.type === 'audio/wav' || file.type === 'audio/x-wav' || file.type === 'audio/wave') return 'wav';
	const ext = file.name.split('.').pop()?.toLowerCase();
	if (ext === 'mp3') return 'mp3';
	if (ext === 'wav') return 'wav';
	return null;
}
