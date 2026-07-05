document.addEventListener('click', async (event) => {
	const btn = (event.target as HTMLElement).closest<HTMLElement>('[data-action="copy-embed"]');
	if (!btn?.dataset.embedCode) return;

	try {
		await navigator.clipboard.writeText(btn.dataset.embedCode);
		const original = btn.textContent;
		btn.textContent = 'Copied!';
		setTimeout(() => {
			btn.textContent = original;
		}, 1500);
	} catch {
		/* clipboard API unavailable in this context — no-op */
	}
});
