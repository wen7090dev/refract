import type { Updater } from '../updates/updater.ts';
import type { ReleaseInfo } from '../updates/version.ts';
import { element, ensureStyle } from './dom.ts';
import { renderMarkdown } from './markdown.ts';

/** Shows a release's notes inside Fluxer, with the same install button as the banner. */
export function openReleaseNotes(release: ReleaseInfo, updater: Updater): void {
	if (document.querySelector('.refract-notes-backdrop')) return;
	ensureStyle();

	const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
	const title = `Refract ${release.version}${release.prerelease ? ' (beta)' : ''}`;
	const date = release.publishedAt ? new Date(release.publishedAt) : null;
	const closeButton = element('button', { type: 'button', className: 'refract-close' }, 'Close');

	const body = element('div', { className: 'refract-notes' });
	body.append(release.notes.trim() ? renderMarkdown(release.notes) : element('p', { className: 'refract-muted' }, 'This release has no notes.'));

	const actions = element('div', { className: 'refract-actions' });
	const isAvailable = updater.state.available?.version === release.version;
	if (isAvailable && updater.canInstall) {
		const install = element('button', { type: 'button', className: 'refract-reload' }, 'Update now');
		install.addEventListener('click', () => {
			close();
			void updater.install();
		});
		actions.append(install);
	}
	if (release.url) {
		actions.append(element('a', { className: 'refract-secondary refract-link-button', href: release.url, target: '_blank', rel: 'noreferrer noopener' }, isAvailable && !updater.canInstall ? 'Download' : 'View on GitHub'));
	}

	const dialog = element(
		'div',
		{ className: 'refract-dialog' },
		element(
			'header',
			{ className: 'refract-header' },
			element('div', {}, element('h2', { id: 'refract-notes-title' }, title), date && !Number.isNaN(date.getTime()) ? element('p', { className: 'refract-muted' }, date.toLocaleDateString()) : ''),
			closeButton,
		),
		body,
		actions,
	);
	dialog.setAttribute('role', 'dialog');
	dialog.setAttribute('aria-modal', 'true');
	dialog.setAttribute('aria-labelledby', 'refract-notes-title');
	const backdrop = element('div', { className: 'refract-backdrop refract-notes-backdrop' }, dialog);

	function close(): void {
		window.removeEventListener('keydown', onKey, true);
		backdrop.remove();
		previousFocus?.focus();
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
}
