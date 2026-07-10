/**
 * "Publish now" — the one deliberate, admin-triggered action that turns
 * approved-but-unpublished submissions into real sounds.json entries. This
 * runs from a Netlify Function, which can't write to the git repo or the
 * static build output directly, so it commits via the GitHub Git Data API
 * instead: one commit containing the updated sounds.json plus every new
 * audio file. Pushing that commit to the deploy branch is what actually
 * triggers Netlify's normal git-linked build — this function only ever runs
 * when the admin clicks the button, never automatically on approval.
 */
import { deleteSubmissionAudio, deleteSubmissionRecord, getSubmissionAudio, listSubmissions } from './submissions-store';

const GITHUB_API = 'https://api.github.com';

interface SoundEntry {
	id: string;
	title: string;
	description: string;
	category: string;
	tags: string[];
	durationSeconds: number;
	format: 'wav' | 'mp3';
	fileSizeBytes: number;
	audioUrl: string;
	license: string;
	dateAdded: string;
	featured: boolean;
	isPlaceholder: boolean;
}

function slugify(input: string): string {
	const slug = input
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/(^-+|-+$)/g, '')
		.slice(0, 60);
	return slug || 'sound';
}

function githubHeaders(token: string): Record<string, string> {
	return {
		Authorization: `Bearer ${token}`,
		Accept: 'application/vnd.github+json',
		'X-GitHub-Api-Version': '2022-11-28',
		'Content-Type': 'application/json',
	};
}

async function githubJson<T>(url: string, token: string, init?: RequestInit): Promise<T> {
	const res = await fetch(url, { ...init, headers: { ...githubHeaders(token), ...(init?.headers ?? {}) } });
	if (!res.ok) {
		const body = await res.text().catch(() => '');
		throw new Error(`GitHub API error ${res.status} for ${url}: ${body.slice(0, 300)}`);
	}
	return res.json() as Promise<T>;
}

export async function publishApproved(): Promise<{ published: number }> {
	const token = import.meta.env.GITHUB_TOKEN;
	const repo = import.meta.env.GITHUB_REPO;
	const branch = import.meta.env.GITHUB_BRANCH;
	if (!token || !repo || !branch) {
		throw new Error('Publishing is not configured (missing GITHUB_TOKEN/GITHUB_REPO/GITHUB_BRANCH).');
	}

	const approved = await listSubmissions('approved');
	if (approved.length === 0) return { published: 0 };

	const base = `${GITHUB_API}/repos/${repo}`;

	const ref = await githubJson<{ object: { sha: string } }>(`${base}/git/ref/heads/${branch}`, token);
	const headCommitSha = ref.object.sha;
	const headCommit = await githubJson<{ tree: { sha: string } }>(`${base}/git/commits/${headCommitSha}`, token);
	const baseTreeSha = headCommit.tree.sha;

	const soundsFile = await githubJson<{ content: string }>(
		`${base}/contents/src/content/sounds.json?ref=${branch}`,
		token,
	);
	const currentSounds: SoundEntry[] = JSON.parse(Buffer.from(soundsFile.content, 'base64').toString('utf-8'));

	const today = new Date().toISOString().slice(0, 10);
	const newEntries: SoundEntry[] = [];
	const treeEntries: Array<{ path: string; mode: '100644'; type: 'blob'; sha: string }> = [];
	const publishedIds: string[] = [];

	for (const submission of approved) {
		if (!submission.category) continue;
		const audio = await getSubmissionAudio(submission.id);
		if (!audio) continue;

		const id = `${slugify(submission.title)}-${submission.id.slice(0, 8)}`;
		const audioPath = `public/sounds/${id}.${submission.format}`;

		const audioBlob = await githubJson<{ sha: string }>(`${base}/git/blobs`, token, {
			method: 'POST',
			body: JSON.stringify({ content: Buffer.from(audio.data).toString('base64'), encoding: 'base64' }),
		});
		treeEntries.push({ path: audioPath, mode: '100644', type: 'blob', sha: audioBlob.sha });

		newEntries.push({
			id,
			title: submission.title,
			description: submission.description,
			category: submission.category,
			tags: submission.tags,
			durationSeconds: submission.durationSeconds ?? 0,
			format: submission.format,
			fileSizeBytes: submission.fileSizeBytes,
			audioUrl: `/sounds/${id}.${submission.format}`,
			license: 'original',
			dateAdded: today,
			featured: false,
			isPlaceholder: false,
		});
		publishedIds.push(submission.id);
	}

	if (newEntries.length === 0) return { published: 0 };

	const updatedSounds = [...currentSounds, ...newEntries];
	const soundsBlob = await githubJson<{ sha: string }>(`${base}/git/blobs`, token, {
		method: 'POST',
		body: JSON.stringify({ content: `${JSON.stringify(updatedSounds, null, '\t')}\n`, encoding: 'utf-8' }),
	});
	treeEntries.push({ path: 'src/content/sounds.json', mode: '100644', type: 'blob', sha: soundsBlob.sha });

	const newTree = await githubJson<{ sha: string }>(`${base}/git/trees`, token, {
		method: 'POST',
		body: JSON.stringify({ base_tree: baseTreeSha, tree: treeEntries }),
	});

	const newCommit = await githubJson<{ sha: string }>(`${base}/git/commits`, token, {
		method: 'POST',
		body: JSON.stringify({
			message: `Publish ${newEntries.length} submitted sound${newEntries.length === 1 ? '' : 's'}`,
			tree: newTree.sha,
			parents: [headCommitSha],
		}),
	});

	await githubJson(`${base}/git/refs/heads/${branch}`, token, {
		method: 'PATCH',
		body: JSON.stringify({ sha: newCommit.sha }),
	});

	// Only drop the queue entries once the commit has actually landed.
	for (const id of publishedIds) {
		await deleteSubmissionAudio(id);
		await deleteSubmissionRecord(id);
	}

	return { published: newEntries.length };
}
