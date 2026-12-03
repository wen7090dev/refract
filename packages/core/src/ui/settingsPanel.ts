import type { PluginManager, PluginState } from '../plugins/manager.ts';
import type { SettingDefinition } from '../plugins/types.ts';
import type { Updater } from '../updates/updater.ts';
import { element, ensureStyle } from './dom.ts';
import { mountUpdates } from './updatesSection.ts';

function settingControl(manager: PluginManager, state: PluginState, key: string, definition: SettingDefinition): HTMLElement {
	const settings = manager.settingsOf(state.plugin.id);
	const inputId = `refract-${state.plugin.id}-${key}`;
	const current = settings.get(key);
	const wrapper = element('div', { className: 'refract-setting' });
	const label = element('label', { htmlFor: inputId }, definition.label);
	const help = definition.description ? element('p', { className: 'refract-muted', id: `${inputId}-help` }, definition.description) : null;
	const error = element('p', { className: 'refract-error', hidden: true, role: 'alert' });

	const save = (value: unknown): void => {
		try {
			settings.set(key, value as never);
			error.hidden = true;
		} catch {
			error.textContent = 'This value is not allowed.';
			error.hidden = false;
		}
	};

	let input: HTMLInputElement | HTMLSelectElement;
	switch (definition.type) {
		case 'boolean':
			input = element('input', { type: 'checkbox', checked: current === true, className: 'refract-switch' });
			input.setAttribute('role', 'switch');
			input.addEventListener('change', () => save((input as HTMLInputElement).checked));
			break;
		case 'number':
			input = element('input', { type: 'number', value: String(current) });
			if (definition.min !== undefined) input.min = String(definition.min);
			if (definition.max !== undefined) input.max = String(definition.max);
			input.addEventListener('change', () => save(Number(input.value)));
			break;
		case 'select':
			input = element(
				'select',
				{},
				...definition.options.map((option) => element('option', { value: option.value, selected: option.value === current }, option.label)),
			);
			input.addEventListener('change', () => save(input.value));
			break;
		case 'string':
			input = element('input', { type: 'text', value: String(current), maxLength: definition.maxLength ?? 2000 });
			input.addEventListener('change', () => save(input.value));
			break;
	}
	input.id = inputId;
	if (help) input.setAttribute('aria-describedby', help.id);

	if (definition.type === 'boolean') {
		wrapper.append(element('div', { className: 'refract-setting-row' }, label, input));
	} else {
		wrapper.append(label, input);
	}
	if (help) wrapper.append(help);
	wrapper.append(error);
	return wrapper;
}

function pluginCard(manager: PluginManager, state: PluginState): HTMLElement {
	const { plugin } = state;
	const toggleId = `refract-toggle-${plugin.id}`;
	const toggle = element('input', { type: 'checkbox', id: toggleId, checked: state.enabled, className: 'refract-switch' });
	toggle.setAttribute('role', 'switch');
	toggle.setAttribute('aria-label', `Enable ${plugin.name}`);
	toggle.addEventListener('change', () => void manager.setEnabled(plugin.id, toggle.checked));

	const card = element(
		'article',
		{ className: 'refract-plugin' },
		element(
			'div',
			{ className: 'refract-plugin-head' },
			element(
				'div',
				{},
				element('h3', {}, plugin.name),
				element('p', { className: 'refract-muted' }, plugin.description),
				element('p', { className: 'refract-muted' }, `v${plugin.version} · ${plugin.authors.join(', ')}`),
			),
			toggle,
		),
	);

	if (state.needsReload) card.append(element('p', { className: 'refract-notice' }, 'Reload Fluxer to apply this change.'));
	if (state.error) card.append(element('p', { className: 'refract-error' }, `Failed to start: ${state.error}`));
	const failed = state.reports.filter((report) => report.status !== 'applied');
	if (state.enabled && failed.length > 0) {
		card.append(element('p', { className: 'refract-error' }, `${failed.length} patch(es) did not apply. Fluxer probably changed; check for an update.`));
	}

	if (state.enabled && plugin.settings) {
		for (const [key, definition] of Object.entries(plugin.settings)) {
			card.append(settingControl(manager, state, key, definition));
		}
	}
	return card;
}

export function mountPluginList(container: HTMLElement, manager: PluginManager, updater: Updater): () => void {
	ensureStyle();
	const unmountUpdates = mountUpdates(container, updater);
	const list = element('section', { ariaLabel: 'Plugins' });
	const reloadButton = element('button', { type: 'button', className: 'refract-reload', hidden: true }, 'Reload now');
	reloadButton.addEventListener('click', () => location.reload());
	const actions = element('div', { className: 'refract-actions' }, reloadButton);

	const native = globalThis.RefractNative;
	if (native?.openPluginsFolder) {
		const openFolder = element('button', { type: 'button', className: 'refract-secondary' }, 'Open plugins folder');
		openFolder.title = 'Drop .js plugin files here, then reload Fluxer.';
		openFolder.addEventListener('click', () => native.openPluginsFolder?.());
		actions.append(openFolder);
	}
	container.append(list, actions);

	const render = (): void => {
		const visible = manager.list().filter((state) => !state.plugin.required);
		list.replaceChildren(
			...(visible.length > 0
				? visible.map((state) => pluginCard(manager, state))
				: [element('p', { className: 'refract-empty' }, 'No plugins installed.')]),
		);
		reloadButton.hidden = !visible.some((state) => state.needsReload);
	};

	const unsubscribe = manager.subscribe(render);
	render();
	return () => {
		unsubscribe();
		unmountUpdates();
		list.remove();
		actions.remove();
	};
}

export function openSettingsPanel(manager: PluginManager, updater: Updater): void {
	if (document.querySelector('.refract-backdrop')) return;
	ensureStyle();

	const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
	const closeButton = element('button', { type: 'button', className: 'refract-close' }, 'Close');
	const dialog = element(
		'div',
		{ className: 'refract-dialog' },
		element('header', { className: 'refract-header' }, element('h2', { id: 'refract-title' }, 'Refract'), closeButton),
	);
	dialog.setAttribute('role', 'dialog');
	dialog.setAttribute('aria-modal', 'true');
	dialog.setAttribute('aria-labelledby', 'refract-title');
	const backdrop = element('div', { className: 'refract-backdrop' }, dialog);
	const unmount = mountPluginList(dialog, manager, updater);

	const close = (): void => {
		unmount();
		document.removeEventListener('keydown', onKey, true);
		backdrop.remove();
		previousFocus?.focus();
	};
	const onKey = (event: KeyboardEvent): void => {
		if (event.key === 'Escape') {
			event.stopPropagation();
			close();
		}
	};

	closeButton.addEventListener('click', close);
	backdrop.addEventListener('click', (event) => {
		if (event.target === backdrop) close();
	});
	document.addEventListener('keydown', onKey, true);

	document.body.append(backdrop);
	closeButton.focus();
}
