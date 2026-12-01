import type { PluginManager, PluginState } from '../plugins/manager.ts';
import type { SettingDefinition } from '../plugins/types.ts';

const STYLE_ID = 'refract-settings-style';

const CSS = `
.refract-backdrop { position: fixed; inset: 0; z-index: 2147483000; display: grid; place-items: center;
  padding: 16px; background: rgb(0 0 0 / 0.6); }
.refract-dialog { width: min(640px, 100%); max-height: min(80vh, 720px); overflow: auto; border-radius: 12px;
  padding: 20px; background: var(--background-primary, #1e1f24); color: var(--text-primary, #f2f3f5);
  font: 14px/1.45 var(--font-sans, system-ui, sans-serif); box-shadow: 0 16px 48px rgb(0 0 0 / 0.4); }
.refract-tab { color: var(--text-primary, #f2f3f5); font: 14px/1.45 var(--font-sans, system-ui, sans-serif); }
.refract-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
.refract-header h2 { margin: 0; font-size: 18px; }
.refract-close { border: 0; border-radius: var(--radius-md, 6px); padding: 6px 10px; cursor: pointer;
  background: var(--background-modifier-hover, #2b2d33); color: inherit; }
.refract-plugin { border-top: 1px solid var(--background-modifier-accent, #3a3c43); padding: 12px 0; }
.refract-plugin-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.refract-plugin h3 { margin: 0 0 2px; font-size: 15px; }
.refract-muted { margin: 0; color: var(--text-secondary, #b5bac1); }
.refract-notice { margin: 6px 0 0; color: var(--status-warning, #f0b232); }
.refract-error { margin: 6px 0 0; color: var(--status-danger, #f23f43); }
.refract-intro { margin-bottom: 8px; }
.refract-setting-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.refract-switch { appearance: none; position: relative; flex-shrink: 0; width: 40px; height: 24px; margin: 0;
  border-radius: var(--radius-full, 999px); background: var(--background-modifier-accent, #4e5058); cursor: pointer;
  transition: background-color 0.15s ease; }
.refract-switch::after { content: ""; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px;
  border-radius: 50%; background: #fff; transition: transform 0.15s ease; }
.refract-switch:checked { background: var(--brand-primary, #4641d9); }
.refract-switch:checked::after { transform: translateX(16px); }
.refract-switch:focus-visible { outline: 2px solid var(--brand-primary-light, #8a87ff); outline-offset: 2px; }
.refract-empty { padding: 12px 0; color: var(--text-secondary, #b5bac1); }
.refract-setting { display: grid; gap: 4px; margin: 10px 0 0 4px; }
.refract-setting input[type="text"], .refract-setting input[type="number"], .refract-setting select {
  max-width: 280px; padding: 6px 8px; border-radius: var(--radius-md, 6px); border: 1px solid var(--background-modifier-accent, #3a3c43);
  background: var(--background-secondary, #2b2d33); color: inherit; }
.refract-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.refract-secondary { border: 0; border-radius: var(--radius-md, 6px); padding: 8px 12px; cursor: pointer;
  background: var(--background-modifier-hover, #2b2d33); color: var(--text-primary, #f2f3f5); }
.refract-reload { border: 0; border-radius: var(--radius-md, 6px); padding: 8px 12px; cursor: pointer;
  background: var(--brand-primary, #4641d9); color: var(--text-on-brand-primary, #fff); }
`;

function ensureStyle(): void {
	if (document.getElementById(STYLE_ID)) return;
	const style = document.createElement('style');
	style.id = STYLE_ID;
	style.textContent = CSS;
	document.head.append(style);
}

function element<K extends keyof HTMLElementTagNameMap>(
	tag: K,
	props: Partial<HTMLElementTagNameMap[K]> = {},
	...children: Array<Node | string>
): HTMLElementTagNameMap[K] {
	const node = Object.assign(document.createElement(tag), props);
	node.append(...children);
	return node;
}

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

export function mountPluginList(container: HTMLElement, manager: PluginManager): () => void {
	ensureStyle();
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
		list.remove();
		actions.remove();
	};
}

export function openSettingsPanel(manager: PluginManager): void {
	if (document.querySelector('.refract-backdrop')) return;
	ensureStyle();

	const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
	const closeButton = element('button', { type: 'button', className: 'refract-close' }, 'Close');
	const dialog = element(
		'div',
		{ className: 'refract-dialog' },
		element('header', { className: 'refract-header' }, element('h2', { id: 'refract-title' }, 'Refract plugins'), closeButton),
	);
	dialog.setAttribute('role', 'dialog');
	dialog.setAttribute('aria-modal', 'true');
	dialog.setAttribute('aria-labelledby', 'refract-title');
	const backdrop = element('div', { className: 'refract-backdrop' }, dialog);
	const unmount = mountPluginList(dialog, manager);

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
