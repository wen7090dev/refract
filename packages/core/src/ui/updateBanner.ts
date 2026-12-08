import type { Updater } from '../updates/updater.ts';
import { createNagbar } from './nagbar.ts';
import { openReleaseNotes } from './releaseNotes.ts';

/**
 * A banner at the top of Fluxer from the moment an update is found until it is installed and
 * Fluxer reloaded. Update installs right away; no trip to the settings.
 */
export function watchForUpdates(updater: Updater): void {
	const bar = createNagbar();
	let hiddenFor: string | null = null;

	const visibleState = (): boolean => {
		const { status, available, failedStep } = updater.state;
		if (!available || hiddenFor === `${status}:${available.version}`) return false;
		if (status === 'available') return updater.prefs.dismissed !== available.version;
		return status === 'installing' || status === 'installed' || (status === 'error' && failedStep === 'install');
	};

	const render = (): void => {
		const { status, available, error } = updater.state;
		if (!visibleState() || !available) {
			bar.hide();
			return;
		}
		const name = `Refract ${available.version}${available.prerelease ? ' (beta)' : ''}`;
		const notes = bar.button("What's new", () => openReleaseNotes(available, updater), false);
		bar.actions.replaceChildren();
		if (status === 'available') {
			bar.message.textContent = `${name} is available.`;
			const install = updater.canInstall
				? bar.button('Update', () => void updater.install())
				: bar.button('Download', () => window.open(available.url || updater.downloadUrl, '_blank', 'noopener'));
			bar.actions.append(notes, install);
		} else if (status === 'installing') {
			bar.message.textContent = `Installing ${name}…`;
			const busy = bar.button('Updating…', () => undefined);
			busy.disabled = true;
			bar.actions.append(busy);
		} else if (status === 'installed') {
			bar.message.textContent = `${name} is installed. Reload Fluxer to use it.`;
			bar.actions.append(notes, bar.button('Reload', () => location.reload()));
		} else {
			bar.message.textContent = `${name} could not be installed: ${error ?? 'unknown error'}`;
			bar.actions.append(bar.button('Try again', () => void updater.install()));
		}
		bar.dismiss.hidden = status === 'installing';
		bar.show();
	};

	bar.dismiss.addEventListener('click', () => {
		const { status, available } = updater.state;
		if (!available) return;
		if (status === 'available') updater.setPrefs({ dismissed: available.version });
		else hiddenFor = `${status}:${available.version}`;
		bar.hide();
	});

	updater.subscribe(render);
	render();
}
