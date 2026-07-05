/**
 * Keyboard hotkeys for the "My Board" page only — import this script exclusively
 * from board.astro, never from the global Layout.
 */
import { assignHotkey, getBoard } from './board-store';
import { playSound } from './audio-manager';

let awaitingAssignmentForSoundId: string | null = null;
let awaitingAssignmentButton: HTMLElement | null = null;

function isTypingTarget(target: EventTarget | null): boolean {
	if (!(target instanceof HTMLElement)) return false;
	const tag = target.tagName.toLowerCase();
	return tag === 'input' || tag === 'textarea' || target.isContentEditable;
}

function labelForSound(soundId: string): string {
	const key = Object.entries(getBoard().hotkeys).find(([, id]) => id === soundId)?.[0];
	return key ? `Key: ${key.toUpperCase()}` : 'Assign hotkey';
}

document.addEventListener('click', (event) => {
	const btn = (event.target as HTMLElement).closest<HTMLElement>('[data-action="assign-hotkey"]');
	if (!btn) return;
	const card = btn.closest<HTMLElement>('[data-sound-id]');
	if (!card?.dataset.soundId) return;

	awaitingAssignmentForSoundId = card.dataset.soundId;
	awaitingAssignmentButton = btn;
	const label = btn.querySelector('[data-hotkey-label]');
	if (label) label.textContent = 'Press a key…';
});

window.addEventListener('keydown', (event) => {
	if (isTypingTarget(event.target)) return;

	if (awaitingAssignmentForSoundId) {
		const soundId = awaitingAssignmentForSoundId;
		const button = awaitingAssignmentButton;

		if (event.key === 'Escape') {
			awaitingAssignmentForSoundId = null;
			awaitingAssignmentButton = null;
			const label = button?.querySelector('[data-hotkey-label]');
			if (label) label.textContent = labelForSound(soundId);
			event.preventDefault();
			return;
		}

		if (event.ctrlKey || event.metaKey || event.altKey) return;

		const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
		assignHotkey(key, soundId);
		awaitingAssignmentForSoundId = null;
		awaitingAssignmentButton = null;
		event.preventDefault();
		return;
	}

	const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
	const board = getBoard();
	const soundId = board.hotkeys[key];
	if (!soundId) return;

	const card = document.querySelector<HTMLElement>(`[data-sound-id="${soundId}"][data-audio-src]`);
	if (card?.dataset.audioSrc) playSound(soundId, card.dataset.audioSrc);
});
