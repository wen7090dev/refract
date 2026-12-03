import type { Updater } from '../updates/updater.ts';
import type { UpdateChannel } from '../updates/version.ts';
import { element, ensureStyle } from './dom.ts';

function statusText(updater: Updater): string {
	const { state } = updater;
	switch (state.status) {
		case 'idle':
			return updater.supported ? 'Not checked yet.' : 'Update checks are not available in this build.';
		case 'checking':
			return 'Checking for updates…';
		case 'up-to-date':
			return `You are up to date (${updater.prefs.channel} channel).`;
		case 'available':
			return `Refract ${state.available?.version}${state.available?.prerelease ? ' (beta)' : ''} is available.`;
		case 'installing':
			return `Installing Refract ${state.available?.version}…`;
		case 'installed':
			return `Refract ${state.available?.version} is installed. Reload Fluxer to start using it.`;
		case 'error':
			return `Update check failed: ${state.error}`;
	}
}

export function mountUpdates(container: HTMLElement, updater: Updater): () => void {
	ensureStyle();
	const channel = element(
		'select',
		{ id: 'refract-update-channel' },
		element('option', { value: 'stable' }, 'Stable'),
		element('option', { value: 'beta' }, 'Beta (early versions, may break)'),
	);
	channel.addEventListener('change', () => updater.setPrefs({ channel: channel.value as UpdateChannel }));

	const auto = element('input', { type: 'checkbox', id: 'refract-update-auto', className: 'refract-switch' });
	auto.setAttribute('role', 'switch');
	auto.addEventListener('change', () => updater.setPrefs({ autoCheck: auto.checked }));

	const status = element('p', { className: 'refract-muted' });
	status.setAttribute('role', 'status');
	const checkButton = element('button', { type: 'button', className: 'refract-secondary' }, 'Check now');
	checkButton.addEventListener('click', () => void updater.check());
	const installButton = element('button', { type: 'button', className: 'refract-reload' }, 'Update now');
	installButton.addEventListener('click', () => void updater.install());
	const reloadButton = element('button', { type: 'button', className: 'refract-reload' }, 'Reload Fluxer');
	reloadButton.addEventListener('click', () => location.reload());
	const notes = element('a', { target: '_blank', rel: 'noreferrer noopener' }, 'Release notes');

	const section = element(
		'section',
		{ className: 'refract-updates', ariaLabel: 'Updates' },
		element('h3', {}, `Refract ${updater.version}`),
		element(
			'div',
			{ className: 'refract-updates-row' },
			element('label', { htmlFor: channel.id }, 'Update channel'),
			channel,
			element('label', { htmlFor: auto.id }, 'Check automatically'),
			auto,
		),
		status,
		element('div', { className: 'refract-updates-row' }, checkButton, installButton, reloadButton, notes),
	);
	container.append(section);

	const render = (): void => {
		const { state, prefs } = updater;
		channel.value = prefs.channel;
		auto.checked = prefs.autoCheck;
		status.textContent = statusText(updater);
		checkButton.disabled = state.status === 'checking' || state.status === 'installing' || !updater.supported;
		installButton.hidden = !(state.status === 'available' && updater.canInstall);
		reloadButton.hidden = state.status !== 'installed';
		const release = state.available;
		notes.hidden = !release;
		if (release) {
			notes.href = release.url || updater.downloadUrl;
			notes.textContent = updater.canInstall ? 'Release notes' : 'Download';
		}
	};
	const unsubscribe = updater.subscribe(render);
	render();
	return () => {
		unsubscribe();
		section.remove();
	};
}

// One small notice per new version, until the user dismisses it.
export function watchForUpdates(updater: Updater, openSettings: () => void): void {
	let toast: HTMLElement | null = null;
	updater.subscribe(() => {
		const release = updater.state.available;
		if (updater.state.status !== 'available' || !release || updater.prefs.dismissed === release.version || toast) return;
		ensureStyle();
		const open = element('button', { type: 'button', className: 'refract-reload' }, updater.canInstall ? 'Update' : 'Details');
		const later = element('button', { type: 'button', className: 'refract-secondary' }, 'Later');
		toast = element(
			'div',
			{ className: 'refract-toast' },
			element('p', {}, `Refract ${release.version}${release.prerelease ? ' (beta)' : ''} is available.`),
			element('div', { className: 'refract-updates-row' }, open, later),
		);
		toast.setAttribute('role', 'status');
		const close = (): void => {
			toast?.remove();
			toast = null;
		};
		open.addEventListener('click', () => {
			close();
			openSettings();
		});
		later.addEventListener('click', () => {
			updater.setPrefs({ dismissed: release.version });
			close();
		});
		document.body.append(toast);
	});
}
