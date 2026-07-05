/**
 * The full catalog is already rendered server-side on /search/; this just
 * toggles visibility against the data-* attributes SoundCard already carries.
 * No client-side markup generation, so there's no template to keep in sync.
 */

const searchInput = document.querySelector<HTMLInputElement>('[data-search-input]');
const grid = document.querySelector<HTMLElement>('[data-search-grid]');
const chipRow = document.querySelector<HTMLElement>('[data-category-chip-row]');
const noResults = document.querySelector<HTMLElement>('[data-search-empty]');

function getActiveCategory(): string {
	const active = chipRow?.querySelector<HTMLElement>('[data-category-chip][aria-current="true"]');
	return active?.dataset.categoryChip ?? '';
}

function applyFilter() {
	if (!grid) return;
	const query = (searchInput?.value ?? '').trim().toLowerCase();
	const activeCategory = getActiveCategory();
	let visibleCount = 0;

	grid.querySelectorAll<HTMLElement>('[data-sound-id]').forEach((card) => {
		const title = (card.dataset.title ?? '').toLowerCase();
		const tags = (card.dataset.tags ?? '').toLowerCase();
		const category = card.dataset.category ?? '';

		const matchesQuery = !query || title.includes(query) || tags.includes(query);
		const matchesCategory = !activeCategory || category === activeCategory;
		const visible = matchesQuery && matchesCategory;

		card.hidden = !visible;
		if (visible) visibleCount++;
	});

	noResults?.toggleAttribute('hidden', visibleCount > 0);
}

searchInput?.addEventListener('input', applyFilter);

chipRow?.addEventListener('click', (event) => {
	const btn = (event.target as HTMLElement).closest<HTMLElement>('[data-category-chip]');
	if (!btn) return;
	chipRow.querySelectorAll('[data-category-chip]').forEach((el) => el.setAttribute('aria-current', 'false'));
	btn.setAttribute('aria-current', 'true');
	applyFilter();
});

applyFilter();
