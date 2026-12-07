import type { Updater } from '../updates/updater.ts';
import { element, ensureStyle } from './dom.ts';
import { openReleaseNotes } from './releaseNotes.ts';

// Fluxer renders its own banners (its "nagbars") as the first child of this frame, above the content.
const FRAME_CLIP = '[class*="OutlineFrame.module__clip"]';

function mountPoint(): HTMLElement | null {
	for (const clip of document.querySelectorAll<HTMLElement>(FRAME_CLIP)) {
		if (!clip.parentElement?.closest(FRAME_CLIP)) return clip;
	}
	return null;
}

/**
 * A banner at the top of Fluxer, styled like Fluxer's own, from the moment an update is found
 * until it is installed and Fluxer reloaded. Update installs right away; no trip to the settings.
 */
export function watchForUpdates(updater: Updater): void {
	const message = element('p', { className: 'refract-nagbar-message' });
	const actions = element('div', { className: 'refract-nagbar-actions' });
	const dismiss = element('button', { type: 'button', className: 'refract-nagbar-dismiss', ariaLabel: 'Dismiss' }, '✕');
	const bar = element('div', { className: 'refract-nagbar' }, element('div', { className: 'refract-nagbar-content' }, message, actions), dismiss);
	bar.setAttribute('role', 'status');

	let hiddenFor: string | null = null;

	const button = (label: string, onClick: () => void, primary = true): HTMLButtonElement => {
		const node = element('button', { type: 'button', className: primary ? 'refract-nagbar-button' : 'refract-nagbar-button refract-nagbar-button-quiet' }, label);
		node.addEventListener('click', onClick);
		return node;
	};

	const visibleState = (): boolean => {
		const { status, available, failedStep } = updater.state;
		if (!available || hiddenFor === `${status}:${available.version}`) return false;
		if (status === 'available') return updater.prefs.dismissed !== available.version;
		return status === 'installing' || status === 'installed' || (status === 'error' && failedStep === 'install');
	};

	const render = (): void => {
		const { status, available, error } = updater.state;
		if (!visibleState() || !available) {
			bar.remove();
			return;
		}
		const name = `Refract ${available.version}${available.prerelease ? ' (beta)' : ''}`;
		const notes = button("What's new", () => openReleaseNotes(available, updater), false);
		actions.replaceChildren();
		if (status === 'available') {
			message.textContent = `${name} is available.`;
			const install = updater.canInstall
				? button('Update', () => void updater.install())
				: button('Download', () => window.open(available.url || updater.downloadUrl, '_blank', 'noopener'));
			actions.append(notes, install);
		} else if (status === 'installing') {
			message.textContent = `Installing ${name}…`;
			const busy = button('Updating…', () => undefined);
			busy.disabled = true;
			actions.append(busy);
		} else if (status === 'installed') {
			message.textContent = `${name} is installed. Reload Fluxer to use it.`;
			actions.append(notes, button('Reload', () => location.reload()));
		} else {
			message.textContent = `${name} could not be installed: ${error ?? 'unknown error'}`;
			actions.append(button('Try again', () => void updater.install()));
		}
		dismiss.hidden = status === 'installing';
		ensureStyle();
		watchLayout();
		attach();
	};

	function attach(): void {
		const target = mountPoint();
		if (target && bar.parentElement !== target) target.prepend(bar);
	}

	// Fluxer rebuilds its layout on some navigations (settings, login); put the banner back when it does.
	// Started on first show: Refract loads before the document even has a root element.
	let observer: MutationObserver | null = null;
	let pending = false;
	function watchLayout(): void {
		if (observer) return;
		observer = new MutationObserver(() => {
			if (pending || bar.isConnected || !visibleState()) return;
			pending = true;
			requestAnimationFrame(() => {
				pending = false;
				attach();
			});
		});
		observer.observe(document.documentElement, { childList: true, subtree: true });
	}

	dismiss.addEventListener('click', () => {
		const { status, available } = updater.state;
		if (!available) return;
		if (status === 'available') updater.setPrefs({ dismissed: available.version });
		else hiddenFor = `${status}:${available.version}`;
		bar.remove();
	});


	updater.subscribe(render);
	render();
}
