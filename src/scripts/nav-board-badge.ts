import { getBoard } from './board-store';

function updateBadge() {
	const countEl = document.querySelector('[data-board-count]');
	if (!countEl) return;
	countEl.textContent = String(getBoard().order.length);
}

updateBadge();
window.addEventListener('boardchange', updateBadge);
