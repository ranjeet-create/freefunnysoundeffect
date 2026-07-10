import { MAX_FILE_BYTES, readDuration, submittableFormat } from './audio-validation';

const form = document.querySelector<HTMLFormElement>('[data-submit-form]');
const fileInput = document.querySelector<HTMLInputElement>('#submit-file');
const rightsCheckbox = document.querySelector<HTMLInputElement>('#submit-rights');
const submitButton = document.querySelector<HTMLButtonElement>('[data-submit-button]');
const errorEl = document.querySelector<HTMLElement>('[data-submit-error]');
const successEl = document.querySelector<HTMLElement>('[data-submit-success]');

function showError(message: string) {
	successEl?.setAttribute('hidden', '');
	if (!errorEl) return;
	errorEl.textContent = message;
	errorEl.hidden = false;
}

function showSuccess(message: string) {
	errorEl?.setAttribute('hidden', '');
	if (!successEl) return;
	successEl.textContent = message;
	successEl.hidden = false;
}

function updateSubmitEnabled() {
	if (!submitButton || !rightsCheckbox) return;
	submitButton.disabled = !rightsCheckbox.checked;
}

rightsCheckbox?.addEventListener('change', updateSubmitEnabled);
updateSubmitEnabled();

form?.addEventListener('submit', async (event) => {
	event.preventDefault();
	if (!form || !fileInput || !rightsCheckbox || !submitButton) return;

	errorEl?.setAttribute('hidden', '');
	successEl?.setAttribute('hidden', '');

	if (!rightsCheckbox.checked) {
		showError('Please confirm the rights checkbox before submitting.');
		return;
	}

	const file = fileInput.files?.[0];
	if (!file) {
		showError('Please choose an audio file.');
		return;
	}

	const format = submittableFormat(file);
	if (!format) {
		showError('Please choose a .wav or .mp3 file.');
		return;
	}
	if (file.size > MAX_FILE_BYTES) {
		showError(`That file is too large (max ${Math.round(MAX_FILE_BYTES / (1024 * 1024))}MB).`);
		return;
	}

	const titleInput = form.querySelector<HTMLInputElement>('#submit-title');
	const descriptionInput = form.querySelector<HTMLTextAreaElement>('#submit-description');
	const tagsInput = form.querySelector<HTMLInputElement>('#submit-tags');

	submitButton.disabled = true;
	submitButton.textContent = 'Submitting…';

	try {
		const durationSeconds = await readDuration(file);

		const body = new FormData();
		body.set('title', titleInput?.value.trim() ?? '');
		body.set('description', descriptionInput?.value.trim() ?? '');
		body.set(
			'tags',
			JSON.stringify(
				(tagsInput?.value ?? '')
					.split(',')
					.map((tag) => tag.trim())
					.filter(Boolean),
			),
		);
		body.set('format', format);
		body.set('durationSeconds', durationSeconds != null ? String(durationSeconds) : '');
		body.set('rightsConfirmed', 'true');
		body.set('file', file);

		const response = await fetch('/api/submit', { method: 'POST', body });
		if (!response.ok) {
			const data = await response.json().catch(() => null);
			throw new Error(data?.error ?? 'Submission failed — please try again.');
		}

		form.reset();
		updateSubmitEnabled();
		showSuccess("Thanks! Your submission is pending review — it won't appear publicly until it's approved.");
	} catch (err) {
		showError(err instanceof Error ? err.message : 'Submission failed — please try again.');
	} finally {
		submitButton.textContent = 'Submit for review';
		updateSubmitEnabled();
	}
});
