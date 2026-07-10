/**
 * DOM controller for /board/. The full catalog is rendered server-side and
 * hidden; this script decides which items to reveal (personal board order,
 * or a shared `?s=` set) and wires the page's board-specific actions.
 *
 * User-uploaded clips (see custom-sounds.ts) never come from the server —
 * their cards are built here on the fly and cached for reuse across renders.
 */
import { addManyToBoard, addToBoard, getBoard, getShareUrl, getSharedIdsFromUrl, removeFromBoard } from './board-store';
import {
	deleteCustomSound,
	getAllCustomSoundsMeta,
	getCustomSoundUrl,
	isAudioFile,
	isCustomSoundId,
	MAX_FILE_BYTES,
	saveCustomSound,
	type CustomSoundMeta,
} from './custom-sounds';

const grid = document.querySelector<HTMLElement>('[data-board-grid]');
const emptyState = document.querySelector<HTMLElement>('[data-board-empty]');
const sharedBanner = document.querySelector<HTMLElement>('[data-shared-board-banner]');
const shareBox = document.querySelector<HTMLElement>('[data-share-link-box]');
const shareInput = document.querySelector<HTMLInputElement>('[data-share-link-input]');
const uploadInput = document.querySelector<HTMLInputElement>('[data-upload-input]');
const uploadError = document.querySelector<HTMLElement>('[data-upload-error]');

const customCardCache = new Map<string, HTMLElement>();

function isSharedMode(): boolean {
	return getSharedIdsFromUrl().length > 0;
}

function getKnownIds(): Set<string> {
	if (!grid) return new Set();
	return new Set(
		Array.from(grid.querySelectorAll<HTMLElement>('[data-board-item]')).map((item) => item.dataset.soundId!),
	);
}

