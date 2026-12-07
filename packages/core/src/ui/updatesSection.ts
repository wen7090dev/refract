import type { Updater } from '../updates/updater.ts';
import type { UpdateChannel } from '../updates/version.ts';
import { element, ensureStyle } from './dom.ts';
import { openReleaseNotes } from './releaseNotes.ts';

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
			return `Update ${state.failedStep === 'install' ? 'install' : 'check'} failed: ${state.error}`;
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
	const notes = element('button', { type: 'button', className: 'refract-secondary' }, "What's new");
	notes.addEventListener('click', () => {
		const release = updater.state.available;
		if (release) openReleaseNotes(release, updater);
	});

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

	};
	const unsubscribe = updater.subscribe(render);
	render();
	return () => {
		unsubscribe();
		section.remove();
	};
}
