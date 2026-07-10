/**
 * Client-only storage for user-uploaded audio clips. This is a static site with
 * no backend, so uploads never leave the browser — clips live in IndexedDB
 * (localStorage can't hold binary blobs) and are only ever visible on the
 * device that uploaded them, including when a board is shared.
 */

import { isAudioFile, MAX_FILE_BYTES, readDuration } from './audio-validation';

export interface CustomSound {
	id: string;
	title: string;
	type: string;
	size: number;
	durationSeconds: number | null;
	addedAt: number;
	blob: Blob;
}

const DB_NAME = 'ffse-custom-sounds';
const STORE_NAME = 'clips';
const DB_VERSION = 1;
const ID_PREFIX = 'custom:';

export { isAudioFile, MAX_FILE_BYTES };

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
	if (!dbPromise) {
		dbPromise = new Promise((resolve, reject) => {
			const req = indexedDB.open(DB_NAME, DB_VERSION);
			req.onupgradeneeded = () => {
				req.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
			};
			req.onsuccess = () => resolve(req.result);
			req.onerror = () => reject(req.error);
		});
	}
	return dbPromise;
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
	const db = await openDb();
	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORE_NAME, mode);
		const req = run(tx.objectStore(STORE_NAME));
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
}

export function isCustomSoundId(id: string): boolean {
	return id.startsWith(ID_PREFIX);
}

export async function saveCustomSound(file: File): Promise<CustomSound> {
	const durationSeconds = await readDuration(file);
	const sound: CustomSound = {
		id: `${ID_PREFIX}${crypto.randomUUID()}`,
		title: file.name.replace(/\.[^./]+$/, '') || 'Uploaded sound',
		type: file.type || 'audio/mpeg',
		size: file.size,
		durationSeconds,
		addedAt: Date.now(),
		blob: file,
	};
	await withStore('readwrite', (store) => store.put(sound));
	if (metaCache) metaCache.push(toMeta(sound));
	return sound;
}

export type CustomSoundMeta = Omit<CustomSound, 'blob'>;

function toMeta({ blob: _blob, ...meta }: CustomSound): CustomSoundMeta {
	return meta;
}

let metaCache: CustomSoundMeta[] | null = null;

// Board re-renders happen on every board mutation (hotkey assign, add/remove
// a catalog sound, etc.), not just uploads — cache the metadata list so those
// unrelated renders don't re-read every stored clip (blobs included) from
// IndexedDB each time. Invalidated incrementally by save/delete below.
export async function getAllCustomSoundsMeta(): Promise<CustomSoundMeta[]> {
	if (!metaCache) {
		const all = await withStore<CustomSound[]>('readonly', (store) => store.getAll());
		metaCache = all.map(toMeta);
	}
	return metaCache;
}

export async function deleteCustomSound(id: string): Promise<void> {
	await withStore('readwrite', (store) => store.delete(id));
	if (metaCache) metaCache = metaCache.filter((sound) => sound.id !== id);
	const url = objectUrlCache.get(id);
	if (url) {
		URL.revokeObjectURL(url);
		objectUrlCache.delete(id);
	}
}

const objectUrlCache = new Map<string, string>();

export async function getCustomSoundUrl(id: string): Promise<string | null> {
	const cached = objectUrlCache.get(id);
	if (cached) return cached;
	const sound = await withStore<CustomSound | undefined>('readonly', (store) => store.get(id));
	if (!sound) return null;
	const url = URL.createObjectURL(sound.blob);
	objectUrlCache.set(id, url);
	return url;
}
