/**
 * DOM controller for /board/. The full catalog is rendered server-side and
 * hidden; this script decides which items to reveal (personal board order,
 * or a shared `?s=` set) and wires the page's board-specific actions.
 */
import { addManyToBoard, getBoard, getShareUrl, getSharedIdsFromUrl, removeFromBoard } from './board-store';

const grid = document.querySelector<HTMLElement>('[data-board-grid]');
const emptyState = document.querySelector<HTMLElement>('[data-board-empty]');
const sharedBanner = document.querySelector<HTMLElement>('[data-shared-board-banner]');
const shareBox = document.querySelector<HTMLElement>('[data-share-link-box]');
const shareInput = document.querySelector<HTMLInputElement>('[data-share-link-input]');

function isSharedMode(): boolean {
	return getSharedIdsFromUrl().length > 0;
}

function getKnownIds(): Set<string> {
	if (!grid) return new Set();
	return new Set(
		Array.from(grid.querySelectorAll<HTMLElement>('[data-board-item]')).map((item) => item.dataset.soundId!),
	);
}

function render() {
	const shared = isSharedMode();
	const ids = shared ? getSharedIdsFromUrl() : getBoard().order;
	const hotkeyBySound = new Map(Object.entries(getBoard().hotkeys).map(([key, soundId]) => [soundId, key]));

	sharedBanner?.toggleAttribute('hidden', !shared);
	emptyState?.toggleAttribute('hidden', shared || ids.length > 0);

	if (!grid) return;
	const items = Array.from(grid.querySelectorAll<HTMLElement>('[data-board-item]'));
	const itemById = new Map(items.map((item) => [item.dataset.soundId!, item]));

	for (const item of items) {
		item.hidden = true;
		const footer = item.querySelector<HTMLElement>('[data-board-item-footer]');
		if (footer) footer.style.display = shared ? 'none' : '';
	}

	for (const id of ids) {
		const item = itemById.get(id);
		if (!item) continue;
		item.hidden = false;
		grid.appendChild(item);
		const label = item.querySelector('[data-hotkey-label]');
		if (label && !shared) {
			const key = hotkeyBySound.get(id);
			label.textContent = key ? `Key: ${key.toUpperCase()}` : 'Assign hotkey';
		}
	}
}

render();
window.addEventListener('boardchange', render);

document.addEventListener('click', (event) => {
	const target = event.target as HTMLElement;

	const removeBtn = target.closest<HTMLElement>('[data-action="remove-from-board"]');
	if (removeBtn) {
		const item = removeBtn.closest<HTMLElement>('[data-board-item]');
		if (item?.dataset.soundId) removeFromBoard(item.dataset.soundId);
		return;
	}

	if (target.closest('[data-action="add-all-to-board"]')) {
		const knownIds = getKnownIds();
		addManyToBoard(getSharedIdsFromUrl().filter((id) => knownIds.has(id)));
		window.location.href = '/board/';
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