function escapeHtml(input: string): string {
	return input.replace(
		/[&<>"']/g,
		(char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!,
	);
}

function formatDuration(seconds: number | null): string {
	return seconds != null ? `${seconds.toFixed(1)}s` : '—';
}

async function buildCustomCard(sound: CustomSoundMeta): Promise<HTMLElement> {
	const cached = customCardCache.get(sound.id);
	if (cached) return cached;

	const audioUrl = (await getCustomSoundUrl(sound.id)) ?? '';
	const title = escapeHtml(sound.title);

	const wrapper = document.createElement('div');
	wrapper.className = 'flex flex-col gap-2';
	wrapper.dataset.boardItem = '';
	wrapper.dataset.soundId = sound.id;
	wrapper.innerHTML = `
		<article class="sound-card bg-canvas rounded-md p-4 flex flex-col gap-3" data-sound-id="${sound.id}" data-audio-src="${audioUrl}">
			<div class="flex items-start justify-between gap-2">
				<div class="flex flex-col gap-1 min-w-0">
					<span class="text-body-md-strong text-ink truncate">${title}</span>
					<span class="badge w-fit">Your upload</span>
				</div>
				<span class="font-mono text-caption-mono text-mute shrink-0">${formatDuration(sound.durationSeconds)}</span>
			</div>
			<div class="flex items-center gap-2 mt-1">
				<button type="button" data-action="play" data-playing="false" class="play-button btn btn-sm" aria-pressed="false">
					<svg class="icon-play" width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><path d="M2 1.5v9l8-4.5-8-4.5z" /></svg>
					<svg class="icon-pause" width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><rect x="2" y="1.5" width="3" height="9" /><rect x="7" y="1.5" width="3" height="9" /></svg>
					<span class="icon-play-label">Play</span>
					<span class="icon-pause-label">Pause</span>
				</button>
				<a href="${audioUrl}" download="${title}" class="btn btn-secondary btn-sm">Download</a>
			</div>
		</article>
		<div data-board-item-footer class="flex items-center justify-between px-1">
			<button type="button" data-action="assign-hotkey" class="text-body-sm link-inline">
				<span data-hotkey-label>Assign hotkey</span>
			</button>
			<button type="button" data-action="remove-from-board" class="text-body-sm text-error">Remove</button>
		</div>
	`;

	customCardCache.set(sound.id, wrapper);
	return wrapper;
}

async function render() {
	const shared = isSharedMode();
	const ids = shared ? getSharedIdsFromUrl() : getBoard().order;
	const hotkeyBySound = new Map(Object.entries(getBoard().hotkeys).map(([key, soundId]) => [soundId, key]));

	sharedBanner?.toggleAttribute('hidden', !shared);
	emptyState?.toggleAttribute('hidden', shared || ids.length > 0);

	if (!grid) return;
	const staticItems = Array.from(grid.querySelectorAll<HTMLElement>('[data-board-item]')).filter(
		(item) => !customCardCache.has(item.dataset.soundId ?? ''),
	);
	const itemById = new Map(staticItems.map((item) => [item.dataset.soundId!, item]));

	for (const item of staticItems) {
		item.hidden = true;
		const footer = item.querySelector<HTMLElement>('[data-board-item-footer]');
		if (footer) footer.style.display = shared ? 'none' : '';
	}
	for (const item of customCardCache.values()) {
		item.hidden = true;
	}

	// Shared boards are viewed by other people's browsers, where none of the
	// uploader's clips exist — those ids simply won't resolve below.
	const customSounds = shared ? [] : await getAllCustomSoundsMeta();
	const customById = new Map(customSounds.map((sound) => [sound.id, sound]));

	for (const id of ids) {
		let item = itemById.get(id);
		if (!item) {
			const custom = customById.get(id);
			if (!custom) continue;
			item = await buildCustomCard(custom);
			const footer = item.querySelector<HTMLElement>('[data-board-item-footer]');
			if (footer) footer.style.display = shared ? 'none' : '';
		}
		item.hidden = false;
		grid.appendChild(item);
		const label = item.querySelector('[data-hotkey-label]');
		if (label && !shared) {
			const key = hotkeyBySound.get(id);
			label.textContent = key ? `Key: ${key.toUpperCase()}` : 'Assign hotkey';
		}
	}
}

function showUploadError(message: string) {
	if (!uploadError) return;
	uploadError.textContent = message;
	uploadError.hidden = false;
}

render();
window.addEventListener('boardchange', render);

uploadInput?.addEventListener('change', async () => {
	const file = uploadInput.files?.[0];
	uploadInput.value = '';
	if (!file) return;

	uploadError?.setAttribute('hidden', '');

	if (!isAudioFile(file)) {
		showUploadError('Please choose an audio file.');
		return;
	}
	if (file.size > MAX_FILE_BYTES) {
		showUploadError(`That file is too large (max ${Math.round(MAX_FILE_BYTES / (1024 * 1024))}MB).`);
		return;
	}

	try {
		const sound = await saveCustomSound(file);
		addToBoard(sound.id);
	} catch {
		showUploadError('Could not read that file — try a different one.');
	}
});

document.addEventListener('click', (event) => {
	const target = event.target as HTMLElement;

	const removeBtn = target.closest<HTMLElement>('[data-action="remove-from-board"]');
	if (removeBtn) {
		const item = removeBtn.closest<HTMLElement>('[data-board-item]');
		const id = item?.dataset.soundId;
		if (id) {
			removeFromBoard(id);
			if (isCustomSoundId(id)) {
				customCardCache.delete(id);
				deleteCustomSound(id).catch(() => {});
			}
		}
		return;
	}

	if (target.closest('[data-action="add-all-to-board"]')) {
		const knownIds = getKnownIds();
		addManyToBoard(getSharedIdsFromUrl().filter((id) => knownIds.has(id)));
		window.location.href = '/board/';
		return;
	}

	if (target.closest('[data-action="upload-sound"]')) {
		uploadInput?.click();
		return;
	}

	if (target.closest('[data-action="share-board"]') && shareBox && shareInput) {
		shareInput.value = getShareUrl(getBoard().order);
		shareBox.hidden = false;
		shareInput.select();
		return;
	}

	const copyBtn = target.closest<HTMLElement>('[data-action="copy-share-link"]');
	if (copyBtn && shareInput) {
		navigator.clipboard?.writeText(shareInput.value).catch(() => {});
		const original = copyBtn.textContent;
		copyBtn.textContent = 'Copied!';
		setTimeout(() => {
			copyBtn.textContent = original;
		}, 1500);
	}
});
