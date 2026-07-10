function showInlineError(el: HTMLElement | null | undefined, message: string) {
	if (!el) return;
	el.textContent = message;
	el.hidden = false;
}

document.addEventListener('click', async (event) => {
	const target = event.target as HTMLElement;

	const approveBtn = target.closest<HTMLButtonElement>('[data-action="approve"]');
	if (approveBtn) {
		const card = approveBtn.closest<HTMLElement>('[data-submission-card]');
		const id = card?.dataset.submissionId;
		const select = card?.querySelector<HTMLSelectElement>('[data-category-select]');
		const errorEl = card?.querySelector<HTMLElement>('[data-submission-error]');
		if (!id || !select) return;

		errorEl?.setAttribute('hidden', '');
		approveBtn.disabled = true;
		try {
			const res = await fetch(`/api/admin/submissions/${id}/approve`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ category: select.value }),
			});
			if (!res.ok) {
				const data = await res.json().catch(() => null);
				throw new Error(data?.error ?? 'Approve failed.');
			}
			window.location.reload();
		} catch (err) {
			approveBtn.disabled = false;
			showInlineError(errorEl, err instanceof Error ? err.message : 'Approve failed.');
		}
		return;
	}

	const rejectBtn = target.closest<HTMLButtonElement>('[data-action="reject"]');
	if (rejectBtn) {
		const card = rejectBtn.closest<HTMLElement>('[data-submission-card]');
		const id = card?.dataset.submissionId;
		const errorEl = card?.querySelector<HTMLElement>('[data-submission-error]');
		if (!id) return;
		if (!window.confirm('Reject this submission? This cannot be undone.')) return;

		errorEl?.setAttribute('hidden', '');
		rejectBtn.disabled = true;
		try {
			const res = await fetch(`/api/admin/submissions/${id}/reject`, { method: 'POST' });
			if (!res.ok) {
				const data = await res.json().catch(() => null);
				throw new Error(data?.error ?? 'Reject failed.');
			}
			window.location.reload();
		} catch (err) {
			rejectBtn.disabled = false;
			showInlineError(errorEl, err instanceof Error ? err.message : 'Reject failed.');
		}
		return;
	}

	const publishBtn = target.closest<HTMLButtonElement>('[data-action="publish"]');
	if (publishBtn) {
		const resultEl = document.querySelector<HTMLElement>('[data-publish-result]');
		resultEl?.setAttribute('hidden', '');
		publishBtn.disabled = true;
		try {
			const res = await fetch('/api/admin/publish', { method: 'POST' });
			const data = await res.json().catch(() => null);
			if (!res.ok) throw new Error(data?.error ?? 'Publish failed.');

			if (resultEl) {
				resultEl.textContent = `Published ${data.published} sound${data.published === 1 ? '' : 's'}. Netlify is now deploying.`;
				resultEl.classList.remove('text-error');
				resultEl.classList.add('text-success');
				resultEl.hidden = false;
			}
			setTimeout(() => window.location.reload(), 1500);
		} catch (err) {
			publishBtn.disabled = false;
			if (resultEl) {
				resultEl.classList.remove('text-success');
				resultEl.classList.add('text-error');
			}
			showInlineError(resultEl, err instanceof Error ? err.message : 'Publish failed.');
		}
	}
});
