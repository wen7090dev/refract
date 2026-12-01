import { patchChunk } from './patching/patchEngine.ts';
import { installScriptGate, isAssetChunk } from './patching/scriptGate.ts';
import { builtinPlugins } from './plugins/builtin/index.ts';
import { createSettingsTab } from './plugins/builtin/settingsTab.ts';
import { PluginManager } from './plugins/manager.ts';
import { definePlugin, type Plugin } from './plugins/types.ts';
import { openSettingsPanel } from './ui/settingsPanel.ts';
import { modules } from './webpack/modules.ts';
import { captureWebpackRequire, whenRequireReady } from './webpack/registry.ts';

declare const __REFRACT_VERSION__: string;

interface RefractGlobal {
	version: string;
	modules: typeof modules;
	plugins: {
		register(plugin: Plugin): void;
		list: PluginManager['list'];
		setEnabled: PluginManager['setEnabled'];
		self: PluginManager['self'];
	};
	definePlugin: typeof definePlugin;
	openSettings(): void;
}

declare global {
	var Refract: RefractGlobal | undefined;
}

function isShortcut(event: KeyboardEvent): boolean {
	return event.ctrlKey && event.altKey && event.shiftKey && event.code === 'KeyR';
}

function boot(): void {
	if (globalThis.Refract) return;

	const manager = new PluginManager();
	manager.register(createSettingsTab(manager, __REFRACT_VERSION__));
	for (const plugin of builtinPlugins) manager.register(plugin);

	globalThis.Refract = {
		version: __REFRACT_VERSION__,
		modules,
		plugins: {
			register: (plugin) => manager.register(plugin),
			list: () => manager.list(),
			setEnabled: (id, enabled) => manager.setEnabled(id, enabled),
			self: (id) => manager.self(id),
		},
		definePlugin,
		openSettings: () => openSettingsPanel(manager),
	};

	captureWebpackRequire();

	installScriptGate({
		isAppChunk: (url) => isAssetChunk(url) && manager.bootPatches().length > 0,
		transform: (source) => {
			const patches = manager.bootPatches();
			if (patches.length === 0) return source;
			const result = patchChunk(source, patches);
			manager.recordReports(result.reports);
			return result.source;
		},
	});

	window.addEventListener(
		'keydown',
		(event) => {
			if (!isShortcut(event)) return;
			event.preventDefault();
			event.stopPropagation();
			openSettingsPanel(manager);
		},
		true,
	);

	void Promise.all([whenRequireReady(), modules.ready()]).then(() => manager.startAll());
	console.info(`[Refract] v${__REFRACT_VERSION__} loaded. Ctrl+Alt+Shift+R opens the plugin settings.`);
}

boot();
