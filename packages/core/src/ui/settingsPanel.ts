import type { PluginManager, PluginState } from '../plugins/manager.ts';
import type { SettingDefinition } from '../plugins/types.ts';
import { exportSettings, importSettings } from '../storage.ts';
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

function optionList(manager: PluginManager, state: PluginState, opened: Set<string>): HTMLElement[] {
	const { id, settings = {} } = state.plugin;
	const controls = Object.entries(settings).map(([key, definition]) => settingControl(manager, state, key, definition));
	if (controls.length < 2) return controls;

	const summary = element('summary', { id: `refract-options-${id}` }, `Options (${controls.length})`);
	const details = element('details', { className: 'refract-options', open: opened.has(id) }, summary, ...controls);
	details.addEventListener('toggle', () => {
		if (details.open) opened.add(id);
		else opened.delete(id);
	});
	return [details];
}

function pluginCard(manager: PluginManager, state: PluginState, opened: Set<string>): HTMLElement {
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
	if (state.broken) {
		card.append(
			element(
				'p',
				{ className: 'refract-error' },
				`Turned off for safety: ${failed.length} of its code changes no longer match this version of Fluxer. Check for an update of Refract or of this plugin.`,
			),
		);
	} else if (state.enabled && failed.length > 0) {
		card.append(element('p', { className: 'refract-error' }, `${failed.length} patch(es) did not apply. Fluxer probably changed; check for an update.`));
	}

	if (state.running && plugin.actions?.length) {
		const buttons = plugin.actions.map((action, index) => {
			const button = element('button', { type: 'button', className: 'refract-secondary' }, action.label);
			button.addEventListener('click', () => void manager.runAction(plugin.id, index));
			return button;
		});
		card.append(element('div', { className: 'refract-actions refract-plugin-actions' }, ...buttons));
	}

	if (state.enabled) card.append(...optionList(manager, state, opened));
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

	let restored = false;
	const backupStatus = element('p', { className: 'refract-muted', role: 'status' });
	const exportButton = element('button', { type: 'button', className: 'refract-secondary' }, 'Export settings');
	exportButton.title = 'Save which plugins are on and their options to a file.';
	exportButton.addEventListener('click', () => {
		const backup = exportSettings();
		if (native?.saveBackup) {
			try {
				backupStatus.textContent = `Settings saved to ${native.saveBackup(backup)}`;
			} catch (error) {
				backupStatus.textContent = `Could not save the settings: ${error instanceof Error ? error.message : String(error)}`;
			}
			return;
		}
		const url = URL.createObjectURL(new Blob([backup], { type: 'application/json' }));
		const link = element('a', { href: url, download: `refract-settings-${new Date().toISOString().slice(0, 10)}.json` });
		link.click();
		setTimeout(() => URL.revokeObjectURL(url), 10_000);
		backupStatus.textContent = 'Settings exported.';
	});
	const fileInput = element('input', { type: 'file', accept: '.json,application/json', hidden: true });
	const importButton = element('button', { type: 'button', className: 'refract-secondary' }, 'Import settings');
	importButton.title = 'Restore settings from a file made with Export settings.';
	importButton.addEventListener('click', () => fileInput.click());
	fileInput.addEventListener('change', () => {
		const file = fileInput.files?.[0];
		fileInput.value = '';
		if (!file) return;
		void file
			.text()
			.then((text) => {
				const count = importSettings(text);
				backupStatus.textContent = `${count} setting(s) restored. Reload Fluxer to apply them.`;
				restored = true;
				reloadButton.hidden = false;
			})
			.catch((error: unknown) => {
				backupStatus.textContent = error instanceof Error ? error.message : String(error);
			});
	});
	actions.append(exportButton, importButton, fileInput);

	const safeNotice = manager.safeMode
		? element(
				'p',
				{ className: 'refract-notice', role: 'status' },
				'Safe mode: Fluxer did not finish starting several times in a row, so plugins are off for this session. Reload to turn them back on.',
			)
		: null;
	if (safeNotice) container.append(safeNotice);
	container.append(list, actions, backupStatus);

	const opened = new Set<string>();
	const render = (): void => {
		const focusedId = document.activeElement?.id;
		const visible = manager.list().filter((state) => !state.plugin.required);
		list.replaceChildren(
			...(visible.length > 0
				? visible.map((state) => pluginCard(manager, state, opened))
				: [element('p', { className: 'refract-empty' }, 'No plugins installed.')]),
		);
		reloadButton.hidden = !restored && !visible.some((state) => state.needsReload);
		if (focusedId && document.activeElement?.id !== focusedId) document.getElementById(focusedId)?.focus({ preventScroll: true });
	};

	const unsubscribe = manager.subscribe(render);
	render();
	return () => {
		unsubscribe();
		unmountUpdates();
		safeNotice?.remove();
		list.remove();
		actions.remove();
		backupStatus.remove();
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
