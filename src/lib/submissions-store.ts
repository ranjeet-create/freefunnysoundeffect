/**
 * Persistence for public "submit to library" uploads. Netlify Functions have an
 * ephemeral, per-invocation filesystem — nothing written to local disk survives
 * between requests — so submission metadata and audio live in Netlify Blobs
 * instead, which is Netlify's built-in persistent store and needs no extra
 * service or account.
 *
 * Status lives as a field inside each metadata record rather than being encoded
 * in the blob key, so approving/rejecting is a plain overwrite instead of a
 * move between key prefixes.
 */
import { getStore } from '@netlify/blobs';

export type SubmissionStatus = 'pending' | 'approved' | 'rejected';

export interface PendingSubmission {
	id: string;
	title: string;
	description: string;
	tags: string[];
	format: 'wav' | 'mp3';
	fileSizeBytes: number;
	durationSeconds: number | null;
	rightsConfirmed: true;
	submittedAt: string;
	submitterIp: string;
	status: SubmissionStatus;
	category?: string;
	approvedAt?: string;
}

const METADATA_STORE = 'submissions';
const AUDIO_STORE = 'submission-audio';

function metadataStore() {
	return getStore(METADATA_STORE);
}

function audioStore() {
	return getStore(AUDIO_STORE);
}

function metaKey(id: string): string {
	return `${id}.json`;
}

export interface NewSubmissionInput {
	title: string;
	description: string;
	tags: string[];
	format: 'wav' | 'mp3';
	fileSizeBytes: number;
	durationSeconds: number | null;
	submitterIp: string;
	audio: ArrayBuffer;
	contentType: string;
}

export async function createSubmission(input: NewSubmissionInput): Promise<PendingSubmission> {
	const submission: PendingSubmission = {
		id: crypto.randomUUID(),
		title: input.title,
		description: input.description,
		tags: input.tags,
		format: input.format,
		fileSizeBytes: input.fileSizeBytes,
		durationSeconds: input.durationSeconds,
		rightsConfirmed: true,
		submittedAt: new Date().toISOString(),
		submitterIp: input.submitterIp,
		status: 'pending',
	};
	await audioStore().set(submission.id, input.audio, { metadata: { contentType: input.contentType } });
	await metadataStore().setJSON(metaKey(submission.id), submission);
	return submission;
}

export async function listSubmissions(status?: SubmissionStatus): Promise<PendingSubmission[]> {
	const store = metadataStore();
	const { blobs } = await store.list();
	const all = await Promise.all(
		blobs.map((blob) => store.get(blob.key, { type: 'json' }) as Promise<PendingSubmission | null>),
	);
	const found = all.filter((submission): submission is PendingSubmission => submission != null);
	found.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
	return status ? found.filter((submission) => submission.status === status) : found;
}

export async function getSubmission(id: string): Promise<PendingSubmission | null> {
	return metadataStore().get(metaKey(id), { type: 'json' });
}

export async function approveSubmission(id: string, category: string): Promise<PendingSubmission> {
	const submission = await getSubmission(id);
	if (!submission) throw new Error(`Submission ${id} not found`);
	const updated: PendingSubmission = {
		...submission,
		status: 'approved',
		category,
		approvedAt: new Date().toISOString(),
	};
	await metadataStore().setJSON(metaKey(id), updated);
	return updated;
}

export async function rejectSubmission(id: string): Promise<void> {
	const submission = await getSubmission(id);
	if (!submission) throw new Error(`Submission ${id} not found`);
	await metadataStore().setJSON(metaKey(id), { ...submission, status: 'rejected' });
	// Rejected audio carries no ongoing purpose and its rights were never
	// cleared for retention — the metadata record (with its timestamp) is kept
	// for dispute purposes, but the file itself is dropped.
	await audioStore().delete(id);
}

export async function getSubmissionAudio(id: string): Promise<{ data: ArrayBuffer; contentType: string } | null> {
	const result = await audioStore().getWithMetadata(id, { type: 'arrayBuffer' });
	if (!result) return null;
	return { data: result.data, contentType: (result.metadata?.contentType as string) ?? 'application/octet-stream' };
}

export async function deleteSubmissionAudio(id: string): Promise<void> {
	await audioStore().delete(id);
}

/** Drops a submission's metadata record entirely — used once it's been committed into sounds.json for good. */
export async function deleteSubmissionRecord(id: string): Promise<void> {
	await metadataStore().delete(metaKey(id));
}
