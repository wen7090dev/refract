import type { DialogOptions } from '../plugins/types.ts';
import { element, ensureStyle } from './dom.ts';

let counter = 0;

/** A dialog above everything else, Refract's settings included. Escape, Close or a click outside closes it. */
export function openDialog(options: DialogOptions): () => void {
	ensureStyle();
	const titleId = `refract-dialog-title-${++counter}`;
	const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
	const closeButton = element('button', { type: 'button', className: 'refract-close' }, 'Close');

	const actions = element('div', { className: 'refract-actions' });
	for (const action of options.actions ?? []) {
		const button = element('button', { type: 'button', className: action.primary ? 'refract-reload' : 'refract-secondary' }, action.label);
		button.addEventListener('click', () => action.run(close));
		actions.append(button);
	}

	const dialog = element(
		'div',
		{ className: 'refract-dialog' },
		element(
			'header',
			{ className: 'refract-header' },
			element('div', {}, element('h2', { id: titleId }, options.title), options.subtitle ? element('p', { className: 'refract-muted' }, options.subtitle) : ''),
			closeButton,
		),
		element('div', { className: 'refract-dialog-body' }, options.body),
		actions,
	);
	dialog.setAttribute('role', 'dialog');
	dialog.setAttribute('aria-modal', 'true');
	dialog.setAttribute('aria-labelledby', titleId);
	const backdrop = element('div', { className: 'refract-backdrop refract-top-backdrop' }, dialog);

	let open = true;
	function close(): void {
		if (!open) return;
		open = false;
		window.removeEventListener('keydown', onKey, true);
		backdrop.remove();
		previousFocus?.focus();
		options.onClose?.();
	}
	function onKey(event: KeyboardEvent): void {
		if (event.key !== 'Escape') return;
		event.stopPropagation();
		close();
	}

	closeButton.addEventListener('click', close);
	backdrop.addEventListener('click', (event) => {
		if (event.target === backdrop) close();
	});
	// On window so it runs before the settings dialog's listener on document and only this dialog closes.
	window.addEventListener('keydown', onKey, true);
	document.body.append(backdrop);
	closeButton.focus();
	return close;
}
