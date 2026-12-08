import { element, ensureStyle } from './dom.ts';

// Fluxer renders its own banners (its "nagbars") as the first child of this frame, above the content.
const FRAME_CLIP = '[class*="OutlineFrame.module__clip"]';

function mountPoint(): HTMLElement | null {
	for (const clip of document.querySelectorAll<HTMLElement>(FRAME_CLIP)) {
		if (!clip.parentElement?.closest(FRAME_CLIP)) return clip;
	}
	return null;
}

export interface Nagbar {
	readonly message: HTMLParagraphElement;
	readonly actions: HTMLDivElement;
	readonly dismiss: HTMLButtonElement;
	button(label: string, onClick: () => void, primary?: boolean): HTMLButtonElement;
	show(): void;
	hide(): void;
}

/** A banner at the top of Fluxer, styled like Fluxer's own and stacked with them. */
export function createNagbar(tone?: 'warning'): Nagbar {
	const message = element('p', { className: 'refract-nagbar-message' });
	const actions = element('div', { className: 'refract-nagbar-actions' });
	const dismiss = element('button', { type: 'button', className: 'refract-nagbar-dismiss', ariaLabel: 'Dismiss' }, '✕');
	const bar = element(
		'div',
		{ className: tone === 'warning' ? 'refract-nagbar refract-nagbar-warning' : 'refract-nagbar' },
		element('div', { className: 'refract-nagbar-content' }, message, actions),
		dismiss,
	);
	bar.setAttribute('role', 'status');

	let shown = false;
	let observer: MutationObserver | null = null;
	let pending = false;

	const attach = (): void => {
		const target = mountPoint();
		if (target && bar.parentElement !== target) target.prepend(bar);
	};

	// Fluxer rebuilds its layout on some navigations (settings, login); put the banner back when it does.
	// Started on first show: Refract loads before the document even has a root element.
	const watchLayout = (): void => {
		if (observer) return;
		observer = new MutationObserver(() => {
			if (pending || !shown || bar.isConnected) return;
			pending = true;
			setTimeout(() => {
				pending = false;
				if (shown) attach();
			}, 50);
		});
		observer.observe(document.documentElement, { childList: true, subtree: true });
	};

	return {
		message,
		actions,
		dismiss,
		button(label, onClick, primary = true) {
			const node = element('button', { type: 'button', className: primary ? 'refract-nagbar-button' : 'refract-nagbar-button refract-nagbar-button-quiet' }, label);
			node.addEventListener('click', onClick);
			return node;
		},
		show() {
			shown = true;
			ensureStyle();
			watchLayout();
			attach();
		},
		hide() {
			shown = false;
			bar.remove();
		},
	};
}
