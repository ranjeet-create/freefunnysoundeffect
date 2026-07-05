/**
 * Single shared <audio> element so only one sound ever plays at a time.
 * Lazily created on first interaction, then reused by mutating `.src` —
 * more robust on iOS Safari than creating a new Audio() per click.
 */

let audioEl: HTMLAudioElement | null = null;
let playingId: string | null = null;

function getAudio(): HTMLAudioElement {
	if (!audioEl) {
		audioEl = new Audio();
		audioEl.addEventListener('ended', () => setPlaying(null));
		audioEl.addEventListener('pause', () => {
			if (audioEl && audioEl.currentTime !== 0 && !audioEl.ended) return;
		});
	}
	return audioEl;
}

function setPlaying(id: string | null) {
	playingId = id;
	window.dispatchEvent(new CustomEvent('ffse:playstate', { detail: { id } }));
}

export function playSound(id: string, src: string) {
	const audio = getAudio();

	if (playingId === id && !audio.paused) {
		audio.pause();
		setPlaying(null);
		return;
	}

	audio.src = src;
	audio.currentTime = 0;
	audio.play().catch(() => {
		/* autoplay/decoding failures are non-fatal — button simply won't animate */
	});
	setPlaying(id);
}

export function stopSound() {
	if (audioEl) audioEl.pause();
	setPlaying(null);
}

function reflectPlayState(id: string | null) {
	document.querySelectorAll<HTMLElement>('[data-sound-id]').forEach((card) => {
		const isPlaying = card.dataset.soundId === id;
		card.querySelectorAll<HTMLElement>('[data-action="play"]').forEach((btn) => {
			btn.dataset.playing = String(isPlaying);
			btn.setAttribute('aria-pressed', String(isPlaying));
		});
	});
}

window.addEventListener('ffse:playstate', ((event: Event) => {
	const { id } = (event as CustomEvent<{ id: string | null }>).detail;
	reflectPlayState(id);
}) as EventListener);

document.addEventListener('click', (event) => {
	const trigger = (event.target as HTMLElement).closest<HTMLElement>('[data-action="play"]');
	if (!trigger) return;
	const card = trigger.closest<HTMLElement>('[data-sound-id]');
	if (!card?.dataset.soundId || !card.dataset.audioSrc) return;
	playSound(card.dataset.soundId, card.dataset.audioSrc);
});
