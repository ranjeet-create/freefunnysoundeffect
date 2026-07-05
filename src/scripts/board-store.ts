/**
 * Pure localStorage-backed "My Board" data layer. No DOM manipulation here —
 * see board-page.ts for rendering and hotkeys.ts for keyboard wiring.
 */

export interface BoardState {
	order: string[];
	hotkeys: Record<string, string>; // key -> soundId
}

const STORAGE_KEY = 'ffse:board:v1';

function readRaw(): BoardState {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (!raw) return { order: [], hotkeys: {} };
		const parsed = JSON.parse(raw);
		return {
			order: Array.isArray(parsed.order) ? parsed.order : [],
			hotkeys: parsed.hotkeys && typeof parsed.hotkeys === 'object' ? parsed.hotkeys : {},
		};
	} catch {
		return { order: [], hotkeys: {} };
	}
}

function writeRaw(state: BoardState) {
	localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
	window.dispatchEvent(new CustomEvent('boardchange', { detail: state }));
}

export function getBoard(): BoardState {
	return readRaw();
}

export function addToBoard(soundId: string) {
	const state = readRaw();
	if (!state.order.includes(soundId)) {
		state.order.push(soundId);
		writeRaw(state);
	}
}

export function addManyToBoard(soundIds: string[]) {
	const state = readRaw();
	let changed = false;
	for (const id of soundIds) {
		if (!state.order.includes(id)) {
			state.order.push(id);
			changed = true;
		}
	}
	if (changed) writeRaw(state);
}

export function removeFromBoard(soundId: string) {
	const state = readRaw();
	state.order = state.order.filter((id) => id !== soundId);
	for (const key of Object.keys(state.hotkeys)) {
		if (state.hotkeys[key] === soundId) delete state.hotkeys[key];
	}
	writeRaw(state);
}

export function assignHotkey(key: string, soundId: string) {
	const state = readRaw();
	for (const existingKey of Object.keys(state.hotkeys)) {
		if (state.hotkeys[existingKey] === soundId) delete state.hotkeys[existingKey];
	}
	state.hotkeys[key] = soundId;
	writeRaw(state);
}

export function clearBoard() {
	writeRaw({ order: [], hotkeys: {} });
}

export function getSharedIdsFromUrl(): string[] {
	const params = new URLSearchParams(window.location.search);
	const shared = params.get('s');
	if (!shared) return [];
	return shared
		.split(',')
		.map((id) => id.trim())
		.filter(Boolean);
}

export function getShareUrl(ids: string[]): string {
	const url = new URL('/board/', window.location.origin);
	if (ids.length > 0) url.searchParams.set('s', ids.join(','));
	return url.toString();
}

// Global "Add to My Board" click handling — available on every SoundCard, on every page.
document.addEventListener('click', (event) => {
	const btn = (event.target as HTMLElement).closest<HTMLElement>('[data-action="add-to-board"]');
	if (!btn) return;
	const card = btn.closest<HTMLElement>('[data-sound-id]');
	if (!card?.dataset.soundId) return;

	addToBoard(card.dataset.soundId);
	btn.setAttribute('data-added', 'true');
	setTimeout(() => btn.removeAttribute('data-added'), 1200);
});
